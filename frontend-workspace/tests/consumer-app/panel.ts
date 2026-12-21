import type { KitPagePanel } from 'frontend-kit/components';
import { formatBytes } from 'frontend-kit/utils';

export const panel = { title: '附件' } satisfies InstanceType<typeof KitPagePanel>['$props'];
export const caption: string = formatBytes(1024);
