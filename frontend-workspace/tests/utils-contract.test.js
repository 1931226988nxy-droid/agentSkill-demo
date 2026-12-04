import { describe, expect, it } from 'vitest';
import { cloneQuery, normalizeTree } from 'frontend-kit/utils';

describe('普通 JSON 查询与树节点键', () => {
  it('深拷贝合法的查询参数', () => {
    const input = { filters: [null, { active: false, page: 0 }] };
    const copy = cloneQuery(input);
    expect(copy).toEqual(input);
    copy.filters[1].page = 1;
    expect(input.filters[1].page).toBe(0);
  });

  it('查询中的非有限数值会报告错误', () => {
    expect(() => cloneQuery({ page: NaN })).toThrow(/数值必须有限/);
  });

  it('保留自定义字段的数值零与文本键', () => {
    const nodes = normalizeTree([{ id: 0, nodes: [{ id: 'child' }] }], {
      value: 'id',
      children: 'nodes',
    });
    expect(nodes[0].key).toBe(0);
    expect(nodes[0].children[0].key).toBe('child');
  });

  it.each([{}, { id: null }, { id: {} }, { id: NaN }, { id: Infinity }])(
    '映射字段缺失或无效时指出字段名，包括子节点',
    (child) => {
      expect(() => normalizeTree([{ id: 1, children: [child] }], { value: 'id' })).toThrow(
        /id.*字符串或有限数值/,
      );
    },
  );
});
