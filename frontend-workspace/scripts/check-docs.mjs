import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../..', import.meta.url));
const ignored = new Set([
  '.git',
  '.vite',
  'node_modules',
  '_backups',
  'dist',
  'coverage',
  'test-results',
  'playwright-report',
]);
function documents(directory) {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    if (ignored.has(entry.name)) return [];
    const path = join(directory, entry.name);
    return entry.isDirectory() ? documents(path) : entry.name.endsWith('.md') ? [path] : [];
  });
}
const errors = [];
const scripts = JSON.parse(
  readFileSync(join(root, 'frontend-workspace', 'package.json'), 'utf8'),
).scripts;
for (const path of documents(root)) {
  const document = relative(root, path).replaceAll('\\', '/');
  const original = readFileSync(path, 'utf8');
  for (const [index, line] of original.split(/\r?\n/).entries()) {
    // 网络地址中的 /users/ 或 /home/ 可以是站点路由；本机 file URL 也要检查。
    const localText = line
      .replace(/\b(?!file:)[a-z][\w+.-]*:\/\/[^\s<>"'`)]*/gi, ' ')
      .replace(/\bfile:\/\/(?:localhost)?(?=\/)/gi, '');
    const windowsHome = /[a-z]:[\\/]+users[\\/]+[\p{L}\p{N}_.-]/iu;
    const unixHome = /(?<![\w./\\}$%~-])\/(?:Users|home)\/[\p{L}\p{N}_.-]/u;
    if (windowsHome.test(localText) || unixHome.test(localText)) {
      errors.push(`${document}:${index + 1}: 请将个人主目录改为仓库相对路径或用户目录变量`);
    }
  }
  for (const [, command] of original.matchAll(/npm run ([\w:-]+)/g)) {
    if (!scripts[command]) errors.push(`${document}: 未定义 npm run ${command}`);
  }
  const markdown = original.replace(/```[\s\S]*?```/g, '');
  for (const match of markdown.matchAll(/\[[^\]]*\]\(([^)]+)\)/g)) {
    const target = match[1].trim().replace(/^<|>$/g, '');
    if (/^(?:[a-z][a-z\d+.-]*:|#)/i.test(target)) continue;
    const linkPath = decodeURIComponent(target.split('#')[0]);
    if (!existsSync(resolve(dirname(path), linkPath))) errors.push(`${document}: ${target}`);
  }
}
if (errors.length) throw new Error(`文档检查失败：\n${errors.join('\n')}`);
console.log('文档中的个人路径、本地 Markdown 链接与 npm 命令检查通过。');
