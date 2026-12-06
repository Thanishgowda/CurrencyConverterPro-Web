const ZERO_DECIMAL_CODES = new Set([
  'BIF', 'CLP', 'DJF', 'GNF', 'ISK', 'JPY', 'KMF', 'KRW',
  'PYG', 'RWF', 'UGX', 'VND', 'VUV', 'XAF', 'XOF', 'XPF',
]);

const THREE_DECIMAL_CODES = new Set([
  'BHD', 'IQD', 'JOD', 'KWD', 'LYD', 'OMR', 'TND',
]);

export function resolveFractionDigits(code) {
  if (!code) return 2;
  const upper = String(code).trim().toUpperCase();
  if (ZERO_DECIMAL_CODES.has(upper)) return 0;
  if (THREE_DECIMAL_CODES.has(upper)) return 3;
  return 2;
}

export function resolveOptionalSymbol(code) {
  if (!code) return '';
  try {
    const parts = new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: code,
      currencyDisplay: 'narrowSymbol',
    }).formatToParts(0);
    const symbolPart = parts.find((p) => p.type === 'currency')?.value?.trim() || '';
    return symbolPart && symbolPart !== code ? symbolPart : '';
  } catch {
    return '';
  }
}

export function validateAmountInput(rawValue) {
  const trimmed = String(rawValue ?? '').trim();
  if (!trimmed) {
    return { valid: false, numericValue: null, error: 'Enter an amount to convert.' };
  }

  const normalized = trimmed.replace(/,/g, '');
  if (!/^\d*(\.\d+)?$/.test(normalized) || normalized === '.') {
    return {
      valid: false,
      numericValue: null,
      error: 'Enter a valid positive number (e.g. 1,000.50).',
    };
  }

  const parsed = Number(normalized);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    return { valid: false, numericValue: null, error: 'Amount must be greater than zero.' };
  }

  if (parsed > 1e12) {
    return { valid: false, numericValue: null, error: 'Amount exceeds maximum supported limit.' };
  }

  return { valid: true, numericValue: parsed, error: '' };
}

export function formatCurrencyAmount(value, fractionDigits = 2) {
  if (!Number.isFinite(value)) return '—';
  const digits = Math.min(Math.max(fractionDigits, 0), 6);
  return new Intl.NumberFormat('en-US', {
    minimumFractionDigits: digits,
    maximumFractionDigits: Math.max(digits, 4),
  }).format(value);
}

export function formatRate(value) {
  if (!Number.isFinite(value)) return '—';
  if (value >= 100) {
    return value.toFixed(4);
  }
  if (value >= 1) {
    return value.toFixed(5);
  }
  return value.toFixed(6);
}

export function formatShortTimestamp(isoString) {
  if (!isoString) return '';
  try {
    return new Intl.DateTimeFormat('en-US', {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(isoString));
  } catch {
    return isoString;
  }
}
