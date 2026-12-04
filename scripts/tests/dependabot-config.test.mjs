import assert from 'node:assert/strict';
import { existsSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { renderDependabotConfig } from '../lib/dependabot-config.mjs';
import { discoverProjects } from '../lib/dependency-audit.mjs';
import { fixture } from './helpers.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));
const target = '.github/dependabot.yml';

test('Dependabotの設定が実リポジトリの監査対象と一致する', () => {
  // ロックを持つ Day を足す・消すと、この試験が落ちる。`npm run deps:sync` で作り直す
  assert.equal(readFileSync(join(root, target), 'utf8'), renderDependabotConfig(discoverProjects(root)), `${target} が最新でない。npm run deps:sync を実行する`);
});

test('セキュリティ更新だけをまとめ、各ディレクトリを名前順に一度ずつ載せる', () => {
  const config = renderDependabotConfig(['day-b', '.', 'day-a/source', 'day-b']);
  assert.match(config, /^version: 2$/m);
  assert.equal(config.match(/^  - package-ecosystem:/gm)?.length, 1);
  assert.match(config, /^  - package-ecosystem: npm$/m);
  assert.match(config, /^    directories:\n      - "\/"\n      - "\/day-a\/source"\n      - "\/day-b"\n    schedule:\n      interval: weekly$/m);
  assert.match(config, /^    open-pull-requests-limit: 0$/m);
  assert.match(config, /^    rebase-strategy: disabled$/m);
  assert.match(config, /^    groups:\n      security:\n        applies-to: security-updates\n        patterns:\n          - "\*"$/m);
  assert.doesNotMatch(config, /^\s*(?:cooldown|ignore|allow):/m);
});

test('設定の欠落とlockの増減を検出し、同期したときだけ差が消える', t => {
  const f = fixture(t);
  const addProject = directory => {
    f.write(`${directory}/package.json`, '{}');
    f.write(`${directory}/package-lock.json`, '{"lockfileVersion":3,"packages":{"":{}}}');
  };
  const check = status => {
    const r = f.run('sync-dependabot.mjs', '--check');
    assert.equal(r.status, status, r.output);
    if (status === 1) assert.match(r.output, /npm run deps:sync を実行してください/);
  };
  const sync = () => {
    const r = f.run('sync-dependabot.mjs');
    assert.equal(r.status, 0, r.output);
    check(0);
  };
  addProject('.');
  check(1);
  assert.equal(existsSync(join(f.cwd, target)), false);
  sync();
  addProject('day-new/source');
  const original = readFileSync(join(f.cwd, target), 'utf8');
  check(1);
  assert.equal(readFileSync(join(f.cwd, target), 'utf8'), original);
  sync();
  rmSync(join(f.cwd, 'day-new/source/package-lock.json'));
  check(1);
  sync();
});

test('監査対象が1件もないときは、空の設定を作らず止める', t => {
  assert.throws(() => renderDependabotConfig([]), /監査対象/);
  const f = fixture(t);
  const r = f.run('sync-dependabot.mjs');
  assert.equal(r.status, 1, r.output);
  assert.match(r.output, /監査対象/);
  assert.equal(existsSync(join(f.cwd, target)), false);
});

test('DependabotのPRでも公開スキャン・履歴・単体試験・通常監査を実行する', () => {
  const workflow = readFileSync(join(root, '.github/workflows/ci-deploy.yml'), 'utf8');
  const steps = workflow.split(/^      - name: /m).slice(1);
  const step = name => {
    const block = steps.find(text => text.startsWith(name + '\n'));
    assert.ok(block, name);
    return block;
  };
  const condition = step('Run private pre-publish scan').match(/^        if: (.+)$/m)?.[1];
  assert.equal(condition, "github.event_name != 'pull_request' || (github.event.pull_request.head.repo.full_name == github.repository && github.actor != 'dependabot[bot]')");
  const audit = 'Audit all npm lockfiles including source and tools';
  // 条件を一切付けない。Dependabot だけでなく、pull_request を除く条件でも、黙って省かれるのを防ぐ
  const header = workflow.slice(workflow.indexOf('\n  checks:'), workflow.indexOf('\n    steps:'));
  assert.doesNotMatch(header, /^    if:/m, 'checksジョブに条件を付けない');
  for (const name of ['Run public pre-publish scan', 'Scan Git history for secrets', 'Run unit tests', audit]) {
    const conditions = step(name).match(/^        if:.*(?:\n {10,}.+)*/gm) ?? [];
    assert.deepEqual(conditions, [], `${name}: 条件を付けない`);
  }
  assert.match(step(audit), /^        run: npm run audit:deps$/m);
  const daily = readFileSync(join(root, '.github/workflows/dependency-audit.yml'), 'utf8');
  assert.match(daily, /^      - run: npm run audit:deps -- --strict$/m);
});
