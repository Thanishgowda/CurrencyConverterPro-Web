import { useEffect, useState } from 'react';
import {
  AlertIcon,
  ChartIcon,
  CheckIcon,
  CopyIcon,
  RefreshIcon,
  StarIcon,
  SwapIcon,
} from './Icons.jsx';
import CurrencySelect from './CurrencySelect.jsx';
import {
  formatCurrencyAmount,
  formatRate,
  formatShortTimestamp,
} from '../utils/currencyFormat.js';

const QUICK_AMOUNTS = ['100', '500', '1,000', '5,000', '10,000'];

export default function ConverterCard({
  currencies,
  snapshot,
  fromCode,
  toCode,
  amountInput,
  validation,
  rateResult,
  convertedAmount,
  isFavourite,
  isLoading,
  apiError,
  onRetryFetch,
  onAmountChange,
  onFromChange,
  onToChange,
  onSwap,
  onSaveConversion,
  onToggleFavourite,
  onOpenHistorical,
}) {
  const [copied, setCopied] = useState(false);
  const [swapAnimating, setSwapAnimating] = useState(false);

  const fromCurrency = currencies.find((c) => c.code === fromCode);
  const toCurrency = currencies.find((c) => c.code === toCode);

  useEffect(() => {
    setCopied(false);
  }, [amountInput, fromCode, toCode]);

  function handleSwapClick() {
    setSwapAnimating(true);
    onSwap();
    window.setTimeout(() => setSwapAnimating(false), 260);
  }

  async function handleCopyResult() {
    if (!validation.valid || !rateResult.available || convertedAmount === null) return;
    const digits = toCurrency?.fractionDigits ?? 2;
    const formatted = `${formatCurrencyAmount(convertedAmount, digits)} ${toCode}`;
    try {
      await navigator.clipboard.writeText(formatted);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard unavailable in restricted contexts
    }
  }

  function handleSubmit(event) {
    event.preventDefault();
    if (!validation.valid || !rateResult.available || convertedAmount === null) return;
    onSaveConversion();
  }

  const samePair = fromCode === toCode;
  const canSaveOrCopy =
    Boolean(snapshot) && validation.valid && rateResult.available && convertedAmount !== null;

  return (
    <section className="card converter-card" aria-label="Currency Converter">
      <div className="card-header">
        <div>
          <h1 className="card-title">Currency Converter</h1>
          <p className="card-subtitle">
            Live &amp; cached global fiat rates via Frankfurter API v2 ({currencies.length} currencies)
          </p>
        </div>

        <button
          type="button"
          className={`icon-pill-btn ${isFavourite ? 'is-favourited' : ''}`}
          onClick={onToggleFavourite}
          disabled={samePair}
          title={
            samePair
              ? 'Choose two different currencies to pin pair'
              : isFavourite
                ? `Remove ${fromCode}/${toCode} from favourites`
                : `Pin ${fromCode}/${toCode} to favourites`
          }
        >
          <StarIcon filled={isFavourite} size={15} />
          <span>{isFavourite ? 'Pinned' : 'Pin Pair'}</span>
        </button>
      </div>

      {apiError && (
        <div className="inline-alert is-error" role="alert">
          <AlertIcon size={16} />
          <div className="alert-body">
            <span>{apiError}</span>
            <button type="button" className="alert-retry-btn" onClick={onRetryFetch} disabled={isLoading}>
              <RefreshIcon size={13} spinning={isLoading} />
              <span>Retry</span>
            </button>
          </div>
        </div>
      )}

      {!apiError && snapshot?.isCached && (
        <div className="inline-alert is-warning" role="status">
          <AlertIcon size={16} />
          <span>
            Showing locally cached rates from {snapshot.rateDate}
            {snapshot.warning ? ` (${snapshot.warning})` : ''}.
          </span>
        </div>
      )}

      <form className="converter-form" onSubmit={handleSubmit} noValidate>
        <div className="amount-section">
          <div className="amount-label-row">
            <label htmlFor="amount-input" className="field-label">
              Amount
            </label>
            <div className="quick-amounts" aria-label="Quick amount presets">
              {QUICK_AMOUNTS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  className={`quick-chip ${amountInput === preset ? 'is-active' : ''}`}
                  onClick={() => onAmountChange(preset)}
                >
                  {preset}
                </button>
              ))}
            </div>
          </div>

          <div className={`amount-input-box ${!validation.valid ? 'has-error' : ''}`}>
            <span className="amount-prefix">{fromCurrency?.symbol || fromCode}</span>
            <input
              id="amount-input"
              type="text"
              inputMode="decimal"
              className="amount-input"
              value={amountInput}
              onChange={(e) => onAmountChange(e.target.value)}
              placeholder="1,000.00"
              aria-invalid={!validation.valid}
              aria-describedby={!validation.valid ? 'amount-error' : undefined}
            />
            <span className="amount-suffix">{fromCode}</span>
          </div>

          {!validation.valid && (
            <p id="amount-error" className="field-error" role="alert">
              {validation.error}
            </p>
          )}
        </div>

        <div className="pair-grid">
          <CurrencySelect
            label="From"
            currencies={currencies}
            value={fromCode}
            disabledCode={toCode}
            onChange={onFromChange}
          />

          <div className="swap-col">
            <button
              type="button"
              className={`swap-btn ${swapAnimating ? 'is-spinning' : ''}`}
              onClick={handleSwapClick}
              disabled={currencies.length === 0}
              aria-label={`Swap ${fromCode} and ${toCode}`}
              title="Swap currencies"
            >
              <SwapIcon size={18} />
            </button>
          </div>

          <CurrencySelect
            label="To"
            currencies={currencies}
            value={toCode}
            disabledCode={fromCode}
            onChange={onToChange}
          />
        </div>

        <div className="result-spotlight">
          <div className="result-top-row">
            <span className="result-caption">
              {validation.valid
                ? `${formatCurrencyAmount(validation.numericValue, fromCurrency?.fractionDigits ?? 2)} ${fromCode} equals`
                : 'Conversion Result'}
            </span>
            <button
              type="button"
              className={`copy-btn ${copied ? 'is-copied' : ''}`}
              onClick={handleCopyResult}
              disabled={!canSaveOrCopy}
            >
              {copied ? <CheckIcon size={14} /> : <CopyIcon size={14} />}
              <span>{copied ? 'Copied' : 'Copy Result'}</span>
            </button>
          </div>

          {isLoading && !snapshot ? (
            <div className="loading-placeholder">
              <RefreshIcon size={18} spinning />
              <span>Fetching live currency catalogue &amp; rates from Frankfurter API v2...</span>
            </div>
          ) : !rateResult.available ? (
            <div className="unavailable-pair-box">
              <p className="unavailable-pair-title">Live Conversion Unavailable</p>
              <p className="unavailable-pair-desc">{rateResult.reason}</p>
              <button
                type="button"
                className="ghost-action-btn"
                onClick={onOpenHistorical}
              >
                <ChartIcon size={15} />
                <span>Lookup Historical Rates for {fromCode}/{toCode}</span>
              </button>
            </div>
          ) : (
            <>
              <div className="result-value-row">
                <span className="result-value">
                  {canSaveOrCopy
                    ? `${toCurrency?.symbol ? `${toCurrency.symbol} ` : ''}${formatCurrencyAmount(
                        convertedAmount,
                        toCurrency?.fractionDigits ?? 2
                      )}`
                    : '—'}
                </span>
                <span className="result-code">{toCode}</span>
              </div>

              <div className="rate-breakdown">
                <div className="rate-pill">
                  <span className="rate-pill-label">Exchange Rate</span>
                  <span className="rate-pill-value">
                    1 {fromCode} = {formatRate(rateResult.rate)} {toCode}
                  </span>
                </div>
                <div className="rate-pill">
                  <span className="rate-pill-label">Inverse Rate</span>
                  <span className="rate-pill-value">
                    1 {toCode} = {formatRate(rateResult.inverseRate)} {fromCode}
                  </span>
                </div>
              </div>
            </>
          )}

          {snapshot && (
            <div className="result-footer">
              <span>
                Rate date: <strong>{snapshot.rateDate}</strong> •{' '}
                {snapshot.isCached ? 'Cached locally' : 'Fresh API data'} (updated{' '}
                {formatShortTimestamp(snapshot.fetchedAt)})
              </span>
            </div>
          )}
        </div>

        <div className="converter-actions">
          <button
            type="submit"
            className="primary-btn"
            disabled={!canSaveOrCopy}
          >
            Convert &amp; Save to History
          </button>
        </div>
      </form>
    </section>
  );
}
