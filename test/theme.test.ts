import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { checkThemeCopy, THEME_FILE, THEME_FONTS } from '../src/drift.js';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const CSS = fs.readFileSync(path.join(ROOT, THEME_FILE), 'utf8');

/** 規則の中身を「名前 → 値」にする。コメントは落とす */
function block(selector: string): Map<string, string> {
  const text = CSS.replace(/\/\*[\s\S]*?\*\//g, '');
  const at = text.indexOf(`${selector} {`);
  assert.notEqual(at, -1, `${selector} の規則が無い`);
  const body = text.slice(text.indexOf('{', at) + 1, text.indexOf('}', at));
  const decls = new Map<string, string>();
  for (const part of body.split(';')) {
    const i = part.indexOf(':');
    if (i < 0) continue;
    decls.set(part.slice(0, i).trim(), part.slice(i + 1).trim().replace(/\s+/g, ' '));
  }
  return decls;
}

const light = block(':where(:root)');
const darkByAttr = block(':where(:root[data-theme="dark"])');
const darkByOs = block(':where(:root:not([data-theme="light"]))');

test('暗い表示の 2 か所 (data-theme と OS の設定) は同じ中身', () => {
  assert.deepEqual([...darkByOs], [...darkByAttr]);
});

test('明るい表示で決めた色は、暗い表示でも全部決めている (上に乗る字だけは --ac から作るので両方に効く)', () => {
  const lightNames = [...light.keys()].filter((n) => n !== '--on').sort();
  assert.deepEqual([...darkByAttr.keys()].sort(), lightNames);
  assert.match(light.get('--on') ?? '', /^oklch\(from var\(--ac\) /);
});

test('地・面・線・字とテーマ色は --seed から作り、状態の色はどのアプリでも同じ', () => {
  for (const decls of [light, darkByAttr]) {
    for (const [name, value] of decls) {
      if (name === 'color-scheme') continue;
      if (/^--(ok|need|bad)(-soft)?$/.test(name)) assert.doesNotMatch(value, /var\(/, `${name} はテーマ色に頼らない`);
      else assert.match(value, /var\(--(seed|ac)\)/, `${name} はテーマ色から作る`);
    }
  }
});

// ---- 写しの検査 (checkThemeCopy) ----

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'platform-kit-theme-'));
after(() => fs.rmSync(tmp, { recursive: true, force: true }));

function write(file: string, text: string): void {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text);
}

/**
 * `<場面>/platform-kit` (本体) と `<場面>/app/public/theme.css` (写し) を作る。
 * 字 (fonts/) は既定で両方に同じ物を置く。copyFonts で写し側の字を差し替えられる (null なら置かない)
 */
function scene(name: string, real: string | null, copy: string | null, copyFonts: string | null = 'font') {
  const kitRoot = path.join(tmp, name, 'platform-kit');
  write(path.join(kitRoot, 'package.json'), JSON.stringify({ name: 'platform-kit' }));
  fs.mkdirSync(path.join(kitRoot, 'src'), { recursive: true });
  if (real !== null) write(path.join(kitRoot, THEME_FILE), real);
  const copyFile = path.join(tmp, name, 'app', 'public', 'theme.css');
  if (copy !== null) write(copyFile, copy);
  else fs.mkdirSync(path.dirname(copyFile), { recursive: true });
  for (const f of THEME_FONTS) {
    write(path.join(kitRoot, 'theme', 'fonts', f), 'font');
    if (copyFonts !== null) write(path.join(path.dirname(copyFile), 'fonts', f), copyFonts);
  }
  return { kitSrc: path.join(kitRoot, 'src'), copyFile };
}

test('写しが本体と同じなら問題なし (改行コードの違いは無視する)', () => {
  const { copyFile } = scene('same', ':root { --a: 1; }\n', ':root { --a: 1; }\r\n');
  const r = checkThemeCopy(copyFile);
  assert.equal(r.problem, null);
  assert.ok(r.themeFile?.endsWith(path.join('platform-kit', 'theme', 'theme.css')));
});

test('写しが本体とずれていたら、写しと本体の場所を添えて知らせる', () => {
  const { copyFile } = scene('changed', ':root { --a: 1; }\n', ':root { --a: 2; }\n');
  const r = checkThemeCopy(copyFile);
  assert.match(r.problem ?? '', /ずれています/);
  assert.match(r.problem ?? '', /写し: .*theme\.css/);
});

test('写しが無い・本体が無いも、それぞれ知らせる', () => {
  assert.match(checkThemeCopy(scene('nocopy', ':root {}\n', null).copyFile).problem ?? '', /写しがありません/);
  assert.match(checkThemeCopy(scene('noreal', null, ':root {}\n').copyFile).problem ?? '', /本体が見つかりません/);
});

test('platform-kit が見つからない所では比べない', () => {
  const r = checkThemeCopy(path.join(tmp, 'alone', 'public', 'theme.css'), null);
  assert.deepEqual(r, { themeFile: null, problem: null });
});

test('字 (fonts/) の写しが無い・中身が違う時も知らせる', () => {
  assert.match(checkThemeCopy(scene('nofont', ':root {}\n', ':root {}\n', null).copyFile).problem ?? '', /字 \(fonts\/\)/);
  assert.match(checkThemeCopy(scene('oldfont', ':root {}\n', ':root {}\n', 'old').copyFile).problem ?? '', /dm-sans/);
});

// ---- 字・字の大きさ・角の丸み ----

test('本体の字のファイルが揃っていて、theme.css が全部読み込んでいる', () => {
  for (const f of THEME_FONTS) {
    assert.ok(fs.existsSync(path.join(ROOT, 'theme', 'fonts', f)), `theme/fonts/${f} が無い`);
    assert.ok(CSS.includes(`url(fonts/${f})`), `${f} を読み込んでいない`);
  }
});

test('字の大きさは 4 段、角の丸みは 3 段だけで、小さい順に並ぶ', () => {
  const type = block(':where(html)');
  const px = (n: string) => Number((type.get(n) ?? '').replace('px', ''));
  const sizes = ['--fs-xs', '--fs-s', '--fs', '--fs-l'].map(px);
  const radii = ['--r-sm', '--r-md', '--r-lg'].map(px);
  for (const v of [...sizes, ...radii]) assert.ok(v > 0);
  assert.deepEqual([...sizes].sort((a, b) => a - b), sizes);
  assert.deepEqual([...radii].sort((a, b) => a - b), radii);
  assert.match(type.get('--font') ?? '', /^'DM Sans'/);
  assert.match(type.get('--font-mono') ?? '', /^'JetBrains Mono'/);
});

test('帯 (ヘッダ) の値がそろっていて、ロゴの絵とアプリ名が帯に収まる', () => {
  const type = block(':where(html)');
  const px = (n: string) => Number((type.get(n) ?? '').replace('px', ''));
  for (const n of ['--hd-h', '--hd-mark', '--hd-name']) assert.ok(px(n) > 0, `${n} が無い`);
  assert.ok(px('--hd-mark') < px('--hd-h'), 'ロゴの絵が帯より大きい');
  assert.ok(px('--hd-name') < px('--hd-h'), 'アプリ名が帯より大きい');
  assert.match(type.get('--hd-bg') ?? '', /var\(--bg\)/, '帯の地は地の色から作る');
  assert.match(type.get('--hd-blur') ?? '', /blur\(/);
});

test('本文の幅は 1 段だけで、px で決まっている', () => {
  const type = block(':where(html)');
  assert.equal(type.get('--w-main'), '960px');
  assert.deepEqual([...type.keys()].filter((n) => n.startsWith('--w-')), ['--w-main'], '幅の段が増えている');
});
