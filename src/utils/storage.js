const STORAGE_KEYS = {
  THEME: 'ccp_web_theme',
  FAVOURITES: 'ccp_web_favourites',
  HISTORY: 'ccp_web_history',
};

export const DEFAULT_FAVOURITES = [
  { id: 'USD-EUR', from: 'USD', to: 'EUR' },
  { id: 'USD-GBP', from: 'USD', to: 'GBP' },
  { id: 'EUR-JPY', from: 'EUR', to: 'JPY' },
  { id: 'GBP-INR', from: 'GBP', to: 'INR' },
];

function safeReadJson(key, fallback) {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    return parsed ?? fallback;
  } catch {
    return fallback;
  }
}

function safeWriteJson(key, value) {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota or private browsing write failures
  }
}

export function loadTheme() {
  try {
    const saved = window.localStorage.getItem(STORAGE_KEYS.THEME);
    return saved === 'light' || saved === 'dark' ? saved : 'dark';
  } catch {
    return 'dark';
  }
}

export function saveTheme(theme) {
  try {
    window.localStorage.setItem(STORAGE_KEYS.THEME, theme);
  } catch {
    // Ignore storage failures
  }
}

export function loadFavourites() {
  const data = safeReadJson(STORAGE_KEYS.FAVOURITES, null);
  if (!Array.isArray(data)) {
    return DEFAULT_FAVOURITES;
  }
  return data.filter(
    (item) =>
      item &&
      typeof item.from === 'string' &&
      typeof item.to === 'string' &&
      item.from !== item.to
  );
}

export function saveFavourites(favourites) {
  safeWriteJson(STORAGE_KEYS.FAVOURITES, favourites);
}

export function loadHistory() {
  const data = safeReadJson(STORAGE_KEYS.HISTORY, []);
  if (!Array.isArray(data)) {
    return [];
  }
  return data.filter(
    (entry) =>
      entry &&
      typeof entry.id === 'string' &&
      typeof entry.from === 'string' &&
      typeof entry.to === 'string' &&
      typeof entry.amount === 'number' &&
      typeof entry.convertedAmount === 'number'
  );
}

export function saveHistory(history) {
  safeWriteJson(STORAGE_KEYS.HISTORY, history);
}
