// tokens.css -> Ant Design Vue 4.x。调用需在浏览器加载 CSS 后进行。
export function createAntTheme() {
  const css = getComputedStyle(document.documentElement);
  // 从根元素读取指定 CSS 变量，去掉值两端的空白。
  const read = (name) => css.getPropertyValue(name).trim();
  // 提取字号、圆角等尺寸变量的数值供 Ant Design Vue 使用。
  const number = (name) => Number.parseFloat(read(name));
  return {
    token: {
      colorPrimary: read('--kit-color-primary'),
      colorInfo: read('--kit-color-primary'),
      colorSuccess: read('--kit-color-success'),
      colorWarning: read('--kit-color-warning'),
      colorError: read('--kit-color-danger'),
      colorText: read('--kit-color-text'),
      colorTextSecondary: read('--kit-color-text-muted'),
      colorBgLayout: read('--kit-color-page'),
      colorBgContainer: read('--kit-color-surface'),
      colorBgElevated: read('--kit-color-surface'),
      colorBorder: read('--kit-color-border'),
      colorBorderSecondary: read('--kit-color-border-soft'),
      colorFillAlter: read('--kit-color-toolbar'),
      colorLink: read('--kit-color-primary'),
      fontFamily: read('--kit-font-family'),
      fontSize: number('--kit-font-body'),
      fontSizeSM: number('--kit-font-small'),
      borderRadius: number('--kit-radius-control'),
      controlHeight: number('--kit-control-height'),
      controlHeightSM: number('--kit-control-height-small'),
    },
    components: {
      Table: {
        colorFillAlter: read('--kit-color-table-header'),
        colorTextHeading: read('--kit-color-text'),
        borderRadiusLG: number('--kit-radius-control'),
      },
      Menu: {
        controlItemBgActive: read('--kit-color-selection'),
        colorPrimary: read('--kit-color-primary'),
      },
      Tree: { controlItemBgActive: read('--kit-color-selection') },
    },
  };
}
