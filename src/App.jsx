import { useCallback, useEffect, useMemo, useState } from 'react';
import Header from './components/Header.jsx';
import ConverterCard from './components/ConverterCard.jsx';
import FavouritesPanel from './components/FavouritesPanel.jsx';
import HistoryPanel from './components/HistoryPanel.jsx';
import HistoricalPanel from './components/HistoricalPanel.jsx';
import {
  calculateLiveRate,
  fetchMarketData,
  loadCachedRatesSnapshot,
} from './services/frankfurterApi.js';
import { validateAmountInput } from './utils/currencyFormat.js';
import {
  loadFavourites,
  loadHistory,
  loadTheme,
  saveFavourites,
  saveHistory,
  saveTheme,
} from './utils/storage.js';

const MAX_HISTORY_ENTRIES = 50;

export default function App() {
  const [theme, setTheme] = useState(() => loadTheme());
  const [activeTab, setActiveTab] = useState('workspace');
  const [fromCode, setFromCode] = useState('USD');
  const [toCode, setToCode] = useState('EUR');
  const [amountInput, setAmountInput] = useState('1,000');
  const [favourites, setFavourites] = useState(() => loadFavourites());
  const [history, setHistory] = useState(() => loadHistory());
  const [snapshot, setSnapshot] = useState(() => loadCachedRatesSnapshot());
  const [isLoadingRates, setIsLoadingRates] = useState(true);
  const [apiError, setApiError] = useState('');
  const [toastMessage, setToastMessage] = useState('');

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    saveTheme(theme);
  }, [theme]);

  useEffect(() => {
    saveFavourites(favourites);
  }, [favourites]);

  useEffect(() => {
    saveHistory(history);
  }, [history]);

  useEffect(() => {
    if (!toastMessage) return;
    const timer = window.setTimeout(() => setToastMessage(''), 2400);
    return () => window.clearTimeout(timer);
  }, [toastMessage]);

  const syncMarketData = useCallback(async (forceRefresh = false) => {
    setIsLoadingRates(true);
    if (forceRefresh) {
      setApiError('');
    }
    try {
      const data = await fetchMarketData({ baseCode: 'USD', forceRefresh });
      setSnapshot(data);
      setApiError('');
      if (forceRefresh && !data.isCached) {
        setToastMessage(`Rates refreshed (${data.rateDate})`);
      }
    } catch (error) {
      const msg =
        error instanceof Error
          ? error.message
          : 'Unable to fetch currency catalogue and exchange rates.';
      setApiError(msg);
    } finally {
      setIsLoadingRates(false);
    }
  }, []);

  useEffect(() => {
    syncMarketData(false);
  }, [syncMarketData]);

  const currencies = snapshot?.currencies || [];

  const validation = useMemo(() => validateAmountInput(amountInput), [amountInput]);

  const rateResult = useMemo(
    () => calculateLiveRate(snapshot, fromCode, toCode),
    [snapshot, fromCode, toCode]
  );

  const convertedAmount = useMemo(() => {
    if (!validation.valid || !rateResult.available || rateResult.rate === null) {
      return null;
    }
    return validation.numericValue * rateResult.rate;
  }, [validation, rateResult]);

  const activePairId = `${fromCode}-${toCode}`;
  const isCurrentFavourite = useMemo(
    () => favourites.some((item) => item.from === fromCode && item.to === toCode),
    [favourites, fromCode, toCode]
  );

  const rateStatus = useMemo(() => {
    if (isLoadingRates && !snapshot) return 'loading';
    if (apiError && !snapshot) return 'error';
    if (snapshot?.isCached) return 'cached';
    if (snapshot) return 'live';
    return 'error';
  }, [isLoadingRates, snapshot, apiError]);

  function handleSwap() {
    setFromCode(toCode);
    setToCode(fromCode);
  }

  function handleToggleFavourite() {
    if (fromCode === toCode) return;
    setFavourites((prev) => {
      const exists = prev.some((item) => item.from === fromCode && item.to === toCode);
      if (exists) {
        setToastMessage(`Removed ${fromCode}/${toCode} from favourites`);
        return prev.filter((item) => !(item.from === fromCode && item.to === toCode));
      }
      setToastMessage(`Pinned ${fromCode}/${toCode} to favourites`);
      return [{ id: activePairId, from: fromCode, to: toCode }, ...prev];
    });
  }

  function handleRemoveFavourite(id) {
    setFavourites((prev) => prev.filter((item) => item.id !== id));
  }

  function handleSelectPair(nextFrom, nextTo) {
    setFromCode(nextFrom);
    setToCode(nextTo);
    setActiveTab('workspace');
  }

  function handleSaveConversion() {
    if (!validation.valid || !rateResult.available || convertedAmount === null) return;
    const entry = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      timestamp: new Date().toISOString(),
      rateDate: snapshot?.rateDate || null,
      from: fromCode,
      to: toCode,
      amount: validation.numericValue,
      convertedAmount,
      rate: rateResult.rate,
      inverseRate: rateResult.inverseRate,
    };
    setHistory((prev) => [entry, ...prev].slice(0, MAX_HISTORY_ENTRIES));
    setToastMessage(`Saved ${fromCode} → ${toCode} conversion to history`);
  }

  function handleRestoreEntry(entry) {
    setFromCode(entry.from);
    setToCode(entry.to);
    setAmountInput(String(entry.amount));
    setActiveTab('workspace');
  }

  function handleDeleteHistoryEntry(id) {
    setHistory((prev) => prev.filter((item) => item.id !== id));
  }

  function handleClearHistory() {
    setHistory([]);
    setToastMessage('Conversion history cleared');
  }

  return (
    <div className="app-root">
      <div className="bg-ambient" aria-hidden="true" />

      <Header
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        theme={theme}
        onToggleTheme={() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
        favouritesCount={favourites.length}
        historyCount={history.length}
        rateStatus={rateStatus}
        rateDate={snapshot?.rateDate || ''}
        onRefreshRates={() => syncMarketData(true)}
        isRefreshing={isLoadingRates}
      />

      <main className="main-container">
        {activeTab === 'workspace' && (
          <div className="workspace-grid">
            <div className="workspace-primary">
              <ConverterCard
                currencies={currencies}
                snapshot={snapshot}
                fromCode={fromCode}
                toCode={toCode}
                amountInput={amountInput}
                validation={validation}
                rateResult={rateResult}
                convertedAmount={convertedAmount}
                isFavourite={isCurrentFavourite}
                isLoading={isLoadingRates}
                apiError={apiError}
                onRetryFetch={() => syncMarketData(true)}
                onAmountChange={setAmountInput}
                onFromChange={setFromCode}
                onToChange={setToCode}
                onSwap={handleSwap}
                onSaveConversion={handleSaveConversion}
                onToggleFavourite={handleToggleFavourite}
                onOpenHistorical={() => setActiveTab('historical')}
              />
            </div>

            <aside className="workspace-secondary">
              <FavouritesPanel
                favourites={favourites}
                snapshot={snapshot}
                activeFrom={fromCode}
                activeTo={toCode}
                isCurrentFavourite={isCurrentFavourite}
                onSelectPair={handleSelectPair}
                onToggleCurrent={handleToggleFavourite}
                onRemoveFavourite={handleRemoveFavourite}
              />
              <HistoryPanel
                history={history}
                currencies={currencies}
                onRestoreEntry={handleRestoreEntry}
                onDeleteEntry={handleDeleteHistoryEntry}
                onClearHistory={handleClearHistory}
              />
            </aside>
          </div>
        )}

        {activeTab === 'historical' && (
          <div className="focused-view">
            <HistoricalPanel
              currencies={currencies}
              initialFrom={fromCode}
              initialTo={toCode}
              defaultEndDate={snapshot?.rateDate}
            />
          </div>
        )}

        {activeTab === 'favourites' && (
          <div className="focused-view">
            <FavouritesPanel
              favourites={favourites}
              snapshot={snapshot}
              activeFrom={fromCode}
              activeTo={toCode}
              isCurrentFavourite={isCurrentFavourite}
              onSelectPair={handleSelectPair}
              onToggleCurrent={handleToggleFavourite}
              onRemoveFavourite={handleRemoveFavourite}
            />
          </div>
        )}

        {activeTab === 'history' && (
          <div className="focused-view">
            <HistoryPanel
              history={history}
              currencies={currencies}
              onRestoreEntry={handleRestoreEntry}
              onDeleteEntry={handleDeleteHistoryEntry}
              onClearHistory={handleClearHistory}
            />
          </div>
        )}
      </main>

      <footer className="app-footer">
        <div className="footer-inner">
          <span>CurrencyConverterPro Web</span>
          <span>•</span>
          <span>
            Frankfurter API v2 reference rates
            {snapshot?.rateDate ? ` (${snapshot.rateDate})` : ''}
          </span>
        </div>
      </footer>

      {toastMessage && (
        <div className="toast-banner" role="status" aria-live="polite">
          {toastMessage}
        </div>
      )}
    </div>
  );
}
