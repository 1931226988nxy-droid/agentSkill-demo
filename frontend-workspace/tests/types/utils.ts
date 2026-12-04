import type { KitTableProps } from 'frontend-kit/components';
import { useTableQuery } from 'frontend-kit/hooks';
import { cloneQuery, normalizeTree } from 'frontend-kit/utils';

interface Filters {
  page: number;
  active?: boolean;
  tags: string[];
}
const filters: Filters = { page: 1, tags: ['a'] };
const copy: Filters = cloneQuery(filters);
copy.tags.push('b');
cloneQuery([{ date: new Date().toISOString() }])[0].date.toUpperCase();
// @ts-expect-error Date 应先转换成 JSON 字符串。
cloneQuery({ from: new Date() });
// @ts-expect-error 回调不能作为 JSON 查询字段。
cloneQuery({ transform: () => 1 });
interface Department {
  id: number;
  name: string;
}
const departments: Department[] = [{ id: 0, name: 'root' }];
const key: string | number = normalizeTree(departments, { value: 'id', label: 'name' })[0].key;
void key;

const load = useTableQuery({
  initialFilters: filters,
  fetcher: async ({ filters }) => ({ items: filters.tags, total: 1 }),
});
load.filters.active = true;
const table: KitTableProps<Department, Filters> = { initialQuery: filters };
void table;
useTableQuery({
  // @ts-expect-error Date 在查询快照中变为字符串，须在应用入口转换。
  initialFilters: { nested: { dates: [new Date()] } },
  fetcher: async () => ({ items: [], total: 0 }),
});
// @ts-expect-error 显式声明的筛选类型也须能按 JSON 复制。
type InvalidTableFilters = KitTableProps<Department, { from: Date }>;
const plainTable: KitTableProps = {
  // @ts-expect-error 无泛型的公共组件同样拒绝日期对象。
  initialQuery: { from: new Date() },
};
void plainTable;

const emptyQuery = useTableQuery({ fetcher: async () => ({ items: [], total: 0 }) });
emptyQuery.filters.from = '2024-01-01';
// @ts-expect-error 默认筛选草稿也应预先转换日期。
emptyQuery.filters.from = new Date();

useTableQuery({
  // @ts-expect-error 筛选字段须放在对象中。
  initialFilters: 'abc',
  fetcher: async () => ({ items: [], total: 0 }),
});
