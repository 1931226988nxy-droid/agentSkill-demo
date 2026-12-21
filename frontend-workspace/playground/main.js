import { createApp, defineAsyncComponent } from 'vue';
import 'ant-design-vue/dist/reset.css';
import '@fontsource/noto-sans-sc/400.css';
import '@fontsource/noto-sans-sc/600.css';
import 'frontend-kit/style.css';
import './preview.css';
import App from './App.vue';

const view = new URLSearchParams(location.search).get('view');
const root =
  view === 'contracts' ? defineAsyncComponent(() => import('./RequestExample.vue')) : App;
createApp(root).mount('#app');
