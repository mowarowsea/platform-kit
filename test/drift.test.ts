import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, test } from 'node:test';
import { checkKitCopy, findKitSource } from '../src/drift.js';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'platform-kit-drift-'));
after(() => fs.rmSync(tmp, { recursive: true, force: true }));

function write(file: string, text: string): void {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text);
}

/** `<場面>/platform-kit` (本体) と `<場面>/sys/src/kit` (写し) を作る */
function scene(name: string, kit: Record<string, string>, copy: Record<string, string>) {
  const kitRoot = path.join(tmp, name, 'platform-kit');
  write(path.join(kitRoot, 'package.json'), JSON.stringify({ name: 'platform-kit' }));
  for (const [file, text] of Object.entries(kit)) write(path.join(kitRoot, 'src', file), text);
  const copyDir = path.join(tmp, name, 'sys', 'src', 'kit');
  fs.mkdirSync(copyDir, { recursive: true });
  for (const [file, text] of Object.entries(copy)) write(path.join(copyDir, file), text);
  return { kitRoot, kitSrc: path.join(kitRoot, 'src'), copyDir };
}

test('写しから親をさかのぼって、いちばん近い本体を見つける', () => {
  const { kitSrc, copyDir } = scene('near', { 'a.ts': 'a\n' }, {});
  assert.equal(findKitSource(copyDir, {}), kitSrc);
});

test('PLATFORM_KIT_DIR があれば、そちらを先に見る', () => {
  const { kitRoot, kitSrc } = scene('env', { 'a.ts': 'a\n' }, {});
  const elsewhere = path.join(tmp, 'elsewhere', 'src', 'kit');
  assert.equal(findKitSource(elsewhere, { PLATFORM_KIT_DIR: kitRoot }), kitSrc);
});

test('名前だけ platform-kit のフォルダは本体とみなさない', () => {
  const fake = path.join(tmp, 'fake', 'platform-kit');
  write(path.join(fake, 'package.json'), JSON.stringify({ name: 'something-else' }));
  write(path.join(fake, 'src', 'a.ts'), 'a\n');
  assert.notEqual(findKitSource(path.join(tmp, 'fake', 'sys', 'src', 'kit'), {}), path.join(fake, 'src'));
});

test('同じ中身ならずれ無し。改行コード (CRLF / LF) の違いは無視する', () => {
  const { kitSrc, copyDir } = scene(
    'same',
    { 'a.ts': 'x\ny\n', 'sub/b.ts': 'b\n', 'CLAUDE.md': '# kit\n' },
    { 'a.ts': 'x\r\ny\r\n', 'sub/b.ts': 'b\n', 'CLAUDE.md': '# kit\r\n' },
  );
  const r = checkKitCopy(copyDir, kitSrc);
  assert.equal(r.kitDir, kitSrc);
  assert.deepEqual(r.drift, { changed: [], missing: [], extra: [] });
  assert.equal(r.problem, null);
});

test('中身の違い・本体にだけある・写しにだけある、を書き分けて、直し方を添える', () => {
  const { kitSrc, copyDir } = scene('drift', { 'a.ts': 'new\n', 'b.ts': 'b\n' }, { 'a.ts': 'old\n', 'c.ts': 'c\n' });
  const r = checkKitCopy(copyDir, kitSrc);
  assert.deepEqual(r.drift, { changed: ['a.ts'], missing: ['b.ts'], extra: ['c.ts'] });
  assert.match(r.problem ?? '', /中身が違う: a\.ts/);
  assert.match(r.problem ?? '', /CLAUDE\.md/);
});

test('写しのフォルダが丸ごと無ければ、本体のファイルが全部「本体にだけある」', () => {
  const { kitSrc } = scene('nocopy', { 'a.ts': 'a\n' }, {});
  const r = checkKitCopy(path.join(tmp, 'nocopy', 'nowhere'), kitSrc);
  assert.deepEqual(r.drift.missing, ['a.ts']);
});

test('本体が見つからなければ比べない (クラウドのセッションなど)', () => {
  const { copyDir } = scene('nokit', {}, { 'a.ts': 'a\n' });
  const r = checkKitCopy(copyDir, null);
  assert.equal(r.kitDir, null);
  assert.equal(r.problem, null);
});
