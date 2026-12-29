import assert from 'node:assert/strict';
import test from 'node:test';
import { readResource, failureMessage } from '../../assets/js/resource.js';

const url = 'https://example.org/homelab-notes/index.json';
const json = 'application/json';
globalThis.location = new URL(url);

function response(body, type = json, destination = url, status = 200) {
  return {
    url: destination, status, ok: status === 200,
    headers: new Headers({ 'Content-Type': type }),
    text: async () => body,
  };
}

test('a failed request does not prevent a valid retry', async t => {
  const fetch = t.mock.method(globalThis, 'fetch', async () => response('', json, url, 503));
  await assert.rejects(readResource(url, json), { reason: 503 });
  fetch.mock.mockImplementation(async () => response('[]', 'application/json; charset=utf-8'));
  assert.deepEqual(await readResource(url, json), []);
  assert.equal(fetch.mock.callCount(), 2);
  assert.match(failureMessage({ reason: 503 }, '글을'), /서버/);
});

test('unexpected documents and malformed data never become search results', async t => {
  const fetch = t.mock.method(globalThis, 'fetch', () => assert.fail('unexpected request'));
  await assert.rejects(readResource('https://other.org/index.json', json), { reason: 'invalid' });
  assert.equal(fetch.mock.callCount(), 0);
  for (const bad of [
    response('{'), response('[]', 'application/jsonp'), response('<html>', 'text/html'),
    response('[]', json, url + '/other'), response('[]', json, 'https://other.org/index.json'),
  ]) {
    fetch.mock.mockImplementation(async () => bad);
    await assert.rejects(readResource(url, json), { reason: 'invalid' });
  }
});

test('the deadline covers a response whose body stalls after headers', async t => {
  let expire;
  t.mock.method(globalThis, 'setTimeout', (fn, delay) => {
    assert.equal(delay, 6000);
    expire = fn;
    return 1;
  });
  t.mock.method(globalThis, 'clearTimeout', () => {});
  t.mock.method(globalThis, 'fetch', async (_, { signal }) => ({
    ...response(''),
    text: () => new Promise((resolve, reject) => {
      signal.addEventListener('abort', () => reject(signal.reason), { once: true });
      expire();
    }),
  }));
  await assert.rejects(readResource(url, json), { reason: 'timeout' });
});
