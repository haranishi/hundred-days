# 検証の記録（2026-12-04）
PR1（警告を直す）の証拠。PR2 とマージ後の確認は、完了時に追記する。

## 修正前の基準（基点 `c21c40b`）
- `npm run audit:deps` は終了コード1。Day076 の dompurify が high（GHSA-hrxw-jjj6-2g2j・GHSA-qm7q-q8h9-jg8q）。moderate は Day068・080・081・092 に各1、Day079 に4（どれも terser の1勧告）。
- Day076 の公開物は、修正前のまま `release:static` で作り直しても差が0件だった（手元の作り直しが CI と同じ結果になる証拠）。

## 変えたもの
| 場所 | 変更 |
|---|---|
| Day076 `source/package.json`・lock | dompurify 3.4.17 → 3.5.0（完全一致の固定のまま）。lock は直接依存の1行と本体の3項目だけ |
| Day076 公開物 | `release:static` で作り直し。`assets/` の4つのJS（DataPanel・PdfPanel・index・render）の名前が変わり、`index.html` の参照が1か所変わる。中身が変わるのは DataPanel だけ（DOMPurify 3.5.0 を含み、+976バイト）。残り3つは、チャンク名の参照を新しい名前に置き換えると旧版と完全に一致する（機械的に確認） |
| Day068・080・081 `tools/promo`、Day092 `source` の lock | terser 5.51.2 → 5.51.3。版・取得先・整合値の3行だけ |
| Day079 `source` の `package.json`・lock | `overrides` に `@node-minify/terser → terser: 5.51.3` を足す。lock は terser の4か所（版・取得先・整合値・acorn の範囲 `^8.8.2` → `^8.15.0`） |

npm の `--package-lock-only` が付随して書き換えた項目（Day068・080・081 の `"peer": true` 10か所、Day079 の項目の並び順）は採らなかった。Day079 の lock は、npm が作ったものと JSON として完全に一致する。

## 検査（すべて手元・2026-12-04）
- ロック差分の照合：変わった項目は terser（5ロック）と dompurify（1ロック）だけ。取得先は公式レジストリの正規のURL、整合値はレジストリと一致、公開は terser 5.51.3 が13.8日前（2026-11-20）・dompurify 3.5.0 が11.5日前（11-22）、非推奨なし、install系スクリプトなし、`dev` 等の区分は不変。
- `npm ci --ignore-scripts` が Day079・068・092 で成功し、`npm ls terser` が全経路で 5.51.3（Day079 は `@node-minify/terser` 配下も 5.51.3）。
- terser の動作：旧 5.36.0 と新 5.51.3 に同じ入力を渡し、出力コードが動いて同じ結果になり、ソースマップも出る（サイズは 426 → 422 バイト）。
- Day076：型検査に成功、単体 175成功・9スキップ（12/3 と同じ内訳）。公開物は新しいJSが "DOMPurify 3.5.0" を含み、古いファイル名を参照する箇所は残っていない。
- サイト全体のビルド：基点・修正後とも3,994ファイル。差は Day076 の公開物の9行（入れ替え4組＋`index.html`）だけで、残りは全ファイルが一致。
- `npm run audit:deps`：19プロジェクトすべて合格。**重要度を問わず0件**（修正前は high 1・moderate 7）。例外は picomatch（12/18まで）のみ。終了コード0。
- ルートの単体試験 6,700件中 6,699成功・1スキップ・失敗0。構文検査 2,974ファイル・エラー0。公開前スキャン（`--public`）は漏洩なし。

## 手元でできなかったこと
- Day076 のブラウザ試験（E2E）。この Mac では Chromium が起動しない（12/3 と同じ）。CIの `Day076 source and release` と `Build and browser test` が確かめる。
- 公開物が、Day076 の画面で実際に動くこと。dompurify は HTML の取り込み（変換ツール）で使われ、`SAFE_FOR_TEMPLATES` は指定していないので、勧告の条件には当たらない。更新の意図は、公開物から古い版を無くすこと。
