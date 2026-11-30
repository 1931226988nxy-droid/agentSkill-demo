import type { UserConfig } from 'vite';
/** 传入业务应用根目录；开发服务保留 Vite 识别的工作区，并允许读取共享源码。 */
export function jccLiveViteConfig(projectRoot?: string): UserConfig;
