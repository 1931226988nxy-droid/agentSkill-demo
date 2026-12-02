import { hasInjectionContext, inject } from 'vue';

const hosts = new Set();
export const modalScopeKey = Symbol('kit-modal-scope');

/** 为一个 KitProvider 创建独立的弹窗宿主引用。 */
export function createModalScope() {
  return { host: null };
}

// 注册 Provider 内的弹窗宿主，并返回卸载时使用的注销函数。
export function registerModalHost(host, scope) {
  scope.host = host;
  hosts.add(host);
  // 卸载时撤销宿主注册，同时清除所属作用域的引用。
  return () => {
    hosts.delete(host);
    scope.host = null;
  };
}

// 检查内容组件和宿主是否可用，再交由该宿主打开弹窗。
function openInHost(host, options) {
  if (!options?.component) throw new TypeError('openModal 需要 component 内容组件');
  if (!host) throw new Error('openModal 需要在已挂载的 KitProvider 下使用');
  return host.open(options);
}

/**
 * 在 setup 中捕获最近的 Provider，返回可在点击事件/异步方法中使用的调用入口。
 * @returns {import('../../types/components.js').ModalApi}
 */
export function useModal() {
  const scope = hasInjectionContext() ? inject(modalScopeKey, null) : null;
  if (!scope) throw new Error('useModal 需要在 KitProvider 内的 setup 中调用');
  return { openModal: (options) => openInHost(scope.host, options) };
}

/**
 * 在当前注入的 KitProvider 中打开内容组件。脱离注入上下文时，需有唯一的已注册宿主。
 * props、on、slots 属于内容组件；modalProps 属于 Ant Modal。
 * @template {import('vue').Component} C
 * @param {import('../../types/components.js').OpenModalOptions<C>} options
 * @returns {import('../../types/components.js').ModalHandle}
 */
export function openModal(options) {
  const scope = hasInjectionContext() ? inject(modalScopeKey, null) : null;
  if (scope) return openInHost(scope.host, options);
  if (hosts.size > 1)
    throw new Error('存在多个 KitProvider，请在 setup 中使用 useModal() 绑定弹窗上下文');
  return openInHost(hosts.values().next().value, options);
}
