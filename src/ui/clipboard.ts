export type CopyResult = 'copied' | 'manual';

function legacyCopy(text: string): boolean {
  if (typeof document === 'undefined') {
    return false;
  }
  const previous = document.activeElement;
  const area = document.createElement('textarea');
  area.value = text;
  area.setAttribute('readonly', '');
  area.setAttribute('aria-hidden', 'true');
  area.style.position = 'fixed';
  area.style.top = '0';
  area.style.left = '0';
  area.style.width = '1px';
  area.style.height = '1px';
  area.style.opacity = '0';
  area.style.fontSize = '16px';
  document.body.appendChild(area);
  area.focus();
  area.select();
  area.setSelectionRange(0, area.value.length);
  let copied = false;
  try {
    copied = typeof document.execCommand === 'function' && document.execCommand('copy');
  } catch (error) {
    copied = false;
  }
  area.remove();
  if (previous instanceof HTMLElement) {
    previous.focus();
  }
  if (copied) {
    return true;
  }

  const editable = document.createElement('div');
  editable.contentEditable = 'true';
  editable.textContent = text;
  editable.style.position = 'fixed';
  editable.style.top = '0';
  editable.style.left = '0';
  editable.style.width = '1px';
  editable.style.height = '1px';
  editable.style.opacity = '0';
  document.body.appendChild(editable);
  const range = document.createRange();
  range.selectNodeContents(editable);
  const selection = window.getSelection();
  selection?.removeAllRanges();
  selection?.addRange(range);
  try {
    copied = typeof document.execCommand === 'function' && document.execCommand('copy');
  } catch (error) {
    copied = false;
  }
  selection?.removeAllRanges();
  editable.remove();
  if (previous instanceof HTMLElement) {
    previous.focus();
  }
  return copied;
}

export async function copyText(text: string): Promise<CopyResult> {
  const value = String(text ?? '');
  if (!value) {
    return 'manual';
  }
  const secure = typeof window !== 'undefined' && window.isSecureContext;
  const clipboard = typeof navigator === 'undefined' ? undefined : navigator.clipboard;
  if (secure && clipboard?.writeText) {
    try {
      await clipboard.writeText(value);
      return 'copied';
    } catch (error) {
      // 权限或系统限制时继续走同步回退
    }
  }
  return legacyCopy(value) ? 'copied' : 'manual';
}