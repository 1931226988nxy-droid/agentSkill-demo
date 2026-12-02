<template>
  <div class="kit-pagination">
    <Pagination
      v-bind="{ ...paginationDefaults, ...$attrs }"
      :current="page"
      :page-size="pageSize"
      :total="total"
      @change="change"
    >
      <template v-for="(_, name) in $slots" #[name]="scope">
        <slot :name="name" v-bind="scope || {}" />
      </template>
    </Pagination>
  </div>
</template>

<script>
export const paginationDefaults = {
  size: 'small',
  showSizeChanger: true,
  pageSizeOptions: ['10', '20', '50', '100'],
  // 生成分页器默认的总条数文案。
  showTotal: (total) => `共 ${total} 条`,
};
</script>

<script setup>
import { Pagination } from 'ant-design-vue';

// 受控分页器由调用方保存页码、页容量和总数，原生分页选项与插槽透传给 Ant。
defineOptions({ inheritAttrs: false });
const props = defineProps({
  page: { type: Number, default: 1 },
  pageSize: { type: Number, default: 20 },
  total: { type: Number, default: 0 },
});
const emit = defineEmits(['update:page', 'update:pageSize', 'change']);

// 切换页容量时统一回到第一页，每次操作只发一次包含完整分页参数的 change。
function change(current, size) {
  const page = props.pageSize === size ? current : 1;
  emit('update:page', page);
  if (size !== props.pageSize) emit('update:pageSize', size);
  emit('change', { page, pageSize: size });
}
</script>
