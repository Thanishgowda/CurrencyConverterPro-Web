import { ArrowRightIcon, StarIcon, TrashIcon } from './Icons.jsx';
import { calculateLiveRate } from '../services/frankfurterApi.js';
import { formatRate } from '../utils/currencyFormat.js';

export default function FavouritesPanel({
  favourites,
  snapshot,
  activeFrom,
  activeTo,
  isCurrentFavourite,
  onSelectPair,
  onToggleCurrent,
  onRemoveFavourite,
}) {
  return (
    <section className="card side-card" aria-label="Favourite Currency Pairs">
      <div className="card-header compact">
        <div>
          <h2 className="card-title-sm">Favourite Pairs</h2>
          <p className="card-subtitle">Quick-access pairs stored in your browser</p>
        </div>
        <button
          type="button"
          className="ghost-action-btn"
          onClick={onToggleCurrent}
          disabled={activeFrom === activeTo}
        >
          <StarIcon filled={isCurrentFavourite} size={14} />
          <span>{isCurrentFavourite ? 'Unpin' : `Pin ${activeFrom}/${activeTo}`}</span>
        </button>
      </div>

      {favourites.length === 0 ? (
        <div className="empty-state">
          <p>No favourite currency pairs pinned yet.</p>
          <span>Use &ldquo;Pin Pair&rdquo; above to save your most-used conversions.</span>
        </div>
      ) : (
        <ul className="favourites-grid">
          {favourites.map((pair) => {
            const rateResult = calculateLiveRate(snapshot, pair.from, pair.to);
            const isSelected = pair.from === activeFrom && pair.to === activeTo;
            return (
              <li
                key={pair.id}
                className={`fav-item ${isSelected ? 'is-active' : ''}`}
              >
                <button
                  type="button"
                  className="fav-select-btn"
                  onClick={() => onSelectPair(pair.from, pair.to)}
                >
                  <div className="fav-pair-row">
                    <span className="pair-code">{pair.from}</span>
                    <ArrowRightIcon />
                    <span className="pair-code">{pair.to}</span>
                  </div>
                  <div className="fav-rate-text">
                    {rateResult.available
                      ? `1 ${pair.from} = ${formatRate(rateResult.rate)} ${pair.to}`
                      : snapshot
                        ? 'Rate unavailable'
                        : 'Loading rate...'}
                  </div>
                </button>
                <button
                  type="button"
                  className="row-delete-btn"
                  onClick={() => onRemoveFavourite(pair.id)}
                  aria-label={`Remove ${pair.from} to ${pair.to} from favourites`}
                  title="Remove favourite"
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
