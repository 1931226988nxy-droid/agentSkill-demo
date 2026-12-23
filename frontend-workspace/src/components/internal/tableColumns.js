import { toRaw } from 'vue';
import { Table } from 'ant-design-vue';

// Ant 按引用识别特殊列。仅还原这两个常量，普通列保留响应性。
export function restoreSpecialColumn(column) {
  const raw = toRaw(column);
  return raw === Table.SELECTION_COLUMN || raw === Table.EXPAND_COLUMN ? raw : column;
}

export function hasResponsiveColumn(columns) {
  return columns.some(
    (column) => column.responsive || (column.children && hasResponsiveColumn(column.children)),
  );
}

// 只比较前后都可见的列。切换断点和调换多选顺序都不代表用户重新筛选。
export function visibleFiltersChanged(previous, current) {
  for (const [key, values] of current) {
    const before = previous.get(key);
    if (!before) continue;
    if (before.size !== values.size) return true;
    for (const value of values.keys()) {
      if (!before.has(value)) return true;
    }
  }
  return false;
}

// 仅在本地分页时传入完整数据。列配置与总数在同一个 computed 中更新。
export function prepareLocalColumns(columns, screens, columnFilters, pagedRows) {
  const rowFilters = [];
  const visibleFilters = new Map();
  const filterCaches = [];

  // 比较筛选变化和统计匹配行共用同一组选项，避免等价的回填值触发翻页。
  function registerFilter(column, hasCustomDropdown) {
    const indexByValue = indexFilterValues(column, hasCustomDropdown);
    visibleFilters.set(column.key, indexByValue);
    if (!column.onFilter || !indexByValue.size) return;
    const firstMatchByRow = new Map();
    filterCaches.push(firstMatchByRow);
    rowFilters.push(prepareRowFilter(column, indexByValue, firstMatchByRow));
  }

  function visibleColumns(group, parentPosition = '') {
    const visible = [];
    for (const [index, column] of group.entries()) {
      if (column.responsive && !column.responsive.some((size) => screens[size])) continue;

      const hasCustomDropdown = Boolean(
        column.filterDropdown || column.customFilterDropdown || column.slots?.filterDropdown,
      );
      const hasFilter = column.onFilter || column.filters || hasCustomDropdown;
      if (!column.children && !hasFilter) {
        visible.push(restoreSpecialColumn(column));
        continue;
      }

      // 用原始位置生成后备键，隐藏相邻列不会改变筛选条件的归属。
      const position = parentPosition ? `${parentPosition}-${index}` : String(index);
      const prepared = { ...column };
      if (column.children) {
        prepared.children = visibleColumns(column.children, position);
        if (!prepared.children.length) continue;
      }

      if (hasFilter) {
        prepared.key = columnKey(column, position);
        prepared.filteredValue = resolveFilteredValue(column, prepared.key, columnFilters);
        if (pagedRows) registerFilter(prepared, hasCustomDropdown);
      }
      visible.push(prepared);
    }
    return visible;
  }

  const visible = visibleColumns(columns);
  let total = pagedRows?.length ?? 0;
  if (rowFilters.length) {
    total = 0;
    for (const row of pagedRows) {
      if (rowFilters.every((matches) => matches(row))) total++;
    }
  }
  return { columns: visible, total, visibleFilters, filterCaches };
}

function columnKey({ key, dataIndex }, position) {
  if (key != null) return key;
  if (Array.isArray(dataIndex)) return dataIndex.join('.');
  return dataIndex ?? position;
}

// 显式传入 null 或手动清空都表示取消筛选，不能回退到默认值。
function resolveFilteredValue(column, key, columnFilters) {
  if ('filteredValue' in column) return column.filteredValue ?? null;
  if (Object.hasOwn(columnFilters, key)) return columnFilters[key] ?? null;
  return column.defaultFilteredValue ?? null;
}

// Ant 的菜单键是字符串，调用 onFilter 前按选项还原数值等原始类型。
function indexFilterValues(column, hasCustomDropdown) {
  const indexByValue = new Map();
  if (!column.filteredValue?.length) return indexByValue;
  const valuesByKey = new Map();
  collectOptions(column.filters, valuesByKey);
  for (const selected of column.filteredValue) {
    const key = String(selected);
    const fallback = hasCustomDropdown ? selected : key;
    const value = valuesByKey.has(key) ? valuesByKey.get(key) : fallback;
    if (!indexByValue.has(value)) indexByValue.set(value, indexByValue.size);
  }
  return indexByValue;
}

function prepareRowFilter(column, indexByValue, firstMatchByRow) {
  const values = [...indexByValue.keys()];
  const onFilter = column.onFilter;

  // 统计分页总数时，每行只记首个命中的位置。全部未命中时记为数组长度。
  function matchesRow(row) {
    const index = values.findIndex((value) => onFilter(value, row));
    firstMatchByRow.set(row, index < 0 ? values.length : index);
    return index >= 0;
  }

  // Ant 随后逐项筛选。首个命中之前的选项都未命中，之后的选项还没有判断过。
  column.onFilter = (value, row) => {
    const index = indexByValue.get(value);
    const firstMatch = firstMatchByRow.get(row);
    if (index === undefined || firstMatch === undefined || index > firstMatch) {
      return onFilter(value, row);
    }
    return index === firstMatch;
  };
  return matchesRow;
}

function collectOptions(filters, options) {
  for (const option of filters || []) {
    const key = String(option.value);
    if (!options.has(key)) options.set(key, option.value);
    if (option.children) collectOptions(option.children, options);
  }
}
