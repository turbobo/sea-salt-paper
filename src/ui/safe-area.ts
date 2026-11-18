export type SafeAreaInsets = {
  top: number;
  right: number;
  bottom: number;
  left: number;
};

export function hasSafeArea(insets: SafeAreaInsets): boolean {
  return insets.top > 0 || insets.right > 0 || insets.bottom > 0 || insets.left > 0;
}

export function readSafeAreaInsets(doc: Document = document): SafeAreaInsets {
  const probe = doc.createElement('div');
  probe.setAttribute('aria-hidden', 'true');
  probe.style.cssText =
    'position:fixed;left:-9999px;top:-9999px;width:0;height:0;visibility:hidden;pointer-events:none;' +
    'padding-top:env(safe-area-inset-top);padding-right:env(safe-area-inset-right);' +
    'padding-bottom:env(safe-area-inset-bottom);padding-left:env(safe-area-inset-left);';
  doc.body.appendChild(probe);
  const style = doc.defaultView?.getComputedStyle(probe);
  const read = (value: string | undefined): number => Number.parseFloat(value ?? '0') || 0;
  const insets = {
    top: read(style?.paddingTop),
    right: read(style?.paddingRight),
    bottom: read(style?.paddingBottom),
    left: read(style?.paddingLeft),
  };
  probe.remove();
  return insets;
}

// 有安全区时收起移动端内联日志并压缩对子槽，抵消 81–93px 的系统区域
export function applySafeAreaMode(doc: Document = document): SafeAreaInsets {
  const insets = readSafeAreaInsets(doc);
  doc.documentElement.dataset.safeArea = hasSafeArea(insets) ? '1' : '0';
  return insets;
}
