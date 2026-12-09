import assert from 'node:assert/strict';
import { test } from 'node:test';
import { hubLookup, hubNotify, type HubService } from '../src/hub.js';

/** 呼ばれた URL と中身を覚えておく偽の fetch */
function fakeFetch(respond: () => Response) {
  const calls: { url: string; init: RequestInit | undefined }[] = [];
  const f = (async (input: string | URL | Request, init?: RequestInit) => {
    calls.push({ url: String(input), init });
    return respond();
  }) as typeof fetch;
  return { f, calls };
}

const down = (): Response => {
  throw new TypeError('fetch failed');
};

test('hubNotify: 受け付け (202) も、同じ鍵で受け付け済み (200) も「渡せた」', async () => {
  for (const status of [202, 200]) {
    const { f, calls } = fakeFetch(() => new Response('{}', { status }));
    const ok = await hubNotify({ source: 'pinax', title: '新刊', emoji: '📚' }, { url: 'http://hub/', fetch: f });
    assert.equal(ok, true);
    // 末尾の / を二重にしない
    assert.equal(calls[0]?.url, 'http://hub/api/hub/notify');
    assert.equal(calls[0]?.init?.method, 'POST');
    assert.deepEqual(JSON.parse(String(calls[0]?.init?.body)), { source: 'pinax', title: '新刊', emoji: '📚' });
  }
});

test('hubNotify: ハブが断っても落ちていても、投げずに false', async () => {
  const refused = fakeFetch(() => new Response('bad', { status: 400 }));
  assert.equal(await hubNotify({ source: 'pinax', title: 't' }, { url: 'http://hub', fetch: refused.f }), false);
  assert.equal(await hubNotify({ source: 'pinax', title: 't' }, { url: 'http://hub', fetch: fakeFetch(down).f }), false);
});

test('hubNotify: URL が空なら何もしない', async () => {
  const { f, calls } = fakeFetch(() => new Response('{}', { status: 202 }));
  assert.equal(await hubNotify({ source: 'pinax', title: 't' }, { url: '', fetch: f }), false);
  assert.equal(calls.length, 0);
});

test('hubLookup: 名簿の 1 件を返す。載っていない・ハブが落ちている時は null', async () => {
  const entry: HubService = {
    id: 'pinax',
    name: 'pinax',
    short_name: 'pinax',
    description: '蔵書の台帳',
    base_url: 'http://127.0.0.1:3838',
    health_url: 'http://127.0.0.1:3838/api/health',
    public_urls: [{ label: 'Tailscale', url: 'https://example.ts.net/pinax' }],
    profiles: ['mowa'],
  };
  const found = fakeFetch(() => new Response(JSON.stringify(entry), { status: 200 }));
  assert.deepEqual(await hubLookup('pinax', { url: 'http://hub', fetch: found.f }), entry);
  assert.equal(found.calls[0]?.url, 'http://hub/api/hub/registry/pinax');

  const missing = fakeFetch(() => new Response('', { status: 404 }));
  assert.equal(await hubLookup('nope', { url: 'http://hub', fetch: missing.f }), null);
  assert.equal(await hubLookup('pinax', { url: 'http://hub', fetch: fakeFetch(down).f }), null);
});

test('hubLookup: ID は URL に埋めても壊れないよう符号化する', async () => {
  const { f, calls } = fakeFetch(() => new Response('', { status: 404 }));
  await hubLookup('a/b c', { url: 'http://hub', fetch: f });
  assert.equal(calls[0]?.url, 'http://hub/api/hub/registry/a%2Fb%20c');
});
