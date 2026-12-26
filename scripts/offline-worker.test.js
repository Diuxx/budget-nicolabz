import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const workerSource = readFileSync(new URL('../src/pwa/sw.js', import.meta.url), 'utf8');
const scope = 'https://example.test/pecule/';
const release = { version: 'v2', assets: ['index.html', 'scripts/ui/app.js'] };
const cacheName = `pecule-static:${scope}:${release.version}`;

function createWorker({ failInstall = false } = {}) {
  const handlers = {};
  const buckets = new Map();
  const precachedRequests = [];
  const networkRequests = [];
  let claimed = false;
  let skippedWaiting = false;
  const caches = {
    async open(name) {
      if (!buckets.has(name)) buckets.set(name, new Map());
      const entries = buckets.get(name);
      return {
        async addAll(requests) {
          precachedRequests.push(...requests);
          for (const request of requests) entries.set(request.url, 'cached:' + request.url);
          if (failInstall) throw new Error('Resource unavailable');
        },
        async match(url) { return entries.get(url); },
      };
    },
    async keys() { return [...buckets.keys()]; },
    async delete(name) { return buckets.delete(name); },
  };
  const self = {
    registration: { scope },
    clients: { async claim() { claimed = true; } },
    skipWaiting() { skippedWaiting = true; },
    addEventListener(type, handler) { handlers[type] = handler; },
  };
  runInNewContext('const RELEASE = ' + JSON.stringify(release) + ';\n' + workerSource, {
    self, caches, Request, URL,
    fetch: async request => { networkRequests.push(request.url); return 'network:' + request.url; },
  });
  function lifecycle(type) {
    let promise;
    handlers[type]({ waitUntil(value) { promise = value; } });
    return promise;
  }
  function request(url, options = {}) {
    let promise;
    handlers.fetch({
      request: { url, method: 'GET', cache: 'default', mode: 'cors', headers: new Headers(), ...options },
      respondWith(value) { promise = value; },
    });
    return promise;
  }
  function message(data) { handlers.message({ data }); }
  return {
    buckets, caches, precachedRequests, networkRequests, lifecycle, request, message,
    get claimed() { return claimed; }, get skippedWaiting() { return skippedWaiting; },
  };
}

test('installation precaches only public release files without sending login credentials', async () => {
  const worker = createWorker();
  await worker.lifecycle('install');
  assert.deepEqual(worker.precachedRequests.map(request => request.url), release.assets.map(path => new URL(path, scope).href));
  assert.ok(worker.precachedRequests.every(request => request.credentials === 'omit' && request.cache === 'reload' && request.redirect === 'error'));
});

test('a failed installation removes the partial release but preserves the previous cache', async () => {
  const worker = createWorker({ failInstall: true });
  const previous = `pecule-static:${scope}:v1`;
  await worker.caches.open(previous);
  await assert.rejects(worker.lifecycle('install'), /Resource unavailable/);
  assert.deepEqual(await worker.caches.keys(), [previous]);
});

test('activation removes only obsolete caches owned by this application scope', async () => {
  const worker = createWorker();
  await worker.lifecycle('install');
  const unrelated = ['other-app', 'pecule-static:https://example.test/other/:v1'];
  await worker.caches.open(`pecule-static:${scope}:v1`);
  for (const name of unrelated) await worker.caches.open(name);
  await worker.lifecycle('activate');
  assert.deepEqual(await worker.caches.keys(), [cacheName, ...unrelated]);
  assert.equal(worker.claimed, true);
});

test('a new release waits until the user asks to activate it', async () => {
  const worker = createWorker();
  await worker.lifecycle('install');
  worker.message('unrelated');
  assert.equal(worker.skippedWaiting, false);
  worker.message('activate-release');
  assert.equal(worker.skippedWaiting, true);
});

test('offline navigation and known assets use the matching cached release', async () => {
  const worker = createWorker();
  await worker.lifecycle('install');
  for (const path of ['', '?auth=connected', 'index.html?auth=connected']) {
    assert.equal(await worker.request(scope + path, { mode: 'navigate' }), 'cached:' + scope + 'index.html');
  }
  assert.equal(await worker.request(scope + 'scripts/ui/app.js'), 'cached:' + scope + 'scripts/ui/app.js');
  assert.equal(worker.networkRequests.length, 0);
});

test('unknown, authenticated, non-GET and cross-origin requests bypass the service worker', async () => {
  const worker = createWorker();
  await worker.lifecycle('install');
  for (const [url, options] of [
    [scope + 'api/session', {}],
    [scope + 'auth/google/start', { mode: 'navigate' }],
    ['https://auth.example.test/api/sync/pecule', {}],
    [scope + 'scripts/ui/app.js?private=1', {}],
    [scope + 'index.html', { method: 'POST' }],
    [scope + 'index.html', { cache: 'no-store' }],
    [scope + 'index.html', { headers: new Headers({ Authorization: 'Bearer test' }) }],
  ]) assert.equal(worker.request(url, options), undefined);
  assert.equal(worker.networkRequests.length, 0);
});

test('a missing public cache entry falls back to the network without storing its response', async () => {
  const worker = createWorker();
  await worker.lifecycle('install');
  const url = scope + 'scripts/ui/app.js';
  worker.buckets.get(cacheName).delete(url);
  assert.equal(await worker.request(url), 'network:' + url);
  assert.equal(worker.buckets.get(cacheName).has(url), false);
});
