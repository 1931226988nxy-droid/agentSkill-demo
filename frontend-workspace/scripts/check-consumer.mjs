import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import {
  cpSync,
  mkdtempSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const workspace = fileURLToPath(new URL('..', import.meta.url));
const fixture = join(workspace, 'tests', 'consumer-app');
const directory = mkdtempSync(join(tmpdir(), 'frontend-kit-consumer-'));
const application = join(directory, 'app');

function run(script, args, cwd = application) {
  const result = spawnSync(process.execPath, [script, ...args], {
    cwd,
    stdio: 'inherit',
  });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(`${script} ${args.join(' ')} 执行失败`);
}

function verifyApplication() {
  run('node_modules/typescript/bin/tsc', ['--project', 'tsconfig.json']);
  run('node_modules/vite/bin/vite.js', ['build']);
  const assets = join(application, 'dist', 'assets');
  const css = readdirSync(assets)
    .filter((name) => name.endsWith('.css'))
    .map((name) => readFileSync(join(assets, name), 'utf8'))
    .join('\n');
  assert.match(css, /--kit-color-primary\s*:/, '组件入口须引入公共主题变量');
  assert.match(css, /\.kit-panel-header\s*[{,]/, '组件入口须引入面板样式');
}

try {
  // 与正式交付相同，消费端从相邻 checkout 的 file: 依赖安装当前源码。
  const shared = join(directory, 'shared');
  mkdirSync(shared);
  symlinkSync(
    realpathSync(workspace),
    join(shared, 'frontend-workspace'),
    process.platform === 'win32' ? 'junction' : 'dir',
  );
  cpSync(fixture, application, { recursive: true });
  const lock = JSON.parse(readFileSync(join(workspace, 'package-lock.json'), 'utf8'));
  const manifest = JSON.parse(readFileSync(join(application, 'package.json'), 'utf8'));
  for (const [group, names] of Object.entries({
    dependencies: ['vue', 'ant-design-vue', '@ant-design/icons-vue'],
    devDependencies: ['vite', '@vitejs/plugin-vue', 'typescript'],
  })) {
    manifest[group] ??= {};
    for (const name of names) manifest[group][name] = lock.packages[`node_modules/${name}`].version;
  }
  writeFileSync(join(application, 'package.json'), JSON.stringify(manifest));
  // 从公共库锁中的精确版本和完整性校验起步，再由 npm 生成消费端自己的 file: 链接锁。
  writeFileSync(join(application, 'package-lock.json'), JSON.stringify(lock));
  const flags = ['--install-links=false', '--prefer-offline', '--no-audit', '--no-fund'];
  run(process.env.npm_execpath, ['install', '--package-lock-only', ...flags]);
  run(process.env.npm_execpath, ['ci', ...flags]);
  const installed = join(application, 'node_modules', 'frontend-kit');
  assert.equal(realpathSync(installed), realpathSync(workspace));
  verifyApplication();

  // 再用实际打包产物替换链接，确保缺少的文件不会被源码目录掩盖。
  run(
    process.env.npm_execpath,
    ['pack', '--ignore-scripts', '--silent', '--pack-destination', directory],
    workspace,
  );
  const tarball = join(directory, `frontend-kit-${lock.version}.tgz`);
  run(process.env.npm_execpath, ['install', '--no-save', '--ignore-scripts', tarball, ...flags]);
  assert.notEqual(realpathSync(installed), realpathSync(workspace));
  verifyApplication();
} finally {
  rmSync(directory, { recursive: true, force: true });
}
