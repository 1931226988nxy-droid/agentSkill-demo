import { computed } from 'vue';

// 比较草稿时允许跳过纯展示字段，不修改要提交的数据。对象键顺序无关，数组顺序仍有意义。
export function useFieldSnapshot(fields, ignoreKey) {
  function sortKeys(_key, field) {
    if (!field || typeof field !== 'object' || Array.isArray(field)) return field;
    const entries = [];
    for (const key of Object.keys(field).sort()) {
      if (ignoreKey?.(field, key)) continue;
      entries.push([key, field[key]]);
    }
    return Object.fromEntries(entries);
  }

  return computed(() => JSON.stringify(fields.value, sortKeys));
}
