/* ---------------------------------------------------------------------
 * utils.js — formatting + small math helpers shared across modules.
 * ------------------------------------------------------------------- */

const CURRENCY_LOCALE = { INR: 'en-IN', USD: 'en-US' };
const CURRENCY_SYMBOL = { INR: '₹', USD: '$' };

function fmtCurrency(value, currencyCode, decimals = 0) {
  if (value === null || value === undefined || !isFinite(value)) return '—';
  const locale = CURRENCY_LOCALE[currencyCode] || 'en-US';
  const symbol = CURRENCY_SYMBOL[currencyCode] || '$';
  return symbol + value.toLocaleString(locale, { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
}

function fmtCompactCurrency(value, currencyCode) {
  if (value === null || value === undefined || !isFinite(value)) return '—';
  const symbol = CURRENCY_SYMBOL[currencyCode] || '$';
  const sign = value < 0 ? '-' : '';
  const abs = Math.abs(value);
  if (currencyCode === 'INR') {
    if (abs >= 1e7) return sign + symbol + (abs / 1e7).toFixed(2) + 'Cr';
    if (abs >= 1e5) return sign + symbol + (abs / 1e5).toFixed(2) + 'L';
    if (abs >= 1e3) return sign + symbol + (abs / 1e3).toFixed(1) + 'K';
    return sign + symbol + abs.toFixed(0);
  }
  if (abs >= 1e9) return sign + symbol + (abs / 1e9).toFixed(2) + 'B';
  if (abs >= 1e6) return sign + symbol + (abs / 1e6).toFixed(2) + 'M';
  if (abs >= 1e3) return sign + symbol + (abs / 1e3).toFixed(1) + 'K';
  return sign + symbol + abs.toFixed(0);
}

const fmtPct = (v, decimals = 2) => {
  if (v === null || v === undefined || !isFinite(v)) return '—';
  return (v >= 0 ? '+' : '') + (v * 100).toFixed(decimals) + '%';
};

const fmtNum = (v, decimals = 2) => (v === null || v === undefined || !isFinite(v)) ? '—' : v.toFixed(decimals);

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

function fmtDateLong(iso) {
  if (!iso) return '—';
  const d = new Date(iso + 'T00:00:00Z');
  return d.toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric', timeZone: 'UTC' });
}

const mean = (arr) => arr.reduce((a, b) => a + b, 0) / arr.length;
const stdDev = (arr) => {
  const m = mean(arr);
  const v = arr.reduce((a, b) => a + (b - m) * (b - m), 0) / (arr.length - 1);
  return Math.sqrt(Math.max(v, 0));
};
