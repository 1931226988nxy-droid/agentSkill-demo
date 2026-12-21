function readPixels(value, fallback) {
  if (/^(?:\d+(?:\.\d+)?|\.\d+)(?:px)?$/i.test(value)) return Number.parseFloat(value);
  if (!value) return fallback;
  // CSS 的 rem、em 和 calc() 由浏览器按根元素字号换算成 Ant 使用的像素。
  const probe = document.createElement('span');
  probe.style.cssText = 'position:fixed;visibility:hidden;pointer-events:none';
  probe.style.fontSize = value;
  if (!probe.style.fontSize) return fallback;
  document.documentElement.appendChild(probe);
  try {
    const size = getComputedStyle(probe).fontSize;
    return size.endsWith('px') ? Number.parseFloat(size) : fallback;
  } finally {
    probe.remove();
  }
}

// tokens.css -> Ant Design Vue 4.x。调用需在浏览器加载 CSS 后进行。
export function createAntTheme() {
  const css = getComputedStyle(document.documentElement);
  // 从根元素读取指定 CSS 变量，去掉值两端的空白。
  const read = (name) => css.getPropertyValue(name).trim();
  const radius = readPixels(read('--kit-radius-control'), 4);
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
      fontSize: readPixels(read('--kit-font-body'), 14),
      fontSizeSM: readPixels(read('--kit-font-small'), 12),
      borderRadius: radius,
      controlHeight: readPixels(read('--kit-control-height'), 36),
      controlHeightSM: readPixels(read('--kit-control-height-small'), 28),
    },
    components: {
      Table: {
        colorFillAlter: read('--kit-color-table-header'),
        colorTextHeading: read('--kit-color-text'),
        borderRadiusLG: radius,
      },
      Menu: {
        controlItemBgActive: read('--kit-color-selection'),
        colorPrimary: read('--kit-color-primary'),
      },
      Tree: { controlItemBgActive: read('--kit-color-selection') },
    },
  };
}
