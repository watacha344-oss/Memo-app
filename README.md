# Typewriter Memo

紙に打つように書けるメモアプリです。iPadとスマホのブラウザで動き、ホーム画面に入れるとアプリのように使えます。

## できること
- タイプライター風の紙に書く。打つたびに音が鳴り、日本語は確定したときに印字される
- 部屋の明かりと卓上ライトの切り替え、文字の大きさ3段階
- 外付けキーボードと画面のキーボード、縦横の画面
- 書いたメモは「Box」の本棚に、50種類の装丁の本として並ぶ。検索、並べ替え、削除と取り消し
- 自動保存。一度開けばオフラインでも使える

## メモの置き場所
メモは、使っている端末のブラウザの中だけに保存されます。どこにも送りません。
- 端末どうしの同期と、メモの暗号化は**まだありません**
- ブラウザのサイトデータを消すと、メモも消えます。書き出しやバックアップもまだありません
- iPadでは、Safariで開いたときと、ホーム画面に入れたアプリとで、メモの置き場所が別です。**先にホーム画面へ入れてから**書き始めてください

## 構成
| 場所 | 役割 |
|---|---|
| `index.html` `css/app.css` | 画面 |
| `js/app.js` | 本体(音、印字、入力、保存、Box) |
| `js/keysound.js` | 打つ音の録音データ |
| `js/update.js` `sw.js` | 自動更新とオフライン |
| `tools/build.mjs` | 配信用の `dist/` を作り、版の名前を書き込む |
| `vercel.json` | 公開の設定と安全用のヘッダ |
| `tests/` | 画面・メモの保護・攻撃・オフラインのテスト |

## テスト
```
node tools/build.mjs
pip install -r tests/requirements.txt && playwright install chromium
for t in ui data security pwa; do python3 tests/${t}_test.py; done
```
GitHubでは、PRとmainへの反映のたびに自動で走ります。

## 更新のしくみ
mainに入ると、Vercelがコミットごとに新しい版を作ります。端末は起動時・アプリに戻ったとき・30分ごとに新しい版を探し、**Boxを開いて何もしていないとき**に入れかえます。書いている途中の画面は読み込み直しません。

## 使わせてもらっているもの
- 打つ音: "Typing on a mechanical keyboard" by IRF1010N ([Freesound 583085](https://freesound.org/s/583085/)、CC0 1.0)
- 書体: Special Elite(Apache License 2.0)、しっぽり明朝(SIL Open Font License 1.1)。Google Fontsから読み込む
