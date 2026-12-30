import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setTimeout as delay } from 'node:timers/promises';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { createIdentityController } from '../src/scripts/ui/identity-controller.js';
import { createEmptyBudget, createPeriod } from '../src/scripts/core/period-model.js';
import { saveData } from '../src/scripts/core/storage.js';
import { markIdentitySynced, getIdentitySyncInfo, synchronizeIdentity } from '../src/scripts/services/identity-sync.js';
import * as operations from '../src/scripts/core/operations.js';
import { createApplicationController } from '../src/scripts/ui/application-controller.js';

/** The design system is a classic script: run it with the little of the page it needs at load. */
function loadDesignSystem() {
  const window = {};
  const source = readFileSync(new URL('../src/nicolabz-design-system/components.js', import.meta.url), 'utf8');
  runInNewContext(source, { window, document: { readyState: 'loading', addEventListener() {} } });
  return window.nicolabzComponents;
}
const nicolabzComponents = loadDesignSystem();

function installGlobals(t, globals) {
  for (const [key, value] of Object.entries(globals)) {
    const previous = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { value, configurable: true, writable: true });
    t.after(() => {
      if (previous) Object.defineProperty(globalThis, key, previous);
      else delete globalThis[key];
    });
  }
}

function memoryStorage() {
  const data = new Map();
  return {
    getItem: key => data.get(key) ?? null,
    setItem: (key, value) => data.set(key, String(value)),
  };
}

const session = { authenticated: true, user: { id: 42, name: 'Test' }, driveConnected: true };
const appId = 'pecule';

async function waitFor(condition) {
  for (let attempt = 0; attempt < 100; attempt++) {
    if (condition()) return;
    await delay(10);
  }
  assert.fail('Timed out waiting for synchronization');
}

test('offline startup and edits make no Identity requests; reconnect verifies the session and syncs persisted changes', async t => {
  const globals = {
    localStorage: memoryStorage(),
    navigator: { onLine: false },
    window: Object.assign(new EventTarget(), { nicolabzComponents }),
    location: { href: 'https://pecule.example.test/' },
    document: { querySelectorAll: () => [], querySelector: () => null, addEventListener: () => {} },
  };
  installGlobals(t, globals);
  const original = createEmptyBudget();
  const model = { data: structuredClone(original), loadError: null };
  await markIdentitySynced({ storage: localStorage, appId, userId: 42, version: 1, data: original });
  saveData(model.data);
  const connection = { online: false, busy: false, locallyModified: false, sessionState: { authenticated: false, user: null, driveConnected: false } };
  const calls = [];
  let remote = { version: 1, data: original };
  const identityApi = {
    appId,
    async getSession() { calls.push('session'); return session; },
    async readBudget() { calls.push('read'); return structuredClone(remote); },
    async saveBudget(version, data) {
      assert.equal(version, remote.version);
      calls.push('write');
      remote = { version: version + 1, data: structuredClone(data) };
      return { version: remote.version };
    },
  };
  const controller = createIdentityController({
    model, connection, identityApi, syncChoiceDialog: null, render() {}, showToast() {},
  });
  controller.startSessionTracking();
  createPeriod(model.data, '2026-12', false);
  saveData(model.data);
  connection.locallyModified = true;
  controller.scheduleAutomaticSync();
  await delay(20);
  assert.deepEqual(calls, []);

  navigator.onLine = true;
  window.dispatchEvent(new Event('online'));
  await waitFor(() => getIdentitySyncInfo({ storage: localStorage, appId, userId: 42 })?.version === 2 && !connection.busy);
  assert.deepEqual(calls, ['session', 'session', 'read', 'write']);
  assert.deepEqual(remote.data, model.data);
  assert.equal(connection.locallyModified, false);
});

test('competing offline and Drive edits require a choice and cancellation preserves both budgets', async () => {
  const storage = memoryStorage();
  const original = createEmptyBudget();
  await markIdentitySynced({ storage, appId, userId: 42, version: 1, data: original });
  const local = structuredClone(original);
  createPeriod(local, '2026-12', false);
  const remote = structuredClone(original);
  remote.accounts[0].name = 'Remote edit';
  let choiceRequested = false;
  const result = await synchronizeIdentity({
    api: {
      appId,
      async readBudget() { return { version: 2, data: remote }; },
      async saveBudget() { assert.fail('Conflict must not overwrite Drive'); },
    },
    userId: 42, getData: () => local, setData: () => assert.fail('Conflict must not overwrite local data'),
    choose: async ({ type }) => { assert.equal(type, 'conflict'); choiceRequested = true; return 'cancel'; },
    storage,
  });
  assert.equal(result, 'cancel');
  assert.equal(choiceRequested, true);
  assert.equal(getIdentitySyncInfo({ storage, appId, userId: 42 }).version, 1);
});

async function setupDrive(t) {
  const clock = t.mock.timers;
  clock.enable({ apis: ['Date', 'setTimeout'], now: 1_000_000 });
  const indicator = { dataset: {} };
  const status = { textContent: '' };
  const nodes = {
    '#saveIndicator': indicator,
    '#connection-status': status,
    '#confirmation': { hidden: true },
    '#toast': { classList: { contains: () => false } },
    '#notifications': {},
  };
  const globals = {
    localStorage: memoryStorage(),
    navigator: { onLine: true },
    window: Object.assign(new EventTarget(), { nicolabzComponents }),
    location: { href: 'https://pecule.example.test/' },
    document: { querySelectorAll: () => [], querySelector: key => nodes[key], addEventListener() {} },
  };
  installGlobals(t, globals);

  const original = operations.createEmptyBudget();
  operations.saveData(original);
  await markIdentitySynced({
    storage: localStorage, appId, userId: 42, version: 1, data: original, normalize: operations.normalizeImport,
  });
  const remote = { data: original, version: 1 };
  const writes = [];
  const messages = [];
  const api = {
    appId,
    async getSession() { return session; },
    async readBudget() { return structuredClone(remote); },
    async saveBudget(version, data) {
      assert.equal(version, remote.version);
      writes.push(data.accounts[0].name);
      remote.data = structuredClone(data);
      return { version: ++remote.version };
    },
  };
  const model = { data: operations.loadData(), currentView: 'dashboard' };
  const connection = { sessionState: session, online: true };
  const identity = createIdentityController({
    model, connection, operations, identityApi: api, render() {}, showToast: message => messages.push(message),
  });
  const controller = createApplicationController({
    model, connection, views: { dashboard: () => '' }, app: {}, toastElement: {},
    onRendered: identity.updateDriveStatus, onDataChanged: identity.scheduleAutomaticSync,
  });
  await identity.refreshSession();
  const edit = name => controller.mutate(() => { model.data.accounts[0].name = name; });
  return { clock, api, identity, connection, edit, writes, messages, indicator, status, remote, model };
}

test('rapid edits persist immediately and restart the three-second Drive delay', async t => {
  const { edit, clock, writes, messages, connection, indicator, status } = await setupDrive(t);
  edit('First');
  clock.tick(2500);
  edit('Last');
  assert.equal(operations.loadData().accounts[0].name, 'Last');
  assert.equal(status.textContent, 'En attente');
  clock.tick(2999);
  assert.ok(!connection.busy);
  clock.tick(1);
  assert.equal(status.textContent, 'Sauvegarde en cours…');
  await waitFor(() => !connection.busy);
  assert.deepEqual(writes, ['Last']);
  assert.deepEqual(messages, []);
  assert.equal(status.textContent, 'Synchronisé');
  assert.equal(indicator.dataset.state, 'success');
});

test('continuous edits trigger an upload after at most 30 seconds', async t => {
  const { edit, clock, connection, writes } = await setupDrive(t);
  for (let i = 0; i < 15; i++) {
    assert.ok(!connection.busy);
    edit('Edit ' + i);
    clock.tick(2000);
  }
  assert.ok(connection.busy);
  await waitFor(() => !connection.busy);
  assert.deepEqual(writes, ['Edit 14']);
});

test('a slow upload acknowledges only its snapshot and queues one follow-up write', async t => {
  const { api, edit, clock, connection, writes, messages, indicator, status } = await setupDrive(t);
  let release;
  const upload = api.saveBudget;
  api.saveBudget = async (...args) => {
    await new Promise(resolve => { release = resolve; });
    return upload(...args);
  };
  edit('Sending');
  clock.tick(3000);
  await waitFor(() => Boolean(release));
  edit('Intermediate');
  edit('Latest');
  clock.tick(4000);
  assert.equal(operations.loadData().accounts[0].name, 'Latest');
  assert.deepEqual(writes, []);
  api.saveBudget = upload;
  release();
  await waitFor(() => !connection.busy);
  assert.equal(status.textContent, 'En attente');
  assert.deepEqual(writes, ['Sending']);
  clock.tick(1);
  await waitFor(() => !connection.busy);
  assert.deepEqual(writes, ['Sending', 'Latest']);
  assert.deepEqual(messages, []);
  assert.equal(connection.locallyModified, false);
});

test('a pending download cannot replace an edit made during the Drive read', async t => {
  const { identity, edit, remote, model, connection, messages, writes } = await setupDrive(t);
  remote.version++;
  remote.data.accounts[0].name = 'Remote';
  const sync = identity.driveAction('auto', true);
  edit('Keep local');
  await sync;
  assert.equal(model.data.accounts[0].name, 'Keep local');
  assert.equal(operations.loadData().accounts[0].name, 'Keep local');
  assert.equal(connection.locallyModified, true);
  assert.equal(getIdentitySyncInfo({ storage: localStorage, appId, userId: 42 }).version, 1);
  assert.deepEqual(messages, []);
  assert.deepEqual(writes, []);
});

test('startup picks up edits saved before the previous tab could upload', async t => {
  const { identity, model, clock, connection, writes } = await setupDrive(t);
  model.data.accounts[0].name = 'Reopened';
  operations.saveData(model.data);
  connection.sessionState = { authenticated: false };
  identity.startSessionTracking();
  await identity.refreshSession();
  clock.tick(1);
  await waitFor(() => !connection.busy);
  assert.deepEqual(writes, ['Reopened']);
});

test('reset and changes from another tab still protect the local budget', async t => {
  const { edit, connection, model } = await setupDrive(t);
  connection.busy = true;
  assert.throws(() => edit('Blocked'), /Réinitialisation/);
  connection.busy = false;
  const other = structuredClone(model.data);
  other.accounts[0].name = 'Another tab';
  operations.saveData(other);
  assert.throws(() => edit('Blocked'), /autre onglet/);
  assert.deepEqual(operations.loadData(), other);
});

test('failed uploads keep the budget local and a manual retry clears the error', async t => {
  const { api, identity, edit, clock, connection, writes, indicator, status } = await setupDrive(t);
  const upload = api.saveBudget;
  api.saveBudget = async () => { throw new Error('Drive unavailable'); };
  edit('Saved locally');
  clock.tick(3000);
  await waitFor(() => !connection.busy);
  assert.equal(operations.loadData().accounts[0].name, 'Saved locally');
  assert.equal(status.textContent, 'Synchronisation à reprendre');
  assert.equal(indicator.dataset.state, 'error');
  api.saveBudget = upload;
  await identity.driveAction('auto');
  assert.equal(status.textContent, 'Synchronisé');
  assert.equal(indicator.dataset.state, 'success');
  assert.deepEqual(writes, ['Saved locally']);
});
