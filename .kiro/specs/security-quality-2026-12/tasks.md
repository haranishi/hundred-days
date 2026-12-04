# タスク
証拠は [verification.md](verification.md)。PR1 → マージ → PR2 の順。

## PR1：警告を直す
- [x] 1.1 dompurify を 3.5.0 へ（package.json・lock）。`npm ci --ignore-scripts`・型検査・単体を通す
- [x] 1.2 Day076 の公開物を `release:static` で作り直す（`assets/`・`licenses/` など）
- [x] 1.3 terser を 5.51.3 へ（Day068・080・081 の promo、Day092 の source はロックのみ。Day079 は overrides）
- [x] 1.4 ロック差分の取得先・整合値・公開日・install script をレジストリと照合する
- [x] 1.5 `npm run audit:deps` が19件すべて0件。サイト全体のビルドを前後で比較（Day076 の公開物のみ差）
- [ ] 1.6 別系統のレビュー → PR → CI → マージ → 本番確認 → アラートが閉じるのを確認

## PR2：繰り返さない仕組み
- [ ] 2.1 `scripts/sync-dependabot.mjs`・`dependabot.yml`・単体試験・`npm run deps:sync`
- [ ] 2.2 `ci-deploy.yml` の私的NG語スキャンを Dependabot の PR で省く（条件を守る試験つき）
- [ ] 2.3 `audit-dependencies.mjs --strict`・`dependency-audit.yml`・単体試験
- [ ] 2.4 `dependency-updates.md` の冒頭に「警告の扱い」を書く（100行以内）
- [ ] 2.5 別系統のレビュー → PR → CI → マージ → 本番確認
- [ ] 2.6 本人の確認のうえ、Dependabot security updates を有効にする。実PRの出方を確認する
