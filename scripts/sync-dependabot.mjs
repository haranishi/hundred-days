import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { renderDependabotConfig } from './lib/dependabot-config.mjs';
import { discoverProjects } from './lib/dependency-audit.mjs';

const args = process.argv.slice(2);
if (args.length && !(args.length === 1 && args[0] === '--check')) {
  console.error('使い方: npm run deps:sync -- [--check]');
  process.exit(2);
}

const target = '.github/dependabot.yml';
try {
  const config = renderDependabotConfig(discoverProjects(process.cwd()));
  if (args.includes('--check')) {
    if (!existsSync(target) || readFileSync(target, 'utf8') !== config) {
      console.error(`${target} が最新ではありません。npm run deps:sync を実行してください`);
      process.exitCode = 1;
    }
  } else {
    mkdirSync('.github', { recursive: true });
    writeFileSync(target, config);
  }
} catch (error) {
  console.error(`Dependabotの設定を同期できません: ${error.message}`);
  process.exitCode = 1;
}
