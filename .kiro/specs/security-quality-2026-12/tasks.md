# タスク
証拠は [verification.md](verification.md)。PR1 → マージ → PR2 の順。

## PR1：警告を直す
- [x] 1.1 dompurify を 3.5.0 へ（package.json・lock）。`npm ci --ignore-scripts`・型検査・単体を通す
- [x] 1.2 Day076 の公開物を `release:static` で作り直す（`assets/`・`licenses/` など）
- [x] 1.3 terser を 5.51.3 へ（Day068・080・081 の promo、Day092 の source はロックのみ。Day079 は overrides）
- [x] 1.4 ロック差分の取得先・整合値・公開日・install script をレジストリと照合する
- [x] 1.5 `npm run audit:deps` が19件すべて0件。サイト全体のビルドを前後で比較（Day076 の公開物のみ差）
- [x] 1.6 PR #249 → CI 全合格（6分割のブラウザ試験を含む）→ マージ（2026-12-04 12:57 JST）。別系統のモデルレビューは省き、ロック差分のレジストリ照合・全体ビルドの前後比較・CI で確かめた
- [x] 1.7 本番反映（13:24 JST）と、GitHub のアラートが閉じたことを確認した（[verification.md](verification.md) の「マージ後の確認」）

## PR2：繰り返さない仕組み
- [x] 2.1 `scripts/sync-dependabot.mjs`・`dependabot.yml`・単体試験・`npm run deps:sync`
- [x] 2.2 `ci-deploy.yml` の私的NG語スキャンを Dependabot の PR で省く（条件を守る試験つき）
- [x] 2.3 `audit-dependencies.mjs --strict`・`dependency-audit.yml`・単体試験
- [x] 2.4 `dependency-updates.md` の冒頭に「警告が出たときの流れ」を書く（100行以内）
- [x] 2.5 別系統のレビュー（指摘5件を反映）→ PR #250 → CI 全合格 → マージ（13:27 JST）→ main の CI と本番デプロイ成功（13:52 JST）
- [x] 2.6 Dependabot security updates を有効にした（13:27 JST ごろ・本人が承認済み）。実PRの出方は、次の勧告が届くまで未確認

## 次の勧告が届いたとき
最初の実PRで、全ロックが1本にまとまるか・最小の版か・CI が緑か・選ばれた版の公開が3日以上前かを確かめる。見る順番は `dependency-updates.md` の冒頭。
