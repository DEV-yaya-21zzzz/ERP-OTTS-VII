const SETTINGS_KEY = 'erp-otts:settings';

function currencyMode() {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return 'dzd-ar';
    return JSON.parse(raw).currency || 'dzd-ar';
  } catch {
    return 'dzd-ar';
  }
}

const formatAmount = (n) =>
  Number(n).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

export const currency = (n) => {
  const amount = Number(n) || 0;
  const mode = currencyMode();
  return mode === 'dzd-code' ? `${formatAmount(amount)} DZD` : `${formatAmount(amount)} دج`;
};

export const number = (n) => new Intl.NumberFormat('en-US').format(Number(n) || 0);
