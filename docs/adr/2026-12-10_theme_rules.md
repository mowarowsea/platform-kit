# 共通の見た目は「テーマ色の色相のまま、役割ごとの明るさと鮮やかさを共通にする」で決める

> 状態: 採用
> 日付: 2026-12-10
> 仕様: [theme/CLAUDE.md](../../theme/CLAUDE.md), `theme/theme.css` の頭のコメント
> 主なコード: `theme/theme.css`, `theme/fonts/`, `src/drift.ts`（`checkThemeCopy`）

## 背景

ユーザーの依頼は「デザインの統一をある程度やりたい」。調べた今の姿: 地の色が暖かい組（pinax・PowerDowner・SD-Ruiz）と冷たい組
（LocalLauncher・Chotgor・DryEyes）に分かれ、字は 3 通り、角の丸みは 10〜16px。明るい表示が無いのは LocalLauncher と SD-Ruiz。

測った事実（OKLCH）: 明るい表示の地・面・線の明るさは既にほぼそろっていた（地 0.965〜0.977）。ばらつくのは暗い表示の地（0.13〜0.22）と色味の強さ
（字の鮮やかさは DryEyes・Chotgor が 0.04 前後、pinax は 0.004）。テーマ色からの色相のずれは PowerDowner・SD-Ruiz が 15° 以内、
LocalLauncher・DryEyes が 10〜40°（字に Tailwind の slate）、pinax が 10〜44°（黄色側に回して紙に見せていた）、Chotgor が 86〜107°（緑のテーマ色に紺の地）。

## 決めたこと

- 色（見比べページ https://claude.ai/artifact/8zy7epPVxnur3YZiyfVFZQ で、ユーザーが「ふつう・pinax 0°・Chotgor 緑 0°」を選んだ）
  - 地・面・線・字は色相をテーマ色のまま。どのアプリも回さない。明るさと鮮やかさは役割ごとに共通で、当時の 6 アプリの真ん中の値（「ふつう」）。
    薄い字だけ、コントラスト 3 に届かないので 0.69 → 0.64
  - テーマ色は明るい表示でそのまま、暗い表示で明るさ +0.10（pinax・PowerDowner・Chotgor 管理画面のやり方）。暗い表示しか無いアプリは今の色から 0.10 引いた色を `--seed` にする
  - 上に乗る字は、テーマ色の明るさが 0.63 未満なら白、以上なら黒に近いテーマ色。状態の色は全アプリ共通（緑 152°・紫 300°・赤 27°）
  - 当時との差（OKLab の距離の平均、明るい / 暗い。0.02 で見比べて分かる、0.05 で別の色）: Chotgor 0.042 / 0.053、LocalLauncher 暗い 0.047、
    DryEyes 0.037 / 0.041、SD-Ruiz 暗い 0.026、pinax 0.023 / 0.024、PowerDowner 0.019 / 0.014
- 字・大きさ・角（見比べページ https://claude.ai/artifact/5aDZvrKVquR2D22Xs1ne9A）: 英数字だけ DM Sans、大きさは小さめの 4 段（11 / 12 / 14 / 16）、
  等幅は JetBrains Mono、角はふつう（6 / 8 / 12）。ロゴの字はアプリごとのまま
- 帯（見比べページ https://claude.ai/artifact/KkQbUwXj9eSPiaWcJ9Y5Ta）: 半透明 + ぼかし・高さ 48px・絵 28 + 名前 18。検索やメニューは帯の下の 2 段目で、ユーザーの希望で開閉式
- 本文の幅（見比べページ https://claude.ai/artifact/9jqsRir3BZhy3bd1uVo64g）: 全部 960 の 1 段、ロゴは本文の左端に合わせる。pinax だけ窓いっぱい
- ユーザーには方向と深さを選んでもらい、当て込みと見比べはこちらで回した

## 棄却した案

- 地の色を全アプリ共通にする（A 紙と墨・B 夜の青灰・C 白と黒）— ユーザーが「各システムのテーマカラーを大切にしたい」と退けた
- 「しっかり」（明るい表示で当時の最大の 1.3〜2.2 倍）— pinax の地が桃色・字が赤茶に寄った
- pinax の地を +35° 回して紙に寄せる / Chotgor の地を +95° 回して紺を残す — 色相はどのアプリも回さない
