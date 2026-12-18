import { api } from './api';

export function middleEllipsis(text, maxLength = 34) {
  const value = String(text || '').trim();
  if (!value || value.length <= maxLength) return value;
  const keepStart = Math.max(8, Math.floor((maxLength - 1) * 0.45));
  const keepEnd = Math.max(10, maxLength - 1 - keepStart);
  return `${value.slice(0, keepStart)}…${value.slice(value.length - keepEnd)}`;
}

export async function resolveDefaultInvoicesPath() {
  if (typeof window !== 'undefined' && window.electronApp?.getInvoicesPathInfo) {
    try {
      const info = await window.electronApp.getInvoicesPathInfo();
      if (info?.defaultPath) return info.defaultPath;
    } catch {
      /* ignore electron IPC error */
    }
  }
  try {
    const preview = await api.print.previewSavePath({});
    if (preview?.defaultPath) return preview.defaultPath;
  } catch {
    /* ignore unauthenticated / offline state */
  }
  return 'Documents\\ERP-OTTS\\Invoices';
}

export async function pickInvoicesDirectory(currentPath = '') {
  if (typeof window !== 'undefined' && window.electronApp?.pickInvoicesFolder) {
    return window.electronApp.pickInvoicesFolder({ defaultPath: currentPath });
  }
  return { unsupportedNativePicker: true };
}

export async function openPathInExplorer(filePath) {
  if (typeof window !== 'undefined' && window.electronApp?.showInFolder && filePath) {
    return window.electronApp.showInFolder(filePath);
  }
  return false;
}
