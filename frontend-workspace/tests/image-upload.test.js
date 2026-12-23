import { afterEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import { h } from 'vue';
import { Upload } from 'ant-design-vue';
import KitImageUpload from '../src/components/KitImageUpload.vue';

let wrapper;
afterEach(() => {
  wrapper?.unmount();
  wrapper = undefined;
  vi.restoreAllMocks();
});

function render(props = {}, slots = {}) {
  wrapper = mount(KitImageUpload, {
    props: {
      fileList: [],
      upload: vi.fn().mockResolvedValue({}),
      'onUpdate:fileList': (fileList) => wrapper.setProps({ fileList }),
      ...props,
    },
    slots,
  });
  return wrapper;
}

describe('图片上传', () => {
  it('已有远程图时忽略本地文件变更，移除远程地址后使用最新本地文件', async () => {
    const create = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:local');
    const revoke = vi.spyOn(URL, 'revokeObjectURL');
    create.mockClear();
    revoke.mockClear();
    const first = new File(['a'], 'a.png');
    const latest = new File(['b'], 'b.png');
    const file = { uid: 'a', name: '照片.png', url: '/remote.png' };
    render({ fileList: [{ ...file, originFileObj: first }] });
    await wrapper.setProps({ fileList: [{ ...file, originFileObj: latest }] });
    expect(wrapper.get('img').attributes('src')).toBe('/remote.png');
    expect(create).not.toHaveBeenCalled();
    await wrapper.setProps({ fileList: [{ ...file, url: '', originFileObj: latest }] });
    expect(create).toHaveBeenCalledExactlyOnceWith(latest);
    expect(wrapper.get('img').attributes('src')).toBe('blob:local');
    await wrapper.setProps({ fileList: [file] });
    expect(revoke).toHaveBeenCalledExactlyOnceWith('blob:local');
  });

  it('回显优先读取缩略图，缺失或损坏时显示占位，同一项更换图片后恢复', async () => {
    const first = { uid: 'a', name: '照片.png', thumbUrl: '/thumb.jpg', url: '/full.jpg' };
    const second = { uid: 'b', name: '详情.png', url: '/detail.jpg' };
    render({ fileList: [first, second, { uid: 'c', name: '无图.png' }] });
    expect(wrapper.findAll('img').map((img) => img.attributes('src'))).toEqual([
      '/thumb.jpg',
      '/detail.jpg',
    ]);
    expect(wrapper.findAll('[aria-label="暂无缩略图"]')).toHaveLength(1);
    await wrapper.get('img').trigger('error');
    expect(wrapper.findAll('[aria-label="暂无缩略图"]')).toHaveLength(2);
    await wrapper.setProps({ fileList: [{ ...first, thumbUrl: '/new.jpg' }] });
    expect(wrapper.get('img').attributes('src')).toBe('/new.jpg');
    expect(wrapper.find('[aria-label="暂无缩略图"]').exists()).toBe(false);
  });

  it('本地缩略图跨重命名复用，替换为服务端地址、移除和卸载时精确回收', async () => {
    const create = vi
      .spyOn(URL, 'createObjectURL')
      .mockImplementation((blob) => 'blob:' + blob.name);
    const revoke = vi.spyOn(URL, 'revokeObjectURL');
    create.mockClear();
    revoke.mockClear();
    const files = ['a', 'b', 'c'].map((uid) => ({
      uid,
      name: uid + '.png',
      originFileObj: new File(['pixels'], uid + '.png', { type: 'image/png' }),
    }));
    render({ fileList: files });
    expect(create).toHaveBeenCalledTimes(3);
    expect(wrapper.get('img').attributes('src')).toBe('blob:a.png');
    await wrapper.setProps({ fileList: [{ ...files[0], name: '改名.png' }, ...files.slice(1)] });
    expect(create).toHaveBeenCalledTimes(3);
    expect(revoke).not.toHaveBeenCalled();
    await wrapper.setProps({ fileList: [{ ...files[0], url: '/a.jpg' }, ...files.slice(1)] });
    expect(revoke.mock.calls).toEqual([['blob:a.png']]);
    await wrapper.get('button[aria-label="删除 b.png"]').trigger('click');
    await flushPromises();
    expect(wrapper.findAll('img').map((img) => img.attributes('src'))).toEqual([
      '/a.jpg',
      'blob:c.png',
    ]);
    expect(revoke.mock.calls).toEqual([['blob:a.png'], ['blob:b.png']]);
    wrapper.unmount();
    wrapper = undefined;
    expect(revoke.mock.calls).toEqual([['blob:a.png'], ['blob:b.png'], ['blob:c.png']]);
  });

  it('图标可替换并带自定义可访问名称，改名只编辑主文件名，取消和预览保留原数据', async () => {
    const file = { uid: 'photo', name: '照片.原图.PNG', url: '/photo.png', data: { id: 4 } };
    const labels = { upload: '添加', edit: '改名', save: '完成', cancel: '放弃', remove: '移除' };
    const slots = Object.fromEntries(
      Object.keys(labels).map((action) => [
        action + '-icon',
        (scope) => h('i', { 'data-icon': action, 'data-name': scope?.file?.name }),
      ]),
    );
    render({ fileList: [file], actionLabels: labels, accept: 'image/jpeg,.png' }, slots);
    expect(wrapper.text()).toContain('支持 JPG、PNG');
    expect(wrapper.get('button[aria-label="添加"] [data-icon="upload"]').exists()).toBe(true);
    await wrapper.get('button[aria-label="照片.原图.PNG"]').trigger('click');
    expect(wrapper.emitted('preview')).toEqual([[file]]);
    expect(wrapper.get('[data-icon="edit"]').attributes('data-name')).toBe(file.name);
    expect(
      wrapper.get('button[aria-label="移除 照片.原图.PNG"] [data-icon="remove"]').exists(),
    ).toBe(true);
    await wrapper.get('button[aria-label="改名 照片.原图.PNG"]').trigger('click');
    expect(wrapper.get('input[aria-label="文件名称"]').element.value).toBe('照片.原图');
    expect(wrapper.get('.ant-input-group-addon').text()).toBe('.PNG');
    expect(wrapper.get('[data-icon="save"]').attributes('data-name')).toBe(file.name);
    expect(wrapper.get('[data-icon="cancel"]').attributes('data-name')).toBe(file.name);
    await wrapper.get('input[aria-label="文件名称"]').setValue('临时名');
    await wrapper.get('button[aria-label="放弃 照片.原图.PNG"]').trigger('click');
    expect(wrapper.props('fileList')).toEqual([file]);
    await wrapper.get('button[aria-label="改名 照片.原图.PNG"]').trigger('click');
    await wrapper.get('input[aria-label="文件名称"]').setValue('新照片');
    await wrapper.get('button[aria-label="完成 照片.原图.PNG"]').trigger('click');
    await flushPromises();
    expect(wrapper.props('fileList')).toEqual([{ ...file, name: '新照片.PNG' }]);
    await wrapper.get('button[aria-label="移除 新照片.PNG"]').trigger('click');
    await flushPromises();
    expect(wrapper.props('fileList')).toEqual([]);
  });

  it('输入法确认中文候选词时保留编辑状态，回车保存时阻止宿主表单提交', async () => {
    render({ fileList: [{ uid: 'cn', name: '图片.jpg' }] });
    await wrapper.get('button[aria-label="编辑 图片.jpg"]').trigger('click');
    const input = wrapper.get('input[aria-label="文件名称"]');
    await input.setValue('新名称');
    await input.trigger('keydown', { key: 'Enter', isComposing: true });
    expect(wrapper.find('input[aria-label="文件名称"]').exists()).toBe(true);
    const enter = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true });
    input.element.dispatchEvent(enter);
    expect(enter.defaultPrevented).toBe(true);
    await flushPromises();
    expect(wrapper.get('button[aria-label="新名称.jpg"]').exists()).toBe(true);
  });

  it('默认只接受图片，空图片在调用适配器前显示校验错误', async () => {
    const upload = vi.fn();
    render({ upload });
    expect(wrapper.get('input[type="file"]').attributes('accept')).toBe('image/*');
    const picker = wrapper.getComponent(Upload);
    const empty = new File([], '空图.png', { type: 'image/png' });
    await picker.props('beforeUpload')(empty, [empty]);
    await flushPromises();
    expect(wrapper.get('.ant-alert-error').text()).toContain('0 B');
    expect(upload).not.toHaveBeenCalled();
    expect(wrapper.findAll('li')).toHaveLength(0);
  });
});
