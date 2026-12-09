import assert from 'node:assert/strict';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { test } from 'node:test';
import { requestJson } from '../src/http.js';

/**
 * いま誰も待ち受けていないポート (一度借りてすぐ返す)。止まっているサービスの代わり。
 * ポート 1 は fetch が最初から使わせない (bad port) ので、「つながらない」の確かめには使えない
 */
async function closedPort(): Promise<number> {
  const server = http.createServer();
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address() as AddressInfo;
  await new Promise<void>((resolve) => server.close(() => resolve()));
  return port;
}

/** 呼ばれた URL と中身を覚えておく偽の fetch */
function fakeFetch(respond: () => Response | Promise<Response>) {
  const calls: { url: string; init: RequestInit | undefined }[] = [];
  const f = (async (input: string | URL | Request, init?: RequestInit) => {
    calls.push({ url: String(input), init });
    return respond();
  }) as typeof fetch;
  return { f, calls };
}

const json = (body: unknown, status = 200): Response =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

test('問い合わせ先が未設定なら、聞きに行かずに失敗を返す', async () => {
  const { f, calls } = fakeFetch(() => json({}));
  const r = await requestJson('蔵書 (pinax)', { baseUrl: '', fetch: f }, '/api/x');
  assert.deepEqual(r, { ok: false, status: null, error: '蔵書 (pinax) の問い合わせ先が未設定です' });
  assert.equal(calls.length, 0);
});

test('GET: 検索条件を付け、トークンがあれば Bearer で送る', async () => {
  const { f, calls } = fakeFetch(() => json({ items: [1] }));
  const r = await requestJson<{ items: number[] }>('相手', { baseUrl: 'http://svc/', token: 'tok', fetch: f }, '/api/series', {
    query: { q: 'ダリヤ', limit: '8' },
  });
  assert.deepEqual(r, { ok: true, data: { items: [1] } });
  // 末尾の / を二重にしない。検索語は符号化する
  assert.equal(calls[0]?.url, 'http://svc/api/series?q=%E3%83%80%E3%83%AA%E3%83%A4&limit=8');
  assert.equal(calls[0]?.init?.method, 'GET');
  assert.deepEqual(calls[0]?.init?.headers, { Authorization: 'Bearer tok' });
});

test('POST: 中身を JSON にして送る。トークンが空なら Authorization を付けない', async () => {
  const { f, calls } = fakeFetch(() => json({ answers: [] }));
  await requestJson('相手', { baseUrl: 'http://svc', token: '', fetch: f }, '/api/own', { body: { items: [{ title: 'a' }] } });
  assert.equal(calls[0]?.init?.method, 'POST');
  assert.deepEqual(calls[0]?.init?.headers, { 'Content-Type': 'application/json' });
  assert.equal(calls[0]?.init?.body, '{"items":[{"title":"a"}]}');
});

test('HTTP のエラーは、向こうが返した { error } を添える', async () => {
  const { f } = fakeFetch(() => json({ error: '棚を触っています (付け替え)。後でもう一度聞いてください' }, 503));
  const r = await requestJson('蔵書 (pinax)', { baseUrl: 'http://svc', fetch: f }, '/api/own');
  assert.deepEqual(r, {
    ok: false,
    status: 503,
    error: '蔵書 (pinax) が HTTP 503 を返しました: 棚を触っています (付け替え)。後でもう一度聞いてください',
  });
});

test('401 / 403 はトークンを疑う言い方にする。付けずに聞いた時は、付けていないと言う', async () => {
  const { f } = fakeFetch(() => json({ error: 'トークンが違います' }, 401));
  const sent = await requestJson('PowerDowner', { baseUrl: 'http://svc', token: 'tok', fetch: f }, '/api/jobs');
  assert.deepEqual(sent, {
    ok: false,
    status: 401,
    error: 'PowerDowner に断られました (HTTP 401)。トークンが向こうの設定と同じか確かめてください: トークンが違います',
  });

  const unsent = await requestJson('PowerDowner', { baseUrl: 'http://svc', token: '', fetch: f }, '/api/jobs');
  assert.equal(
    !unsent.ok ? unsent.error : '',
    'PowerDowner に断られました (HTTP 401)。トークンを付けずに聞いています。こちらの設定にトークンを入れてください: トークンが違います',
  );
});

test('404 は、別のサーバーが答えているか相手が古い版だと言う (決まった口が無いのはそのどちらか)', async () => {
  // Fastify が知らない口に返す形
  const { f } = fakeFetch(() => json({ message: 'Route GET:/api/users not found', error: 'Not Found', statusCode: 404 }, 404));
  const r = await requestJson('PowerDowner', { baseUrl: 'http://127.0.0.1:3939/', fetch: f }, '/api/users');
  assert.deepEqual(r, {
    ok: false,
    status: 404,
    error:
      'PowerDowner に /api/users がありません (HTTP 404)。http://127.0.0.1:3939 で別のサーバーが答えているか、' +
      'PowerDowner が古い版です: Not Found: Route GET:/api/users not found',
  });
});

test('JSON でない応答は失敗にする (別のサーバーが同じポートに居る時など)', async () => {
  const { f } = fakeFetch(() => new Response('<html>hello</html>', { status: 200 }));
  const r = await requestJson('相手', { baseUrl: 'http://svc', fetch: f }, '/api/x');
  assert.equal(r.ok, false);
  assert.match(!r.ok ? r.error : '', /相手 の応答が JSON ではありません \(http:\/\/svc\/api\/x\)/);
});

test('つながらない時は、原因のコード (ECONNREFUSED など) を添える', async () => {
  const base = `http://127.0.0.1:${await closedPort()}`;
  const r = await requestJson('蔵書 (pinax)', { baseUrl: base, timeoutMs: 2_000 }, '/api/x');
  assert.equal(r.ok, false);
  if (r.ok) return;
  assert.equal(r.status, null);
  assert.equal(r.error, `蔵書 (pinax) に接続できません (${base}): fetch failed (ECONNREFUSED)`);
});

test('原因にコードが無ければ、原因の文言を添える (fetch が使わせないポートなど)', async () => {
  const r = await requestJson('相手', { baseUrl: 'http://127.0.0.1:1', timeoutMs: 2_000 }, '/api/x');
  assert.match(!r.ok ? r.error : '', /^相手 に接続できません \(http:\/\/127\.0\.0\.1:1\): fetch failed \(bad port\)$/);
});

test('時間切れは「何 ms 以内に答えなかった」と言う', async () => {
  // 受けるだけで答えないサーバー
  const server = http.createServer(() => {});
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  try {
    const r = await requestJson('相手', { baseUrl: base, timeoutMs: 150 }, '/api/x');
    assert.deepEqual(r, { ok: false, status: null, error: `相手 が 150ms 以内に答えませんでした (${base})` });
  } finally {
    server.closeAllConnections();
    server.close();
  }
});
