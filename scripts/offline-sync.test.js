import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setTimeout as delay } from 'node:timers/promises';
import { createIdentityController } from '../src/scripts/ui/identity-controller.js';
import { createEmptyBudget, createPeriod } from '../src/scripts/core/period-model.js';
import { saveData } from '../src/scripts/core/storage.js';
import { markIdentitySynced, getIdentitySyncInfo, synchronizeIdentity } from '../src/scripts/services/identity-sync.js';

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

test('offline startup and edits make no Identity requests; reconnect verifies the session and syncs persisted changes', async () => {
  const globals = {
    localStorage: memoryStorage(),
    navigator: { onLine: false },
    window: new EventTarget(),
    location: { href: 'https://pecule.example.test/' },
    document: { querySelectorAll: () => [], querySelector: () => null, addEventListener: () => {} },
  };
  const previous = Object.fromEntries(Object.keys(globals).map(key => [key, Object.getOwnPropertyDescriptor(globalThis, key)]));
  for (const [key, value] of Object.entries(globals)) Object.defineProperty(globalThis, key, { value, configurable: true, writable: true });
  try {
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
  } finally {
    for (const [key, descriptor] of Object.entries(previous)) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else delete globalThis[key];
    }
  }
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
