# Typewriter Memo

タイプライター風のメモPWA。ビルドは `dist/` への写しだけで、ライブラリは使わない。仕様と決定事項は `SPEC.md`。

## 進め方
- ブランチとPRで進める。**mainへのマージは、持ち主がそのPRを名指しで許可するまでしない**
- 公開リポジトリなので、鍵・個人情報・未修正の弱点の手順を書かない
- 仕様が変わったら `SPEC.md` を同じPRで直す

## 確かめ方
`node tools/build.mjs` のあと、`python3 tests/ui_test.py`、`data_test.py`、`security_test.py`、`pwa_test.py`。
見た目を変えたら、幅360・412・834・1194で自分の目で見る。

## 守ること
- 保存データは localStorage の `twmemo.v1`。形を変えるときは、前の形も読めるようにし、`clean()` で全項目を確かめる
- 書き込むのは、最後にそろえた内容(`synced`)から変わったときだけ。両方で変わっていたら両方残す
- メモの文字は `textContent` で入れる。`innerHTML`、HTMLの中の `style="..."` や `onclick` は使わない(CSPで止まる)
- 外へ通信するときは `vercel.json` のCSPも直す
- 音は `beforeinput` で、画面を描く前に鳴らす。描き直しを待つと連打で遅れる
- 透明な `#ta` と、その下の `#ink` の折り返しは必ず同じにする
- ファイルを足したら、`tools/build.mjs` の一覧に入るか見る
