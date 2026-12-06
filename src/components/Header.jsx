import { BrandLogoIcon, MoonIcon, RefreshIcon, SunIcon } from './Icons.jsx';

const NAV_ITEMS = [
  { id: 'workspace', label: 'Workspace' },
  { id: 'historical', label: 'Historical' },
  { id: 'favourites', label: 'Favourites' },
  { id: 'history', label: 'History' },
];

export default function Header({
  activeTab,
  onSelectTab,
  theme,
  onToggleTheme,
  favouritesCount,
  historyCount,
  rateStatus,
  rateDate,
  onRefreshRates,
  isRefreshing,
}) {
  const statusLabel =
    rateStatus === 'loading'
      ? 'Syncing API...'
      : rateStatus === 'live'
        ? `Live${rateDate ? ` • ${rateDate}` : ''}`
        : rateStatus === 'cached'
          ? `Cached${rateDate ? ` • ${rateDate}` : ''}`
          : 'API Unavailable';

  const statusClass =
    rateStatus === 'live'
      ? 'is-live'
      : rateStatus === 'cached'
        ? 'is-cached'
        : rateStatus === 'loading'
          ? 'is-loading'
          : 'is-error';

  return (
    <header className="top-header">
      <div className="header-inner">
        <div className="brand-block">
          <BrandLogoIcon size={34} />
          <div>
            <div className="brand-title-row">
              <span className="brand-title">CurrencyConverterPro</span>
              <span className="brand-pill">WEB</span>
            </div>
            <p className="brand-subtitle">Powered by Frankfurter API v2</p>
          </div>
        </div>

        <nav className="header-nav" aria-label="Primary navigation">
          {NAV_ITEMS.map((item) => {
            const count =
              item.id === 'favourites'
                ? favouritesCount
                : item.id === 'history'
                  ? historyCount
                  : null;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                className={`nav-pill ${isActive ? 'is-active' : ''}`}
                onClick={() => onSelectTab(item.id)}
                aria-current={isActive ? 'page' : undefined}
              >
                <span>{item.label}</span>
                {count !== null && <span className="nav-count">{count}</span>}
              </button>
            );
          })}
        </nav>

        <div className="header-actions">
          <span
            className={`rate-source-badge ${statusClass}`}
            title="Frankfurter API v2 rate freshness and effective reference date"
          >
            <span className="status-dot" />
            {statusLabel}
          </span>

          <button
            type="button"
            className="theme-toggle-btn"
            onClick={onRefreshRates}
            disabled={isRefreshing}
            aria-label="Refresh exchange rates"
            title="Refresh latest catalogue and rates from Frankfurter API v2"
          >
            <RefreshIcon size={15} spinning={isRefreshing} />
            <span className="theme-toggle-label">Refresh</span>
          </button>

          <button
            type="button"
            className="theme-toggle-btn"
            onClick={onToggleTheme}
            aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
            title={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
          >
            {theme === 'dark' ? <SunIcon /> : <MoonIcon />}
            <span className="theme-toggle-label">{theme === 'dark' ? 'Light' : 'Dark'}</span>
          </button>
        </div>
      </div>
    </header>
  );
}
