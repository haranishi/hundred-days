# 設計
原因（[analysis.md](analysis.md) のA〜E）への対策を、2つのPRに分ける。PR1 が通らないと `audit:deps` が全PRを止めるので、PR1 を先にマージする。

## 原因と対策の対応
| 原因 | 対策 | PR |
|---|---|---|
| D 全PRが止まっている | dompurify を 3.5.0 へ。公開物を作り直す | 1 |
| 現在のタブ（terser 5件） | terser を 5.51.3 へ | 1 |
| C 直す仕組みが無い | Dependabot security updates を、設定ファイルで「最小版・全ロック1PR」にして有効化 | 2 |
| C 一覧の二重管理 | ロックの一覧は `discoverProjects` が正。`dependabot.yml` は生成し、試験が差を検出 | 2 |
| C 自動PRがCIで必ず赤くなる | 私的NG語スキャンだけ、Dependabot のPRで省く | 2 |
| B CIとタブの基準が違う | 毎日の監査は全重要度・直せる勧告が残れば失敗。PRのゲートは据え置き | 2 |
| 手引きの散在 | `dependency-updates.md` の冒頭に「警告の扱い」の表を置く | 2 |
| E 公開物に入る依存 | 自動化しない。手引きに「作り直しが要る」判定を書く | 2 |

## PR1 の手順（手引きの6手順に従う）
- 版の選び方：勧告の最小修正版。dompurify は 3.5.0（2026-11-22公開）、terser は 5.51.3（2026-11-20公開）。どちらも3日以上たっている。最新（dompurify 3.5.1 は12/2公開）へは追随しない。
- terser の4つ（Day068・080・081 の `tools/promo`、Day092 の `source`）は、親の範囲（`^5.31.1`・`^5.49.2`）に入るので、ロックだけを書き換える。npm の一時的な解決条件（`overrides`）で 5.51.3 を選び、`package.json` には残さない。
- Day079 は `@node-minify/terser@9.0.1` が terser を 5.36.0 に固定。`overrides` に `@node-minify/terser → terser: 5.51.3` を足す（既存の glob・ws と同じ「使う側ごとに絞る」型）。
- dompurify は直接依存で、`package.json` が完全一致の固定。`--save-exact` で 3.5.0 にする。Day076 は `release:static` で `assets/`・`licenses/` などを作り直してコミットする。
- 検証：ロック差分の取得先・整合値をレジストリと照合、`npm ci --ignore-scripts`、各Dayの手順、サイト全体のビルドを前後で全ファイル比較。

## PR2 の設計
- `.github/dependabot.yml`：`package-ecosystem: npm`、`open-pull-requests-limit: 0`（バージョン更新を止める。セキュリティ更新は別枠で固定10本まで）、`groups.security.applies-to: security-updates`・`patterns: ["*"]`、`rebase-strategy: disabled`（CIが長く、更新のたびに走り直すのを避ける）、`commit-message.prefix: "fix(deps)"`。`directories` は生成。
- `scripts/sync-dependabot.mjs`：`discoverProjects` の結果から `dependabot.yml` を書く。`--check` は差があれば終了コード1。`npm run deps:sync`。
- `ci-deploy.yml`：私的NG語スキャンの条件に `github.actor != 'dependabot[bot]'` を足す。公開スキャン・gitleaks・単体・監査・ビルド・ブラウザ試験は省かない。mainへのマージ後の push では全スキャンが走る。
- `audit-dependencies.mjs --strict`：通常の判定に加え、重要度を問わず `fixAvailable` が偽でない勧告が残るプロジェクトを失敗にする。直せないものは「注記」として出し、失敗にしない（high・critical は通常の判定で失敗のまま）。`dependency-audit.yml`（毎日）だけが使う。
  - 同じ勧告は URL で1件にまとめる。有効な例外で合格の high は、直せる候補があっても数えない（同じ部品の別の勧告は数える）。
  - 報告の形が不正（`via` が空・配列でない・存在しない部品を指す、勧告に行き着かない部品、修正候補が不正）なら、見落としで成功にせず失敗に倒す。
  - 表示は、勧告の ID・重要度・部品・影響する版の範囲だけ。npm の勧める版は出さない（下の落とし穴）。

## 検討して捨てた案
- **auto-triage で開発用の警告を自動却下**：タブは静かになるが、この repo の方針（開発用の道具も供給網の入口）に反し、直さないまま隠す。
- **PRゲートを差分方式（dependency-review）へ**：外の勧告で全PRが止まる結合は消えるが、既知の high を残したままマージできる。本人が決めた基準（要件5）を弱めるので、提案にとどめる。
- **自前の自動修正ボット**：Dependabot が最小版を選ぶので、同じことを作り直すだけになる。直せない型（固定・overrides・公開物）は手引きに残す。
- **全Dayを npm workspaces に統合**：ロックの数は減るが、Day ごとの再現性（`build-record.json` のソースのハッシュ）と独立したビルドが壊れる。
- **`pull_request_target` で公開物を自動で作り直す**：書き込み権限つきで依存のスクリプトが走り、供給網の入口になる。
- **3日ルールの機械化（ロック差分の公開日検査）**：Dependabot の更新には `cooldown` が効かない。ただし最小版を選ぶので、実害は小さい。必要になったら足す（未実施）。

## 落とし穴
- Dependabot が起こしたワークフローは、Actions のシークレットを読めず、`GITHUB_TOKEN` は読み取りのみ。シークレットを前提にしたステップは必ず落ちる。
- 公開物に入る依存（Day076 の dompurify など）の更新は、Dependabot のPRだけでは完結せず、再現性検査で赤くなる。手引きの手順で作り直す。
- 修正版が親の固定・`overrides` に阻まれる型（Day079 の terser）は、Dependabot では直せない。毎日の監査が残りを知らせる。
- `npm audit` の `fixAvailable` は、最新側の版や親の引き下げを勧めることがある（Day079 は `@opennextjs/cloudflare@0.2.1`、dompurify は最小の 3.5.0 でなく 3.5.1）。直す版の根拠にせず、手引きの規則（最小の修正版・公開から3日以上）で選ぶ。直せるかどうかの判定（偽かどうか）にだけ使う。
- Dependabot のアラート API は、`state=all` を受け付けず空の配列を返す。`state=open,fixed,dismissed,auto_dismissed` と並べる。
