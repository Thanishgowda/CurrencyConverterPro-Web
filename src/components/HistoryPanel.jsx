import { useMemo, useState } from 'react';
import { ArrowRightIcon, SearchIcon, TrashIcon } from './Icons.jsx';
import {
  formatCurrencyAmount,
  formatRate,
  formatShortTimestamp,
  resolveFractionDigits,
} from '../utils/currencyFormat.js';

export default function HistoryPanel({
  history,
  currencies,
  onRestoreEntry,
  onDeleteEntry,
  onClearHistory,
}) {
  const [filterText, setFilterText] = useState('');
  const [confirmClear, setConfirmClear] = useState(false);

  const byCode = useMemo(
    () => new Map(currencies.map((c) => [c.code, c])),
    [currencies]
  );

  const filteredHistory = useMemo(() => {
    const q = filterText.trim().toLowerCase();
    if (!q) return history;
    return history.filter((item) => {
      const fromMeta = byCode.get(item.from);
      const toMeta = byCode.get(item.to);
      return (
        item.from.toLowerCase().includes(q) ||
        item.to.toLowerCase().includes(q) ||
        (fromMeta?.name.toLowerCase().includes(q) ?? false) ||
        (toMeta?.name.toLowerCase().includes(q) ?? false)
      );
    });
  }, [history, filterText, byCode]);

  function handleClearClick() {
    if (!confirmClear) {
      setConfirmClear(true);
      return;
    }
    onClearHistory();
    setConfirmClear(false);
    setFilterText('');
  }

  return (
    <section className="card side-card" aria-label="Recent Conversion History">
      <div className="card-header compact">
        <div>
          <h2 className="card-title-sm">Conversion History</h2>
          <p className="card-subtitle">
            {history.length} {history.length === 1 ? 'record' : 'records'} saved locally
          </p>
        </div>

        {history.length > 0 && (
          <div className="clear-actions">
            {confirmClear ? (
              <>
                <button
                  type="button"
                  className="danger-btn"
                  onClick={handleClearClick}
                >
                  Confirm Clear
                </button>
                <button
                  type="button"
                  className="ghost-action-btn"
                  onClick={() => setConfirmClear(false)}
                >
                  Cancel
                </button>
              </>
            ) : (
              <button
                type="button"
                className="ghost-action-btn danger-text"
                onClick={handleClearClick}
              >
                <TrashIcon size={14} />
                <span>Clear All</span>
              </button>
            )}
          </div>
        )}
      </div>

      {history.length > 0 && (
        <div className="history-filter-wrap">
          <SearchIcon size={15} />
          <input
            type="text"
            className="history-filter-input"
            placeholder="Filter by currency code or name..."
            value={filterText}
            onChange={(e) => setFilterText(e.target.value)}
            aria-label="Filter conversion history"
          />
          {filterText && (
            <button
              type="button"
              className="clear-search-btn"
              onClick={() => setFilterText('')}
            >
              Reset
            </button>
          )}
        </div>
      )}

      {history.length === 0 ? (
        <div className="empty-state">
          <p>No recent conversions recorded yet.</p>
          <span>Click &ldquo;Convert &amp; Save to History&rdquo; to log conversions here.</span>
        </div>
      ) : filteredHistory.length === 0 ? (
        <div className="empty-state">
          <p>No history records match &ldquo;{filterText}&rdquo;.</p>
        </div>
      ) : (
        <ul className="history-list">
          {filteredHistory.map((entry) => {
            const fromDigits = byCode.get(entry.from)?.fractionDigits ?? resolveFractionDigits(entry.from);
            const toDigits = byCode.get(entry.to)?.fractionDigits ?? resolveFractionDigits(entry.to);
            return (
              <li key={entry.id} className="history-item">
                <button
                  type="button"
                  className="history-load-btn"
                  onClick={() => onRestoreEntry(entry)}
                  title="Load this conversion into converter"
                >
                  <div className="history-row-top">
                    <span className="history-pair">
                      <strong>{entry.from}</strong>
                      <ArrowRightIcon size={13} />
                      <strong>{entry.to}</strong>
                    </span>
                    <span className="history-time">{formatShortTimestamp(entry.timestamp)}</span>
                  </div>
                  <div className="history-amounts">
                    <span>
                      {formatCurrencyAmount(entry.amount, fromDigits)} {entry.from}
                    </span>
                    <span className="history-equals">=</span>
                    <strong className="history-result-val">
                      {formatCurrencyAmount(entry.convertedAmount, toDigits)} {entry.to}
                    </strong>
                  </div>
                  <div className="history-rate-meta">
                    1 {entry.from} = {formatRate(entry.rate)} {entry.to}
                    {entry.rateDate ? ` • ${entry.rateDate}` : ''}
                  </div>
                </button>
                <button
                  type="button"
                  className="row-delete-btn"
                  onClick={() => onDeleteEntry(entry.id)}
                  aria-label={`Delete ${entry.from} to ${entry.to} conversion`}
                  title="Delete entry"
                >
                  <TrashIcon />
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
