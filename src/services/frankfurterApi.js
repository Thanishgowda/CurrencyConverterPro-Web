import {
  resolveFractionDigits,
  resolveOptionalSymbol,
} from '../utils/currencyFormat.js';

export const FRANKFURTER_V2_BASE_URL = 'https://api.frankfurter.dev/v2';

const STORAGE_KEYS = {
  CATALOGUE: 'ccp_web_v2_catalogue_cache',
  RATES: 'ccp_web_v2_rates_cache',
  HISTORICAL: 'ccp_web_v2_historical_cache',
};

const CATALOGUE_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours
const RATES_TTL_MS = 15 * 60 * 1000; // 15 minutes
const HISTORICAL_TTL_MS = 15 * 60 * 1000; // 15 minutes
const LEGACY_CUTOFF_DAYS = 30;
const REQUEST_TIMEOUT_MS = 12000;
const MAX_HISTORICAL_CACHE_ENTRIES = 20;

const ISO_CODE_REGEX = /^[A-Z]{3}$/;
const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

function safeReadStorage(key) {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function safeWriteStorage(key, value) {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota or private-mode failures
  }
}

function normalizeIsoCode(raw) {
  if (typeof raw !== 'string') return '';
  return raw.trim().toUpperCase();
}

function parseOptionalIsoDate(raw) {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  return ISO_DATE_REGEX.test(trimmed) ? trimmed : null;
}

function subtractDaysFromIsoDate(isoDate, days) {
  const [year, month, day] = isoDate.split('-').map(Number);
  const utc = new Date(Date.UTC(year, month - 1, day));
  utc.setUTCDate(utc.getUTCDate() - days);
  return utc.toISOString().slice(0, 10);
}

function isMoreRecentCandidate(candidate, existing) {
  if (!existing.endDate) return Boolean(candidate.endDate);
  if (!candidate.endDate) return false;
  return candidate.endDate > existing.endDate;
}

function sortCurrenciesByName(list) {
  return [...list].sort((a, b) => {
    const byName = a.name.localeCompare(b.name, 'en', { sensitivity: 'base' });
    return byName !== 0 ? byName : a.code.localeCompare(b.code);
  });
}

async function fetchJsonWithTimeout(url, operationLabel) {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch(url, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });

    if (!response.ok) {
      throw new Error(
        `Frankfurter API returned HTTP ${response.status} while fetching ${operationLabel}.`
      );
    }

    const data = await response.json();
    return data;
  } catch (error) {
    if (error?.name === 'AbortError') {
      throw new Error(`Request timed out while fetching ${operationLabel}.`);
    }
    if (error instanceof TypeError) {
      throw new Error(
        `Network error while fetching ${operationLabel}. Check your internet connection.`
      );
    }
    throw error instanceof Error
      ? error
      : new Error(`Unexpected error while fetching ${operationLabel}.`);
  } finally {
    window.clearTimeout(timer);
  }
}

/**
 * Parses `/v2/currencies?scope=all` matching the Java app's fiat/legacy rules:
 * - Excludes non-fiat types (`crypto`, `metal`, etc.)
 * - Deduplicates repeated ISO codes keeping the most recent `end_date`
 * - Flags currencies whose `end_date` is > 30 days older than max `end_date` as `legacy`
 * - Sorts alphabetically by full name
 */
export function parseV2CataloguePayload(payload) {
  if (!Array.isArray(payload) || payload.length === 0) {
    throw new Error('Currency catalogue response was empty or invalid.');
  }

  const fiatByCode = new Map();
  const nonFiatCodes = new Set();
  let maxEndDate = null;

  for (const item of payload) {
    if (!item || typeof item !== 'object') continue;

    const rawCode = normalizeIsoCode(item.iso_code);
    const type = typeof item.type === 'string' && item.type.trim()
      ? item.type.trim().toLowerCase()
      : 'currency';

    if (type !== 'currency') {
      if (rawCode) nonFiatCodes.add(rawCode);
      continue;
    }

    if (!ISO_CODE_REGEX.test(rawCode)) continue;

    const name = typeof item.name === 'string' ? item.name.trim() : '';
    if (!name) continue;

    const apiSymbol = typeof item.symbol === 'string' ? item.symbol.trim() : '';
    const symbol = apiSymbol || resolveOptionalSymbol(rawCode);
    const isoNumeric =
      typeof item.iso_numeric === 'string' && item.iso_numeric.trim()
        ? item.iso_numeric.trim()
        : null;
    const startDate = parseOptionalIsoDate(item.start_date);
    const endDate = parseOptionalIsoDate(item.end_date);

    if (endDate && (!maxEndDate || endDate > maxEndDate)) {
      maxEndDate = endDate;
    }

    const candidate = {
      code: rawCode,
      name,
      symbol,
      fractionDigits: resolveFractionDigits(rawCode),
      isoNumeric,
      type,
      startDate,
      endDate,
    };

    const existing = fiatByCode.get(rawCode);
    if (!existing || isMoreRecentCandidate(candidate, existing)) {
      fiatByCode.set(rawCode, candidate);
    }
  }

  if (fiatByCode.size === 0) {
    throw new Error('No fiat currencies were returned by Frankfurter API v2.');
  }

  const legacyCutoff = maxEndDate
    ? subtractDaysFromIsoDate(maxEndDate, LEGACY_CUTOFF_DAYS)
    : null;

  const fiatCurrencies = sortCurrenciesByName(
    Array.from(fiatByCode.values()).map((entry) => {
      const legacy = Boolean(
        legacyCutoff && entry.endDate && entry.endDate < legacyCutoff
      );
      const rateAvailability =
        entry.startDate && entry.endDate ? 'HISTORICAL_ONLY' : 'UNAVAILABLE';
      return {
        ...entry,
        legacy,
        rateAvailability,
      };
    })
  );

  return {
    fiatCurrencies,
    nonFiatCodes: Array.from(nonFiatCodes),
  };
}

/**
 * Parses `/v2/rates?base=<BASE>` filtering non-fiat codes and validating numeric rates.
 */
export function parseV2LatestRatesPayload(payload, expectedBase, nonFiatCodes = []) {
  if (!Array.isArray(payload)) {
    throw new Error('Latest rates response was not a valid JSON array.');
  }

  const nonFiatSet = new Set(nonFiatCodes);
  const rates = {};
  let latestDate = null;

  for (const row of payload) {
    if (!row || typeof row !== 'object') continue;
    const rowBase = normalizeIsoCode(row.base);
    const rowQuote = normalizeIsoCode(row.quote);
    const rowDate = parseOptionalIsoDate(row.date);
    const numericRate = Number(row.rate);

    if (!rowBase || !rowQuote || !rowDate || !Number.isFinite(numericRate) || numericRate <= 0) {
      continue;
    }
    if (expectedBase && rowBase !== expectedBase) {
      throw new Error(
        `Unexpected base currency in API response: expected ${expectedBase}, received ${rowBase}.`
      );
    }
    if (nonFiatSet.has(rowQuote) || !ISO_CODE_REGEX.test(rowQuote)) {
      continue;
    }

    rates[rowQuote] = numericRate;
    if (!latestDate || rowDate > latestDate) {
      latestDate = rowDate;
    }
  }

  if (Object.keys(rates).length === 0) {
    return { baseCode: expectedBase, rateDate: null, rates: {} };
  }

  rates[expectedBase] = 1;
  return {
    baseCode: expectedBase,
    rateDate: latestDate,
    rates,
  };
}

function mergeCatalogueWithRates(catalogueCurrencies, ratesMap, nonFiatCodes = []) {
  const nonFiatSet = new Set(nonFiatCodes);
  const byCode = new Map();

  for (const currency of catalogueCurrencies) {
    const hasLiveRate = Object.prototype.hasOwnProperty.call(ratesMap, currency.code);
    const availability = hasLiveRate
      ? 'LIVE'
      : currency.startDate && currency.endDate
        ? 'HISTORICAL_ONLY'
        : 'UNAVAILABLE';
    byCode.set(currency.code, {
      ...currency,
      rateAvailability: availability,
    });
  }

  for (const code of Object.keys(ratesMap)) {
    if (!byCode.has(code) && !nonFiatSet.has(code) && ISO_CODE_REGEX.test(code)) {
      byCode.set(code, {
        code,
        name: code,
        symbol: resolveOptionalSymbol(code),
        fractionDigits: resolveFractionDigits(code),
        isoNumeric: null,
        type: 'currency',
        startDate: null,
        endDate: null,
        legacy: false,
        rateAvailability: 'LIVE',
      });
    }
  }

  return sortCurrenciesByName(Array.from(byCode.values()));
}

export function loadCachedCatalogue() {
  const doc = safeReadStorage(STORAGE_KEYS.CATALOGUE);
  if (!doc || !Array.isArray(doc.fiatCurrencies) || doc.fiatCurrencies.length === 0) {
    return null;
  }
  return doc;
}

export function loadCachedRatesSnapshot() {
  const doc = safeReadStorage(STORAGE_KEYS.RATES);
  if (
    !doc ||
    !doc.baseCode ||
    !doc.rateDate ||
    !doc.rates ||
    typeof doc.rates !== 'object' ||
    !Array.isArray(doc.currencies) ||
    doc.currencies.length === 0
  ) {
    return null;
  }
  return {
    ...doc,
    isCached: true,
  };
}

export async function fetchCurrencyCatalogue({ forceRefresh = false } = {}) {
  const cached = loadCachedCatalogue();
  const isFresh =
    cached?.fetchedAt &&
    Date.now() - new Date(cached.fetchedAt).getTime() < CATALOGUE_TTL_MS;

  if (!forceRefresh && cached && isFresh) {
    return { ...cached, isCached: false, usedFallbackCache: false };
  }

  try {
    const raw = await fetchJsonWithTimeout(
      `${FRANKFURTER_V2_BASE_URL}/currencies?scope=all`,
      'currency catalogue'
    );
    const parsed = parseV2CataloguePayload(raw);
    const doc = {
      fetchedAt: new Date().toISOString(),
      fiatCurrencies: parsed.fiatCurrencies,
      nonFiatCodes: parsed.nonFiatCodes,
    };
    safeWriteStorage(STORAGE_KEYS.CATALOGUE, doc);
    return { ...doc, isCached: false, usedFallbackCache: false };
  } catch (error) {
    if (cached) {
      return {
        ...cached,
        isCached: true,
        usedFallbackCache: true,
        warning: error.message,
      };
    }
    throw error;
  }
}

export async function fetchMarketData({
  baseCode = 'USD',
  forceRefresh = false,
} = {}) {
  const normalizedBase = ISO_CODE_REGEX.test(normalizeIsoCode(baseCode))
    ? normalizeIsoCode(baseCode)
    : 'USD';

  const cachedSnapshot = loadCachedRatesSnapshot();
  const isRatesFresh =
    cachedSnapshot?.fetchedAt &&
    Date.now() - new Date(cachedSnapshot.fetchedAt).getTime() < RATES_TTL_MS;

  if (!forceRefresh && cachedSnapshot && isRatesFresh) {
    return {
      ...cachedSnapshot,
      isCached: true,
      fromLocalCache: true,
    };
  }

  try {
    const catalogueResult = await fetchCurrencyCatalogue({ forceRefresh });
    const knownLegacy = catalogueResult.fiatCurrencies.some(
      (c) => c.code === normalizedBase && c.legacy
    );
    const effectiveBase = knownLegacy ? 'USD' : normalizedBase;

    let rawRates = await fetchJsonWithTimeout(
      `${FRANKFURTER_V2_BASE_URL}/rates?base=${encodeURIComponent(effectiveBase)}`,
      'latest exchange rates'
    );
    let parsedRates = parseV2LatestRatesPayload(
      rawRates,
      effectiveBase,
      catalogueResult.nonFiatCodes
    );

    if (Object.keys(parsedRates.rates).length === 0 && effectiveBase !== 'USD') {
      rawRates = await fetchJsonWithTimeout(
        `${FRANKFURTER_V2_BASE_URL}/rates?base=USD`,
        'latest USD fallback rates'
      );
      parsedRates = parseV2LatestRatesPayload(
        rawRates,
        'USD',
        catalogueResult.nonFiatCodes
      );
    }

    if (Object.keys(parsedRates.rates).length === 0) {
      throw new Error('Frankfurter API v2 returned no live fiat exchange rates.');
    }

    const mergedCurrencies = mergeCatalogueWithRates(
      catalogueResult.fiatCurrencies,
      parsedRates.rates,
      catalogueResult.nonFiatCodes
    );

    const snapshot = {
      baseCode: parsedRates.baseCode,
      rateDate: parsedRates.rateDate,
      fetchedAt: new Date().toISOString(),
      currencies: mergedCurrencies,
      nonFiatCodes: catalogueResult.nonFiatCodes,
      rates: parsedRates.rates,
      isCached: Boolean(catalogueResult.usedFallbackCache),
      warning: catalogueResult.warning || '',
    };

    safeWriteStorage(STORAGE_KEYS.RATES, {
      baseCode: snapshot.baseCode,
      rateDate: snapshot.rateDate,
      fetchedAt: snapshot.fetchedAt,
      currencies: snapshot.currencies,
      nonFiatCodes: snapshot.nonFiatCodes,
      rates: snapshot.rates,
    });

    return snapshot;
  } catch (error) {
    if (cachedSnapshot) {
      return {
        ...cachedSnapshot,
        isCached: true,
        warning: error.message,
      };
    }
    throw error;
  }
}

export function calculateLiveRate(snapshot, fromCode, toCode) {
  if (!snapshot || !snapshot.rates || !snapshot.currencies) {
    return {
      available: false,
      rate: null,
      inverseRate: null,
      reason: 'Exchange rates are not loaded yet.',
      unavailableCurrency: null,
    };
  }

  const byCode = new Map(snapshot.currencies.map((c) => [c.code, c]));
  const fromMeta = byCode.get(fromCode);
  const toMeta = byCode.get(toCode);

  const sourcePerBase = snapshot.rates[fromCode];
  const targetPerBase = snapshot.rates[toCode];

  if (!Number.isFinite(sourcePerBase) || sourcePerBase <= 0) {
    return {
      available: false,
      rate: null,
      inverseRate: null,
      reason: buildUnavailableRateMessage(fromMeta || { code: fromCode }),
      unavailableCurrency: fromMeta || { code: fromCode },
    };
  }

  if (!Number.isFinite(targetPerBase) || targetPerBase <= 0) {
    return {
      available: false,
      rate: null,
      inverseRate: null,
      reason: buildUnavailableRateMessage(toMeta || { code: toCode }),
      unavailableCurrency: toMeta || { code: toCode },
    };
  }

  if (fromCode === toCode) {
    return {
      available: true,
      rate: 1,
      inverseRate: 1,
      reason: '',
      unavailableCurrency: null,
    };
  }

  const rate =
    fromCode === snapshot.baseCode
      ? targetPerBase
      : targetPerBase / sourcePerBase;
  const inverseRate = 1 / rate;

  return {
    available: true,
    rate,
    inverseRate,
    reason: '',
    unavailableCurrency: null,
  };
}

function buildUnavailableRateMessage(currency) {
  const label = currency.name ? `${currency.code} (${currency.name})` : currency.code;
  if (currency.legacy || currency.rateAvailability === 'HISTORICAL_ONLY') {
    const coverage =
      currency.startDate && currency.endDate
        ? ` Historical coverage: ${currency.startDate} to ${currency.endDate}.`
        : '';
    return `${label} is a legacy or historical-only currency with no live conversion rate.${coverage}`;
  }
  return `No live exchange rate is currently published by Frankfurter API v2 for ${label}.`;
}

export async function fetchHistoricalRates({
  sourceCurrency,
  targetCurrency,
  startDate,
  endDate,
  forceRefresh = false,
}) {
  if (!sourceCurrency?.code || !targetCurrency?.code) {
    throw new Error('Select both source and target currencies.');
  }
  if (sourceCurrency.code === targetCurrency.code) {
    throw new Error('Please choose two different currencies for historical lookup.');
  }
  if (!ISO_DATE_REGEX.test(startDate) || !ISO_DATE_REGEX.test(endDate)) {
    throw new Error('Enter valid Start and End dates in YYYY-MM-DD format.');
  }
  if (startDate > endDate) {
    throw new Error('Start date must be on or before the End date.');
  }

  const cacheKey = `${sourceCurrency.code}:${targetCurrency.code}:${startDate}:${endDate}`;
  const cacheStore = safeReadStorage(STORAGE_KEYS.HISTORICAL) || {};
  const cachedEntry = cacheStore[cacheKey] || null;
  const isFresh =
    cachedEntry?.fetchedAt &&
    Date.now() - new Date(cachedEntry.fetchedAt).getTime() < HISTORICAL_TTL_MS;

  if (!forceRefresh && cachedEntry && isFresh) {
    return { ...cachedEntry, isCached: true, usedFallbackCache: false };
  }

  const url =
    `${FRANKFURTER_V2_BASE_URL}/rates?base=${encodeURIComponent(sourceCurrency.code)}` +
    `&quotes=${encodeURIComponent(targetCurrency.code)}` +
    `&from=${encodeURIComponent(startDate)}` +
    `&to=${encodeURIComponent(endDate)}`;

  try {
    const raw = await fetchJsonWithTimeout(url, 'historical exchange rates');
    if (!Array.isArray(raw)) {
      throw new Error('Historical rates response was not a valid JSON array.');
    }

    const points = [];
    for (const row of raw) {
      if (!row || typeof row !== 'object') continue;
      if (row.base && normalizeIsoCode(row.base) !== sourceCurrency.code) {
        throw new Error(
          `Unexpected base currency in historical response: expected ${sourceCurrency.code}, received ${row.base}.`
        );
      }
      if (row.quote && normalizeIsoCode(row.quote) !== targetCurrency.code) {
        continue;
      }
      const date = parseOptionalIsoDate(row.date);
      const rate = Number(row.rate);
      if (date && Number.isFinite(rate) && rate > 0) {
        points.push({ date, rate });
      }
    }

    points.sort((a, b) => a.date.localeCompare(b.date));

    if (points.length === 0) {
      const hints = [];
      if (sourceCurrency.startDate && sourceCurrency.endDate) {
        hints.push(
          `${sourceCurrency.code} coverage: ${sourceCurrency.startDate} to ${sourceCurrency.endDate}`
        );
      }
      if (targetCurrency.startDate && targetCurrency.endDate) {
        hints.push(
          `${targetCurrency.code} coverage: ${targetCurrency.startDate} to ${targetCurrency.endDate}`
        );
      }
      const hintSuffix = hints.length > 0 ? ` (${hints.join('; ')})` : '';
      throw new Error(
        `No historical rates found for ${sourceCurrency.code} → ${targetCurrency.code} between ${startDate} and ${endDate}.${hintSuffix}`
      );
    }

    const series = {
      key: cacheKey,
      sourceCode: sourceCurrency.code,
      targetCode: targetCurrency.code,
      startDate,
      endDate,
      fetchedAt: new Date().toISOString(),
      points,
      isCached: false,
      usedFallbackCache: false,
    };

    const nextStore = { ...cacheStore, [cacheKey]: series };
    const keys = Object.keys(nextStore);
    if (keys.length > MAX_HISTORICAL_CACHE_ENTRIES) {
      keys
        .sort(
          (a, b) =>
            new Date(nextStore[a].fetchedAt).getTime() -
            new Date(nextStore[b].fetchedAt).getTime()
        )
        .slice(0, keys.length - MAX_HISTORICAL_CACHE_ENTRIES)
        .forEach((oldKey) => delete nextStore[oldKey]);
    }
    safeWriteStorage(STORAGE_KEYS.HISTORICAL, nextStore);

    return series;
  } catch (error) {
    if (cachedEntry) {
      return {
        ...cachedEntry,
        isCached: true,
        usedFallbackCache: true,
        warning: error.message,
      };
    }
    throw error;
  }
}
