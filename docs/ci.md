# PRをマージする前のチェック

普段の変更では、ローカルで `npm run check` を実行し、PRの共通CIが成功してからマージする。
画面や操作を変えた場合は、対象Dayの実操作と下記の目視項目も確認する。

## 共通CIで毎回確認する項目

| 項目 | 検出する問題 |
| --- | --- |
| Git履歴のシークレット検査 | 過去のコミットを含む秘密値の混入 |
| 公開前チェック | トークン・ローカルパス・非公開ファイルの追跡・著者メール設定 |
| 個人NGワード検査 | Secretsに登録した非公開語句の混入。同一リポジトリのPRとmainで実行。Dependabot のPRはシークレットを読めないので省く（mainへのマージ後は実行） |
| JavaScript構文チェック | 自作の `.js`・`.mjs`・`.cjs` の構文エラー |
| 単体テスト | 各Dayのロジックと検査スクリプトの回帰 |
| 依存監査 | ルート・source・動画toolsの全npm lockを照会し、high/critical・通信エラー・lock不整合を検出。毎日の定期監査は `--strict` で、重要度を問わず直せる勧告が残れば失敗（GitHubのタブに近い基準。直せない勧告は NOTE として出すだけ）。手引きは [依存更新の手引き](../.kiro/steering/dependency-updates.md) |
| ビルド | README一覧・共有ファイルの同期漏れと公開サイトの生成失敗 |
| ブラウザテスト | 各Dayの既存テスト、共有機能、セキュリティヘッダなどの回帰 |

ブラウザテストは6台に分割し、各テストファイル内の順序と1 workerを維持する。
どのファイルをどの台で流すかは、CIで測ったテストファイルごとの所要時間から決める（件数ではなく時間で均等にする。`scripts/e2e-shards.mjs`・[仕様](../.kiro/specs/ci-e2e-shard-balance/requirements.md)）。
CIでは `test.only` をエラーにし、一部のテストだけを実行した状態での成功を防ぐ。
アプリが増えても、変更されたDayだけに絞らず、既存の全ブラウザテストを実行する。

`Build and browser test` は既存のブランチ保護で必須になっている共通CIの集約結果。
前段の検査か6分割のブラウザテストが失敗・キャンセル・skipになると、このチェックも失敗する。
mainへのマージ後も同じ検査を行い、成功した場合に既存の本番デプロイへ進む。
Day56・58・64のソース検証は、引き続き各Day専用ワークフローの対象パス変更時に実行する。

## 手元で同じ検査を実行する

Node.js 24と、ローカル専用の `.precheck-ng.txt` を用意する。
初回設定は [運用手順](ops.md#公開前チェックprecheck) を参照する。

```bash
npm ci
npm run check
npx playwright install chromium
npm run test:e2e
```

対象Dayだけのブラウザ確認では `npm run test:e2e -- tests/e2e/day-066.spec.mjs` のように指定する。
CIの分割を再現する場合は、担当のファイルを `node scripts/e2e-shards.mjs plan 1/6` で出して渡す（`npm run test:e2e -- $(node scripts/e2e-shards.mjs plan 1/6)`）。出力が空だと全テストが流れるので、先に出力を確かめる。
フォークPRでは非公開の語句を渡さず、`npm run precheck -- --public` で共通の漏洩検査を行う。
通常の `npm run precheck` は、NGワード設定が欠落・空・不正な場合に失敗する。

ルートは素のJavaScriptなので、一律のTypeScript・ESLint検査は設けない。
TypeScript製Dayのソースを変える場合は、その `source/package.json` の型検査・lint・テスト・リリース手順も確認する。
構文検査では生成済みのassets/game/dist、vendor、評価用の記録を除く。これらの動作はビルドとブラウザテストで確認する。

## 下書きのDayと横断の検査

共有・OGP・ヘッダーの横断の検査（`shared-share`・`security-headers`）は、このサイトで配信するアプリ本体（`status: "published"`）だけが対象になる。
`external-days` は、外部で公開したDay（`status: "external"`）の一覧のカードと素材を見る検査で、こちらも下書きは対象外。
ビルドは下書きのDayを `dist/` に入れないので、下書きの違反は、公開に切り替えたPRのCIで初めて見つかる。Day70とDay71で続けて起きた。

この穴は2か所で埋めている。
単体テストの静的な契約（`scripts/lib/publish-contract.mjs`）は、canonical・OGP・共有文のように、HTMLと `meta.json` の文字列だけで決まる項目を、下書きを含む全Dayに当てる。共通CIでも `npm run check` でも走る。
44pxの大きさや枠のコントラストのように、ブラウザでしか測れない契約は、公開ゲート `npm run publish:check -- --day <N>` が受け持つ。そのDayだけを公開済みとみなしてビルドし、横断のブラウザテストを流す。ブラウザは上の `npx playwright install chromium` で入れたものを使う。

公開ゲートは `meta.json` を書き換えない。通常の終了・失敗・例外・SIGINT・SIGTERM・SIGHUP・出力先の切断では、検査用のサーバーを止めて、`dist/` を通常のビルドに戻す。
SIGKILL や電源断のようにプロセスがその場で止まると、後始末は走らず、`dist/` に検査用のビルドが残ることがある。そのときと、戻せなかったと表示されたときは、`npm run build` を実行する。
検査用のサーバーも、公開ゲートが自分で立てて、終わりに止める。ポートはOSが空きを選び、公開ゲートはそのサーバーの出力から読むので、ほかのサーバーは拾わない。
判定を変える環境変数 `PUBLISH_CHECK_DAY` は、GitHub Actions では例外で止まる。CIのビルドで下書きが公開されることはない。
契約の一覧と足し方は [公開の契約](../.kiro/steering/publish-contract.md) にある。

## ブラウザテストが失敗したら資料を開く

GitHub Actionsの該当実行で、Artifactsの `browser-failure-1`〜`browser-failure-6` を取得する。
失敗した分割のHTMLレポート、失敗時のスクリーンショット、トレースを7日間保存する。
ブラウザ起動前に失敗した場合など、資料が生成されないケースはジョブログを確認する。

```bash
npx playwright show-report path/to/playwright-report
npx playwright show-trace path/to/test-results/test-name/trace.zip
```

失敗原因を直したら、対象テストを確認してpushし、新しいコミットのCI結果を待つ。
古いコミットの成功や、未実施の検査をマージの根拠にしない。

## 目視・実操作で確認する項目

- 画像・動画・PDFの映り込みとメタデータ、第三者素材の権利・ライセンス。
- README・meta.json・投稿文の機能、数字、日付、URL、本人の体験と記録の一致。
- 変更した画面のスマホ表示・主要操作・音。UIやゲームの改修ではハーネスの視覚・体験評価。
- 本番デプロイ後のURL応答と主要操作。SNS公開時のアカウント・添付・最終プレビュー。

自動テストの成功は、これらの確認を済ませた証拠にはならない。
未確認・問題が残る場合はPR本文に記載し、公開前チェックの方針に従って対応する。

## 依存の継続監査
`npm run audit:deps`は新しいDayも自動発見し、開発依存を含めて監査する。共通CIの必須チェックに接続し、別workflowでも毎日照会する。
依存コードやinstall scriptは実行しない。勧告照会の通信失敗は成功扱いにせず、復旧後に再実行する。
修正版がどこにも無い勧告だけは、期限つきの例外（`scripts/lib/dependency-audit.mjs`の`AUDIT_EXCEPTIONS`）で除ける。期限を過ぎると失敗に戻り、ログには例外の残り日数が出る。足す条件と外す手順は [依存更新の手引き](../.kiro/steering/dependency-updates.md) の落とし穴に書いた。
背景と再現は [.kiro/specs/dependency-audit-ci](../.kiro/specs/dependency-audit-ci/requirements.md) を参照。

Day80のソース39件・固定lockからの公開物再生成・全40ブラウザも共通の必須集約に含める。sourceの検査が失敗するとデプロイへ進まない。

Day80の公開版4件は、1番目のブラウザ分割で `/100days/` でも実行する（割り当ての重さには、この実行の時間も足してある）。手元では `npx playwright test --config playwright.day080-mounted.config.mjs` で再現する。

## APIのBot対策
共通の単体テストに加え、API Bot protection runtimeジョブが固定したWranglerでPagesのMiddlewareを実行する。
連打・署名偽装・Day74の個別制限・静的配信を外部取得なしで確認し、失敗すると必須の集約も失敗する。
手元ではWranglerがあるPATHでnpm run test:api-abuseを実行する。

## ブラウザテストの分割の時間配分を更新する

Playwrightの `--shard` は、ファイル単位で、テストの**件数**が均等になるよう分ける（`fullyParallel: false` のとき・[公式](https://playwright.dev/docs/test-sharding)）。件数が揃っても、時間は揃わない。このリポジトリは、CIで測ったテストファイルごとの所要時間（`scripts/e2e-shard-durations.json`）をもとに、時間の長いファイルから順に、いちばん軽い台へ入れる。

- 新しいDayのテストファイルは、記録に無いので、記録の中央値の時間として入る。CIは落ちず、`plan` が警告を出す。新しいDayが増えたら、記録を更新する。
- CIは、台ごとの所要時間を、artifact `e2e-timing-<番号>`（30日）に毎回保存する。
- 更新の手順（mainのCIが成功した実行を使う）:

```bash
gh run download <run-id> -p 'e2e-timing-*' -D /tmp/e2e-timing
node scripts/e2e-shards.mjs update /tmp/e2e-timing --source "GitHub Actions run <run-id>" --mounted-seconds <Day80のmountedの秒数>
node scripts/e2e-shards.mjs report 6   # 見積もり。最長が、合計÷台数の1.2倍以内か
```

- 台数を変えるときは、`ci-deploy.yml` の、ジョブ名・`matrix.shard`・`E2E_SHARDS` の3か所をそろえる（単体テストが食い違いを検出する）。
