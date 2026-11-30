import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { searchForWorkspaceRoot } from 'vite';

const packageRoot = dirname(fileURLToPath(import.meta.url));

// 让独立 Vite 项目读取链接目录中的组件、样式和素材源码。
export function kitLiveViteConfig(projectRoot = process.cwd()) {
  const workspaceRoot = searchForWorkspaceRoot(resolve(projectRoot));
  return {
    resolve: { dedupe: ['vue', 'ant-design-vue', '@ant-design/icons-vue'] },
    server: { fs: { allow: [...new Set([workspaceRoot, packageRoot])] } },
    optimizeDeps: { exclude: ['frontend-kit'] },
  };
}
