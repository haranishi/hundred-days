# 「Security and quality」の警告を直し、繰り返さない仕組みにする
2026-12-04。本人の「Security and Qualityが出ているので直してほしい。なぜ毎回出るのかを教え、設計が原因なら一元化・統一化してほしい」に基づく。
タブの中身と原因は [analysis.md](analysis.md)、手順と捨てた案は [design.md](design.md)。

## 継承と境界
`dependency-audit-ci`（全ロックの監査CI）と `dev-deps-security-2026-10`（依存更新の手引き）を継承する。
PRを止める基準（high・critical）は変えない。公開物が変わるのは、Day076 の dompurify を使う部分だけ。

## 受け入れ条件

### 直す（PR1）
1. Day076 の dompurify を、2件の勧告（GHSA-hrxw-jjj6-2g2j・GHSA-qm7q-q8h9-jg8q）の最小修正版 3.5.0 へ上げる。公開物は `npm run release:static` で作り直し、CIの再現性検査（`Day076 source and release`）を通す。
2. terser を 5.51.3 へ上げる（GHSA-6jpm-p5cq-9q44・5つのロック）。Day079 は親の `@node-minify/terser` が 5.36.0 に固定しているので、`overrides` で上書きする。
3. 版は「勧告の最小修正版・公開から3日以上・取り下げなし・install script なし」。ロック差分の取得先と整合値をレジストリと照合する。
4. `npm run audit:deps` が19件すべてで、重要度を問わず0件になる。
5. サイト全体のビルドが、Day076 の公開物を除き、更新前後で全ファイル一致する。

### 繰り返さない（PR2）
6. Dependabot のセキュリティ更新を、バージョン更新なしで、勧告の最小版・全ロックまとめて1PRで受ける設定（`.github/dependabot.yml`）にする。
7. ロックの置き場所の一覧は `discoverProjects` を唯一の正とする。`dependabot.yml` の `directories` はそこから生成し、漏れと余りを単体試験が検出する。
8. Dependabot が作るPR（Actions のシークレットが空）でも、必須チェックが落ちない。私的NG語スキャンだけを、Dependabot の PR で省く。
9. 毎日の監査は、タブに近い基準にする（重要度を問わず、直せる勧告が残れば失敗。直せない勧告は注記だけ）。PRのゲートは変えない。報告の形が不正なら、成功にせず失敗に倒す。
10. 警告の扱い（誰が・何を・どの順で）を `.kiro/steering/dependency-updates.md` の冒頭1か所に集める。

## 範囲外
- GitHub の設定変更（Dependabot security updates の有効化）は、PR2のマージ後に本人へ確認してから行う。
- 自動マージ、バージョン更新の追随、auto-triage による自動却下は行わない。
- picomatch の例外（期限 2026-12-18）は触らない。修正版が無いので、期限の判断は別。
