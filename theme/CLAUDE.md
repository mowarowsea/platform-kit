# 共通の配色 (theme.css)

`theme.css` は、自作サービス全部の色の決まり。各アプリは自分のテーマ色を `--seed` に 1 行書くだけで、
地・面・線・字・テーマ色の使い方・状態の色が決まる。決まりの中身と理由は `theme.css` の頭のコメント。

`src/` の外に置いているのは、写しを置く場所がアプリごとに違う (画面を配る所に置く) ため。
`src/kit` の写しの検査 (checkKitCopy) とは別に、`src/drift.ts` の `checkThemeCopy` で見張る。

## 写しを持つシステム

| システム | 写しの場所 | 読み込む所 | --seed | ずれの検査 | 動いている画面が替わる時 |
|---|---|---|---|---|---|
| pinax | `pinax\public\theme.css` | `public/index.html` の `<link>` | `#AD3D2B` | `src/kit.test.ts` | 保存した瞬間 (次に開いた時) |
| PowerDowner | `PowerDowner\public\theme.css` | `public/index.html` の `<link>` | `#c9820e` | `src/kit.test.ts` | 保存した瞬間 (次に開いた時) |
| DryEyes | `DryEyes\frontend\src\theme.css` | `frontend/src/index.css` の `@import` | `#4f46e5` | `backend/src/__tests__/kit.test.ts` | 画面を組み立て直した時 (`frontend` で `npm run build`) |
| Chotgor 管理画面 | `Chotgor\backend\static\theme.css` | `backend/templates/base.html` の `<link>` | `oklch(54% 0.13 158)` | `tests/test_theme_copy.py` | 次に開いた時 |
| Chotgor チャット | `Chotgor\frontend\src\theme.css` | `frontend/src/index.css` の `@import` | (同じ) | (同じ) | 開発版 (:3000) は保存した瞬間、本番 (:8000/app/) は `frontend` で `npm run build` した時 |
| SD-Ruiz | `SD-Ruiz\web\src\theme.css` | `web/src/index.css` の `@import` | `oklch(from #c99bab calc(l - 0.1) c h)` | `server/theme-copy.test.ts` (web 側には Node の型が無いので server 側) | 画面を組み立て直した時 (`npm run build`) |
| LocalLauncher | `LocalLauncher\static\theme.css` | `static/index.html` の `<link>` | `oklch(from #7c3aed calc(l - 0.1) c h)` | `tests/test_theme_copy.py` | 次に開いた時 |

明るい / 暗いをアプリの中で切り替えるもの (Chotgor チャット・DryEyes) は、`<html data-theme="light|dark">`
も付ける。付けないと、アプリで明るい表示を選んでも OS が暗い表示なら暗くなる。
SD-Ruiz と LocalLauncher は今は暗い表示だけで、`index.html` の `<html data-theme="dark">` で固定している
(どちらも暗い地に合わせた淡い色や直書きの色が残っていて、明るい表示を足すならそれも作り直す)。

## ここを直したら

1. 本体 (`theme/theme.css`) を直して、platform-kit で `npm run check`
2. 上の表の写しを全部、本体の中身で上書きする
3. 表の「ずれの検査」を全部回す (pinax・PowerDowner は `npm test`、DryEyes は `backend` で `npm test`、
   SD-Ruiz は `npm test`、Chotgor と LocalLauncher は `pytest` の該当ファイル)
4. 組み立て直しが要るもの (表の右の列) は組み立て直し、明るい表示と暗い表示の両方で画面を見る
5. コミットは本体と各システムにそれぞれ

## アプリ側の書き方

- アプリの色の名前 (`--brand`、`--panel` など) は残してよい。中身を `var(--ac)`・`var(--sf)` のように
  共通の色へ向ける。テーマ色を暗くした押下中の色のように、共通に無い色は共通の色から作る
  (`oklch(from var(--ac) calc(l - 0.07) c h)`)
- 状態の色で塗った面の上の字は `var(--sf)` にする。状態の色は明るい表示では暗め、暗い表示では
  明るめなので、面の色と逆になって読める
- 共通の色に無い意味の色 (pinax の要確認の橙、Chotgor のメモリの種類など) は、アプリが持ったままでよい
