# 依存更新の手引き：ソースと公開物の結び目

`source/` や `tools/` の依存を更新するときは、各DayのCIと公開物の関係を先に確認する。
検証の記録は [2026-10-23](../specs/dev-deps-security-2026-10/verification.md) と [2026-12-18](../specs/security-quality-2026-12/followup-2026-12-18.md) にある。

## 警告が出たときの流れ（正本・2026-12-04）
GitHub の「Security and quality」の数字は Dependabot アラート。毎回出る理由と数字は [analysis.md](../specs/security-quality-2026-12/analysis.md)。
勧告は外から約5日に1回届き、検出の基準は3つある。**PRを止める基準は変えない**（high・critical）。

| 見るもの | 基準 | 役割 |
|---|---|---|
| `npm run audit:deps`（PR・mainの必須チェック） | high・critical だけ失敗 | 作業を止める最低線 |
| `npm run audit:deps -- --strict`（毎日の定期監査） | 重要度を問わず、直せる勧告が残れば失敗。直せない勧告は NOTE として出すだけ（high・critical は従来どおり失敗） | タブに近い基準。アラートが付く前から知らせ、直るまで毎日出る |
| Dependabot アラート（タブ） | 全重要度。勧告の公開から0.4〜44時間後に付く | 通知と、セキュリティ更新PRの元 |

直す担い手は、勧告の型で決まる。

| 型 | 担い手 |
|---|---|
| 配信されない依存（`source/`・`tools/`）で、親の範囲に修正版が入る | Dependabot のセキュリティ更新PR（全ロックまとめて1本）。CIが緑でも、**選ばれた版の公開日を確かめる**（`npm view <部品> time --json`）。3日未満なら待つ。Dependabot は `cooldown` を守らない |
| 公開物に入る依存（Day076 の dompurify など） | 下の手順。公開物を作り直す（Day076 は `npm run release:static`）。PRだけでは再現性検査が赤くなる |
| 親が版を固定している・`overrides` が要る | 下の手順。使う側ごとに `overrides` で上書き（Day079 の terser が先例） |
| 修正版がどこにも無い | `AUDIT_EXCEPTIONS`（high だけ・期限つき）。下の落とし穴を見る |

- 自動PRを受ける設定は `.github/dependabot.yml`。`npm run deps:sync` が `audit:deps` と同じロックの一覧から生成し、ロックが増えて同期を忘れると単体試験が落ちる。
- Dependabot が起こしたワークフローは、Actions のシークレットを読めない。`ci-deploy.yml` の私的NG語スキャンだけを、その PR で省く（mainへのマージ後は全スキャンが走る）。シークレットを前提にした工程を足すときは、同じ扱いにする。
- 外の勧告で `audit:deps` が全PRを止めることがある（2026-11-18 picomatch・2026-12-04 dompurify）。直す PR 自体は通る。

## 更新しても公開物は勝手に変わらないが、3つの結び目がある
サイトが配信するのは、各Dayにコミットされたビルド済みの公開物。`source/` と `tools/` は配信されない（`scripts/lib/dist-files.mjs` の `SOURCE_DIRS_BY_APP`）。

| 結び目 | 内容 | 対象 |
|---|---|---|
| 再現性検査 | CIが作り直し、公開物の変更・削除・追加があれば失敗する。Day56 は `npm run build`、58 は `npm run release`、76・80 は `npm run release:static` | Day56・58・76・80 |
| 記録の単体試験 | `package.json` と lock を含むソースのハッシュが `build-record.json` と合う。合わせるには `npm run release` で公開物ごと作り直す | Day61 |
| ライセンス表記 | `legal/` に vite・rolldown の版が載る。`prebuild` が lock から書き直す | Day59・61 |

Day80 の検査は共通の `ci-deploy.yml` にある。Vite の先読み処理に加え、Vite が要求する Rolldown の圧縮処理でも JS の内容とファイル名が変わる。開発専用の依存でも、ロックだけの更新で再現性検査に失敗することがある。

## 手順
1. 版を選ぶ。警告の修正版のうち**いちばん古い版**で、公開から3日以上、取り下げなし、install script なし。最新へは追随しない。
2. 編集する。`npm install <部品>@<版> --package-lock-only --ignore-scripts --no-audit --no-fund --before=<3日前の日付>`。固定指定のDayは `--save-exact`。推移的な部品は `npm update <部品>` に同じ引数。
3. ロックの差分を監査する。取得先が公式レジストリだけ、整合値がレジストリの値と一致、公開日が3日以上前、install script の有無、実行時の部品（`dev` でない項目）が不変。
4. `npm ci --ignore-scripts` で入れ直し、そのDayの手順（試験・ビルド・リリース）を流す。更新前のmainでも同じ手順を先に流して、基準にする。
5. 公開物の差を見る。結び目が要求するDayだけ公開物を更新し、そのDayのE2Eを通す。要求しないDayは作り直さない。
6. サイトのビルド（`npm run build`）を前後で全ファイル比較する。ビルドは決定的なので、違いはそのまま更新の影響になる。

## 落とし穴
- 配信規則とmeta.jsonで非配信と確認した `source/`・`tools/` は、lockで `dev` の付かない依存も、公開物のバイト差分が0件で、サイト全体のビルドが更新前後で全ファイル一致すれば更新できる。Day61は `npm run release` と記録の単体試験をやり直す。
  先例は2026-11-17のDay79と、[2026-12-03のDay61・68・76・79・80・81](../specs/dependency-audit-ci/followup-2026-12-03.md)。
- **npm 12 の `--package-lock-only` は、同梱依存を持つパッケージで `EALLOWREMOTE` になる**（Day59 の `@tailwindcss/oxide-wasm32-wasi`）。`--allow-remote=all` は全URLの取得を許すので使わない。`--package-lock-only` なしの通常の更新にする。
- vitest 5.0.3 は `why-is-node-running` を 3.2.1 に固定する。lock の差分で下がって見えるが、正しい。
- 脆弱性の照会（OSV など）は、**既知の脆弱な版を見つけられることを先に示す**。zsh は変数を空白で分割せず、`echo` が `\n` を展開し、`=` で始まる語も展開する。照会が壊れて全部0件になり、危うく安全と読むところだった。更新前のロックで、Dependabot と同じ件数の勧告が出るか照合する。
- Day61 の記録の単体試験は、リリースの前に流すと必ず失敗する（ソースのハッシュが変わるため）。`npm run release` の後に流す。
- 更新前から作り直した出力と公開物が違うDayもある（2026-12-18 の Day59・64）。一時コピーで更新前後を比べ、公開物との差と区別する。Day59 は `prebuild` でソース側の通知も変わる。再リリースしないときは、公開中の JS に対応する `legal/` と `source/public/legal/` を両方維持する。
- **勧告の影響範囲は複数の版の系統にまたがる**（2026-12の semver は5系・6系・7系）。監査の表示は1勧告につき1範囲にまとまる。`gh api /advisories/<ID>` で全部の範囲を見て、系統ごとの修正版へ上げる。主版本をまたぐ上書きは、その系統に修正版が無いときだけにする。
- **修正版が新しい主版本にしか無いとき**（2026-11-01のglob 14・minimatch 11）は、使う側が追随するまで、最初の修正版の完全一致で`overrides`に固定する。範囲は使う側ごとに絞る。公開の形が変わる部品（minimatchは9から、関数でなく名前つきのオブジェクト）を全体へ強制すると、OSVは0件でlintも通るのに、使っていないルールだけが`is not a function`で落ちる（Day79のjsx-a11y）。互換は、元の版と新しい版に同じ入力を流して、結果の一致で確かめる。詳細は`.kiro/specs/dev-deps-security-2026-10/followup-2026-11-01.md`。
- **修正版がどこにも無いとき**（2026-11-18のpicomatch・GHSA-fc5q-39xc-vjpf）は、`overrides`で固定できる版が無く、`audit:deps`が全PRを止める。`scripts/lib/dependency-audit.mjs`の`AUDIT_EXCEPTIONS`に、勧告ID・期限（30日を目安）・理由を足して凌ぐ。足す前に確かめること：①修正版が本当に無い（`gh api /advisories/<ID>`の`first_patched_version`と、npmの`latest`）②影響する部品が全ロックで`dev`のみ（lockの`dev`フラグ）で配信物に入らない。critical・別の勧告が混ざる部品は例外にできない。修正版が出たら、手順どおりに上げて一覧から消す。期限が切れたのに修正版が無いときは、理由を書き直して期限を延ばす（PRで見直す）。**延ばす前に、勧告が撤回されていないかを `gh api /advisories/<ID> --jq .withdrawn_at` で確かめる**（picomatch の勧告は、例外を足した2026-11-18のうちに撤回されていた。気づかず期限まで残し、12-18に消した）。経緯は`.kiro/specs/dependency-audit-ci/followup-2026-11-18.md`。
- **Day79 の `source/` の Next.js は、配信されない旧実装の依存**。現在の公開版は Vite で作った静的SPA（`meta.json` に `externalUrl` は無い）で、公開JSに Next のサーバー機能は入っていない。Next.js ソースに対する型検査・lint・単体・ビルド・専用E2Eは CI に無く、更新前から失敗する（`og-font.ts` の欠落、`RaceGame.tsx` の未定義名など。ブラウザ試験は描画の失敗で始まらない）。共通の依存監査（`audit:deps`）と公開版の横断検査は CI にある。確認は、更新前の main で同じ手順を流して基準を取り、更新後と比べる（終了コード・型エラー・lint の指摘・単体の集計の一致を見る。時間・色コード・版表示などの揺れは除く）。ここの `next` を上げても配信物は変わらない（2026-11-17 の 16.4.5 への更新で、サイト全体のビルドが更新前後で全ファイル一致した）。詳細は`.kiro/specs/dev-deps-security-2026-10/followup-2026-11-17.md`。
