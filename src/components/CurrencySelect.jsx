import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { CheckIcon, ChevronDownIcon, SearchIcon } from './Icons.jsx';

export default function CurrencySelect({
  label,
  currencies,
  value,
  onChange,
  disabledCode,
  includeLegacyByDefault = false,
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [showLegacy, setShowLegacy] = useState(includeLegacyByDefault);
  const [highlightedIndex, setHighlightedIndex] = useState(0);

  const containerRef = useRef(null);
  const searchInputRef = useRef(null);
  const listboxId = useId();
  const labelId = useId();

  const selectedCurrency = useMemo(
    () => currencies.find((c) => c.code === value) || currencies[0] || { code: value, name: value, symbol: '' },
    [currencies, value]
  );

  const legacyCount = useMemo(
    () => currencies.filter((c) => c.legacy).length,
    [currencies]
  );

  const filteredCurrencies = useMemo(() => {
    const q = query.trim().toLowerCase();
    const pool = currencies.filter((c) => {
      if (!c.legacy) return true;
      return showLegacy || c.code === value;
    });

    const matched = q
      ? pool.filter(
          (c) =>
            c.code.toLowerCase().includes(q) ||
            c.name.toLowerCase().includes(q) ||
            (c.symbol && c.symbol.toLowerCase().includes(q))
        )
      : pool;

    // Keep current fiat currencies first (alphabetical) and legacy currencies cleanly separated below
    const currentList = matched.filter((c) => !c.legacy);
    const legacyList = matched.filter((c) => c.legacy);
    return [...currentList, ...legacyList];
  }, [currencies, query, showLegacy, value]);

  useEffect(() => {
    if (!isOpen) return;
    setHighlightedIndex(0);
    const frame = window.requestAnimationFrame(() => {
      searchInputRef.current?.focus();
    });
    return () => window.cancelAnimationFrame(frame);
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;

    function handleOutsideClick(event) {
      if (containerRef.current && !containerRef.current.contains(event.target)) {
        setIsOpen(false);
        setQuery('');
      }
    }

    function handleEscape(event) {
      if (event.key === 'Escape') {
        setIsOpen(false);
        setQuery('');
      }
    }

    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [isOpen]);

  function handleSelect(code) {
    onChange(code);
    setIsOpen(false);
    setQuery('');
  }

  function handleSearchKeyDown(event) {
    if (filteredCurrencies.length === 0) return;

    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setHighlightedIndex((prev) => (prev + 1) % filteredCurrencies.length);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setHighlightedIndex((prev) =>
        prev === 0 ? filteredCurrencies.length - 1 : prev - 1
      );
    } else if (event.key === 'Enter') {
      event.preventDefault();
      const target = filteredCurrencies[highlightedIndex];
      if (target) {
        handleSelect(target.code);
      }
    }
  }

  return (
    <div className="currency-select" ref={containerRef}>
      <label id={labelId} className="field-label">
        {label}
      </label>

      <button
        type="button"
        className={`currency-trigger ${isOpen ? 'is-open' : ''}`}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        aria-labelledby={labelId}
        aria-controls={listboxId}
        disabled={currencies.length === 0}
        onClick={() => setIsOpen((prev) => !prev)}
      >
        <div className="currency-trigger-main">
          <span className="currency-symbol-chip">
            {selectedCurrency?.symbol || selectedCurrency?.code || '—'}
          </span>
          <div className="currency-trigger-text">
            <span className="currency-code">
              {selectedCurrency?.code || 'Loading...'}
              {selectedCurrency?.legacy && <span className="inline-legacy-tag">Legacy</span>}
            </span>
            <span className="currency-name">{selectedCurrency?.name || 'Fetching catalogue'}</span>
          </div>
        </div>
        <span className={`currency-chevron ${isOpen ? 'is-rotated' : ''}`}>
          <ChevronDownIcon />
        </span>
      </button>

      {isOpen && (
        <div className="currency-dropdown" role="dialog" aria-label={`Search ${label} currency`}>
          <div className="currency-search-wrap">
            <SearchIcon />
            <input
              ref={searchInputRef}
              type="text"
              className="currency-search-input"
              placeholder="Search code or currency name..."
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setHighlightedIndex(0);
              }}
              onKeyDown={handleSearchKeyDown}
              aria-label={`Filter ${label} currencies`}
            />
            {query && (
              <button
                type="button"
                className="clear-search-btn"
                onClick={() => {
                  setQuery('');
                  searchInputRef.current?.focus();
                }}
              >
                Clear
              </button>
            )}
          </div>

          {legacyCount > 0 && (
            <div className="currency-filter-bar">
              <label className="legacy-toggle-label">
                <input
                  type="checkbox"
                  checked={showLegacy}
                  onChange={(e) => {
                    setShowLegacy(e.target.checked);
                    setHighlightedIndex(0);
                  }}
                />
                <span>Include legacy currencies ({legacyCount})</span>
              </label>
              <span className="currency-count-label">{filteredCurrencies.length} shown</span>
            </div>
          )}

          <ul id={listboxId} className="currency-list" role="listbox">
            {filteredCurrencies.length === 0 ? (
              <li className="currency-empty">No currencies match &ldquo;{query}&rdquo;</li>
            ) : (
              filteredCurrencies.map((currency, index) => {
                const isSelected = currency.code === value;
                const isOtherSelected = currency.code === disabledCode;
                const isHighlighted = index === highlightedIndex;
                const prevCurrency = index > 0 ? filteredCurrencies[index - 1] : null;
                const showLegacyDivider = currency.legacy && (!prevCurrency || !prevCurrency.legacy);

                return (
                  <li key={currency.code} role="option" aria-selected={isSelected}>
                    {showLegacyDivider && (
                      <div className="dropdown-section-divider">
                        Legacy / Historical-Only Currencies
                      </div>
                    )}
                    <button
                      type="button"
                      className={`currency-option ${isSelected ? 'is-selected' : ''} ${
                        isHighlighted ? 'is-highlighted' : ''
                      }`}
                      onMouseEnter={() => setHighlightedIndex(index)}
                      onClick={() => handleSelect(currency.code)}
                    >
                      <span className="currency-option-symbol">
                        {currency.symbol || currency.code}
                      </span>
                      <span className="currency-option-info">
                        <span className="currency-option-code">{currency.code}</span>
                        <span className="currency-option-name">{currency.name}</span>
                      </span>
                      <span className="currency-option-meta">
                        {currency.legacy && (
                          <span className="currency-tag is-legacy">Legacy</span>
                        )}
                        {!currency.legacy && currency.rateAvailability !== 'LIVE' && (
                          <span className="currency-tag is-historical">No Live Rate</span>
                        )}
                        {isOtherSelected && !isSelected && (
                          <span className="currency-tag">Other</span>
                        )}
                        {isSelected && (
                          <span className="currency-check">
                            <CheckIcon size={15} />
                          </span>
                        )}
                      </span>
                    </button>
                  </li>
                );
              })
            )}
          </ul>
        </div>
      )}
    </div>
  );
}
