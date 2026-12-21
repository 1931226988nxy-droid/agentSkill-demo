import { defineConfig, mergeConfig } from 'vite';
import vue from '@vitejs/plugin-vue';
import { kitLiveViteConfig } from 'frontend-kit/vite';

export default mergeConfig(kitLiveViteConfig(), defineConfig({ plugins: [vue()] }));
