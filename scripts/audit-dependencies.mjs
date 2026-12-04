// 管理対象の全npmプロジェクトを、install scriptを実行せずlockだけで監査する。
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { AUDIT_TIMEOUT_MS, auditResult, discoverProjects, exceptionNotes, fixableAdvisories } from './lib/dependency-audit.mjs';

const args = process.argv.slice(2);
if (args.length && !(args.length === 1 && args[0] === '--strict')) {
  console.error('使い方: npm run audit:deps -- [--strict]');
  process.exit(2);
}
const strict = args.includes('--strict');

// npm audit の fixAvailable は、最新側の版や親の引き下げを勧めることがある（3日ルールに合わない版になりうる）。
// そのため修正版は表示せず、影響する版の範囲だけを出す。直す版は手引きの規則（最小の修正版）で選ぶ。
function describeAdvisory({ url, severity, name, range }) {
  const id = url.replace('https://github.com/advisories/', '');
  const details = [severity, name];
  if (range) details.push(`影響 ${range}`);
  return `${id}(${details.join('・')})`;
}

let failures = 0;
try {
  const root = process.cwd();
  const projects = discoverProjects(root);
  if (!projects.length) throw Error('監査対象のlockが見つからない');
  for (const directory of projects) {
    try {
      const validation = spawnSync('npm', ['ci', '--dry-run', '--ignore-scripts', '--offline', '--no-audit', '--no-fund', '--include=dev', '--include=optional', '--include=peer'], {
        cwd: join(root, directory), encoding: 'utf8', timeout: 60000, maxBuffer: 16 * 1024 * 1024,
      });
      if (validation.error || validation.signal || validation.status !== 0) throw Error('lockの依存グラフを検証できない（npm ciのdry-runが失敗）');
      const result = spawnSync('npm', ['audit', '--package-lock-only', '--ignore-scripts', '--include=dev', '--include=optional', '--include=peer', '--json', '--fetch-retries=0', '--fetch-timeout=45000'], {
        cwd: join(root, directory), encoding: 'utf8', timeout: AUDIT_TIMEOUT_MS, maxBuffer: 16 * 1024 * 1024,
      });
      const counts = auditResult(result);
      const excepted = counts.excepted ? ` 例外${counts.excepted}件` : '';
      const project = JSON.stringify(directory);
      const advisories = strict ? fixableAdvisories(JSON.parse(result.stdout).vulnerabilities) : undefined;
      const passed = counts.passed && !advisories?.fixable.length;
      console.log(`${passed ? 'OK' : 'FAIL'} ${project}: high=${counts.high} critical=${counts.critical} moderate=${counts.moderate} low=${counts.low}${excepted}`);
      if (advisories?.fixable.length) console.log(`FAIL ${project}: 直せる勧告が残っている: ${advisories.fixable.map(describeAdvisory).join('、')}`);
      if (advisories?.unfixable.length) console.log(`NOTE ${project}: 直せる版がない勧告: ${advisories.unfixable.map(describeAdvisory).join('、')}`);
      if (!passed) failures++;
    } catch (error) {
      console.error(`FAIL ${JSON.stringify(directory)}: ${error.message}`);
      failures++;
    }
  }
  for (const note of exceptionNotes()) console.log(note);
  console.log(`依存監査${strict ? '（厳密）' : ''}: ${projects.length}プロジェクト、失敗${failures}件`);
} catch (error) {
  console.error(`依存監査を完了できない: ${error.message}`);
  failures++;
}
process.exitCode = failures ? 1 : 0;
