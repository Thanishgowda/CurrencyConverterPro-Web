import { useEffect, useMemo, useState } from 'react';
import CurrencySelect from './CurrencySelect.jsx';
import { AlertIcon, ChartIcon, RefreshIcon, SwapIcon } from './Icons.jsx';
import { fetchHistoricalRates } from '../services/frankfurterApi.js';
import { formatRate, formatShortTimestamp } from '../utils/currencyFormat.js';

function addDaysToIso(isoDate, deltaDays) {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  dt.setUTCDate(dt.getUTCDate() + deltaDays);
  return dt.toISOString().slice(0, 10);
}

function buildChartGeometry(points, width = 640, height = 200) {
  if (!points || points.length === 0) return null;
  const padX = 18;
  const padY = 20;
  const rates = points.map((p) => p.rate);
  const minRate = Math.min(...rates);
  const maxRate = Math.max(...rates);
  const span = maxRate - minRate || maxRate * 0.01 || 1;

  const coords = points.map((p, index) => {
    const x =
      points.length === 1
        ? width / 2
        : padX + (index / (points.length - 1)) * (width - padX * 2);
    const y =
      height -
      padY -
      ((p.rate - minRate) / span) * (height - padY * 2);
    return { ...p, x, y };
  });

  const linePath = coords
    .map((pt, i) => `${i === 0 ? 'M' : 'L'} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`)
    .join(' ');
  const areaPath = `${linePath} L ${coords[coords.length - 1].x.toFixed(1)} ${
    height - padY
  } L ${coords[0].x.toFixed(1)} ${height - padY} Z`;

  return { coords, linePath, areaPath, minRate, maxRate, width, height };
}

export default function HistoricalPanel({
  currencies,
  initialFrom = 'USD',
  initialTo = 'INR',
  defaultEndDate,
}) {
  const anchorEnd = defaultEndDate || new Date().toISOString().slice(0, 10);

  const [fromCode, setFromCode] = useState(initialFrom);
  const [toCode, setToCode] = useState(initialTo === initialFrom ? 'EUR' : initialTo);
  const [startDate, setStartDate] = useState(() => addDaysToIso(anchorEnd, -30));
  const [endDate, setEndDate] = useState(anchorEnd);
  const [series, setSeries] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [hoveredIdx, setHoveredIdx] = useState(null);

  useEffect(() => {
    setFromCode(initialFrom);
  }, [initialFrom]);

  useEffect(() => {
    if (initialTo && initialTo !== initialFrom) {
      setToCode(initialTo);
    }
  }, [initialFrom, initialTo]);

  const byCode = useMemo(
    () => new Map(currencies.map((c) => [c.code, c])),
    [currencies]
  );

  const sourceCurrency = byCode.get(fromCode) || { code: fromCode, name: fromCode };
  const targetCurrency = byCode.get(toCode) || { code: toCode, name: toCode };

  async function loadRange(nextStart = startDate, nextEnd = endDate, forceRefresh = false) {
    setLoading(true);
    setError('');
    setHoveredIdx(null);
    try {
      const result = await fetchHistoricalRates({
        sourceCurrency,
        targetCurrency,
        startDate: nextStart,
        endDate: nextEnd,
        forceRefresh,
      });
      setSeries(result);
      if (result.usedFallbackCache && result.warning) {
        setError(`Showing cached historical series (${result.warning})`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load historical rates.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (currencies.length === 0) return;
    loadRange(startDate, endDate, false);
    // Load initial pair once currencies become ready
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currencies.length]);

  function applyPreset(days) {
    const end = targetCurrency?.endDate && targetCurrency.endDate < anchorEnd
      ? targetCurrency.endDate
      : sourceCurrency?.endDate && sourceCurrency.endDate < anchorEnd
        ? sourceCurrency.endDate
        : anchorEnd;
    const start = addDaysToIso(end, -days);
    setStartDate(start);
    setEndDate(end);
    loadRange(start, end, false);
  }

  function applyCustomDates(nextStart, nextEnd) {
    setStartDate(nextStart);
    setEndDate(nextEnd);
    loadRange(nextStart, nextEnd, false);
  }

  const stats = useMemo(() => {
    if (!series?.points?.length) return null;
    const pts = series.points;
    const first = pts[0].rate;
    const last = pts[pts.length - 1].rate;
    const min = Math.min(...pts.map((p) => p.rate));
    const max = Math.max(...pts.map((p) => p.rate));
    const changePct = first > 0 ? ((last - first) / first) * 100 : 0;
    return { first, last, min, max, changePct, count: pts.length };
  }, [series]);

  const geometry = useMemo(
    () => buildChartGeometry(series?.points || []),
    [series]
  );

  const activePoint =
    geometry && hoveredIdx !== null
      ? geometry.coords[hoveredIdx]
      : geometry?.coords?.[geometry.coords.length - 1] || null;

  return (
    <section className="card" aria-label="Historical Exchange Rates">
      <div className="card-header">
        <div>
          <h2 className="card-title">Historical Rate Lookup</h2>
          <p className="card-subtitle">
            Query Frankfurter API v2 historical time series (supports active &amp; legacy currencies)
          </p>
        </div>

        <div className="quick-amounts" role="group" aria-label="Date range presets">
          <button type="button" className="quick-chip" onClick={() => applyPreset(7)}>
            7D
          </button>
          <button type="button" className="quick-chip" onClick={() => applyPreset(30)}>
            1M
          </button>
          <button type="button" className="quick-chip" onClick={() => applyPreset(90)}>
            3M
          </button>
          <button type="button" className="quick-chip" onClick={() => applyPreset(365)}>
            1Y
          </button>
          <button
            type="button"
            className="quick-chip"
            onClick={() => applyCustomDates('2025-01-01', '2025-01-31')}
          >
            Jan 2025
          </button>
        </div>
      </div>

      <form
        className="historical-controls"
        onSubmit={(e) => {
          e.preventDefault();
          loadRange(startDate, endDate, true);
        }}
      >
        <div className="pair-grid">
          <CurrencySelect
            label="Base Currency"
            currencies={currencies}
            value={fromCode}
            disabledCode={toCode}
            onChange={setFromCode}
            includeLegacyByDefault
          />

          <div className="swap-col">
            <button
              type="button"
              className="swap-btn"
              onClick={() => {
                setFromCode(toCode);
                setToCode(fromCode);
              }}
              aria-label="Swap historical currencies"
            >
              <SwapIcon size={18} />
            </button>
          </div>

          <CurrencySelect
            label="Quote Currency"
            currencies={currencies}
            value={toCode}
            disabledCode={fromCode}
            onChange={setToCode}
            includeLegacyByDefault
          />
        </div>

        <div className="date-range-row">
          <div className="date-field">
            <label htmlFor="hist-from" className="field-label">
              From Date
            </label>
            <input
              id="hist-from"
              type="date"
              className="date-input"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
            />
          </div>

          <div className="date-field">
            <label htmlFor="hist-to" className="field-label">
              To Date
            </label>
            <input
              id="hist-to"
              type="date"
              className="date-input"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
            />
          </div>

          <div className="date-submit-col">
            <button type="submit" className="primary-btn" disabled={loading || currencies.length === 0}>
              {loading ? (
                <span className="btn-inline">
                  <RefreshIcon size={15} spinning />
                  Loading...
                </span>
              ) : (
                <span className="btn-inline">
                  <ChartIcon size={16} />
                  Fetch Historical Rates
                </span>
              )}
            </button>
          </div>
        </div>
      </form>

      {error && (
        <div className="inline-alert is-warning" role="alert">
          <AlertIcon size={16} />
          <span>{error}</span>
        </div>
      )}

      {stats && geometry && (
        <div className="historical-results">
          <div className="historical-meta-bar">
            <span className="hist-pair-title">
              1 {series.sourceCode} → {series.targetCode}
            </span>
            <span className={`freshness-pill ${series.isCached ? 'is-cached' : 'is-live'}`}>
              {series.isCached ? 'Cached' : 'Fresh API'} •{' '}
              {formatShortTimestamp(series.fetchedAt)}
            </span>
          </div>

          <div className="hist-stats-grid">
            <div className="rate-pill">
              <span className="rate-pill-label">Latest ({activePoint?.date})</span>
              <span className="rate-pill-value">{formatRate(activePoint?.rate)}</span>
            </div>
            <div className="rate-pill">
              <span className="rate-pill-label">Period Change</span>
              <span
                className={`rate-pill-value ${
                  stats.changePct >= 0 ? 'text-up' : 'text-down'
                }`}
              >
                {stats.changePct >= 0 ? '+' : ''}
                {stats.changePct.toFixed(2)}%
              </span>
            </div>
            <div className="rate-pill">
              <span className="rate-pill-label">Low / High</span>
              <span className="rate-pill-value">
                {formatRate(stats.min)} / {formatRate(stats.max)}
              </span>
            </div>
            <div className="rate-pill">
              <span className="rate-pill-label">Observations</span>
              <span className="rate-pill-value">{stats.count} days</span>
            </div>
          </div>

          <div className="chart-box">
            <svg
              viewBox={`0 0 ${geometry.width} ${geometry.height}`}
              className="history-svg"
              role="img"
              aria-label={`Exchange rate chart from ${series.sourceCode} to ${series.targetCode}`}
            >
              <defs>
                <linearGradient id="histAreaGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="rgba(56, 189, 248, 0.35)" />
                  <stop offset="100%" stopColor="rgba(56, 189, 248, 0.0)" />
                </linearGradient>
              </defs>
              <path d={geometry.areaPath} fill="url(#histAreaGrad)" />
              <path
                d={geometry.linePath}
                fill="none"
                stroke="#38bdf8"
                strokeWidth="2.4"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              {geometry.coords.map((pt, idx) => (
                <circle
                  key={pt.date}
                  cx={pt.x}
                  cy={pt.y}
                  r={hoveredIdx === idx ? 5.5 : 3}
                  className="chart-point"
                  onMouseEnter={() => setHoveredIdx(idx)}
                  onMouseLeave={() => setHoveredIdx(null)}
                />
              ))}
            </svg>
          </div>

          <div className="hist-table-wrap">
            <table className="hist-table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>
                    Rate (1 {series.sourceCode} → {series.targetCode})
                  </th>
                </tr>
              </thead>
              <tbody>
                {[...series.points].reverse().slice(0, 15).map((pt) => (
                  <tr key={pt.date}>
                    <td>{pt.date}</td>
                    <td>{formatRate(pt.rate)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </section>
  );
}
