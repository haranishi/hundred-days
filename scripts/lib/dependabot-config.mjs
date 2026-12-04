export function renderDependabotConfig(directories) {
  // 空のまま作ると directories が空の無効な設定になり、Dependabot がファイルごと読めなくなる
  if (!directories.length) throw Error('監査対象のlockが見つからない');
  const paths = [...new Set(directories)].sort().map(directory =>
    '      - ' + JSON.stringify(directory === '.' ? '/' : '/' + directory));

  return `# このファイルは \`npm run deps:sync\` が生成する。手で直さない（scripts/sync-dependabot.mjs）。
# 目的：Dependabot のセキュリティ更新だけを受ける。バージョン更新は出さない。
# - open-pull-requests-limit: 0 … バージョン更新を止める。セキュリティ更新は別枠（固定10本）で、この値に縛られない。
# - 更新先は「勧告を直す最小の版」。cooldown（公開から3日）はセキュリティ更新には効かない。
# - rebase-strategy: disabled … CIが長いので、mainが進むたびの自動の再基点を止める。必要なら PR に \`@dependabot rebase\` と書く。
# - 公開物に入る依存（Day076 の dompurify など）は PR だけでは直らない。手引き .kiro/steering/dependency-updates.md を見る。
version: 2
updates:
  - package-ecosystem: npm
    directories:
${paths.join('\n')}
    schedule:
      interval: weekly
    open-pull-requests-limit: 0
    rebase-strategy: disabled
    commit-message:
      prefix: "fix(deps)"
    groups:
      security:
        applies-to: security-updates
        patterns:
          - "*"
`;
}
