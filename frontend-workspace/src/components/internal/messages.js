import { computed, inject, provide, shallowRef } from 'vue';

const messagesKey = Symbol('kit-messages');

const defaults = {
  search: '查询',
  reset: '重置',
  retry: '重试',
  treeNoMatch: '没有匹配的分类',
  loadFailed: '加载失败',
  refreshFailed: '刷新失败，当前显示上次查询结果。',
  retryLater: '请稍后重试',
  save: '保存',
  cancel: '取消',
  saveFailed: '保存失败，请重试',
  discardPrompt: '有尚未保存的修改，是否放弃？',
  discard: '放弃修改',
  continueEditing: '继续编辑',
  draftChanged: '校验期间表单内容已更新，请确认后再次保存。',
  uploadPending: '附件正在校验或上传，请完成后再保存。',
  uploadFailed: '存在上传失败的附件，请移除或重新上传。',
};

const defaultMessages = shallowRef(defaults);

export function provideKitMessages(props) {
  const messages = computed(() => {
    const result = { ...defaults };
    for (const key of Object.keys(defaults)) {
      // 空文案会让按钮失去名称，附件错误也必须始终有提示。
      const text = props.messages?.[key];
      if (text?.trim()) result[key] = text;
    }
    return result;
  });
  provide(messagesKey, messages);
}

export function useKitMessages() {
  return inject(messagesKey, defaultMessages);
}
