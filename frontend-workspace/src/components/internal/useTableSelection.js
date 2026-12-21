import { computed, shallowRef, watch } from 'vue';

// 临时隐藏勾选列时保留本地选择和通知入口，只有显式传入 selectedRowKeys 才交给宿主管理。
export function useTableSelection(props) {
  const controlled = computed(() => props.rowSelection?.selectedRowKeys !== undefined);
  const localKeys = shallowRef();
  let onLocalChange;
  watch(
    () => ({
      requestKey: props.requestKey,
      controlled: controlled.value,
      visible: Boolean(props.rowSelection),
      onChange: props.rowSelection?.onChange,
    }),
    (next, previous) => {
      if (next.controlled) {
        localKeys.value = undefined;
        onLocalChange = undefined;
        return;
      }
      if (next.requestKey !== previous?.requestKey && localKeys.value?.length) {
        localKeys.value = [];
        onLocalChange?.([], []);
      }
      if (next.visible) {
        localKeys.value ??= props.rowSelection.defaultSelectedRowKeys ?? [];
        onLocalChange = next.onChange;
      }
    },
    { immediate: true },
  );
  return computed(() => {
    const options = props.rowSelection;
    if (!options || controlled.value) return options;
    return {
      ...options,
      selectedRowKeys: localKeys.value,
      onChange(keys, records) {
        localKeys.value = keys;
        options.onChange?.(keys, records);
      },
    };
  });
}
