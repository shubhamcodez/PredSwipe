import React from 'react';
import { ArrowUpRight } from 'lucide-react';
import { CATEGORY_VISUALS, PREDSWIPE_CATEGORY_ORDER } from '../data/logoRegistry';
import { buildCategorySummaries } from '../data/curatedMarkets';
import { deriveMarketPrices } from '../utils/marketMath';

export default function CategorySelection({
  onCategorySelect,
  liveMarkets = [],
  activeCategory = 'trending',
}) {
  const summaries = React.useMemo(
    () => buildCategorySummaries(liveMarkets),
    [liveMarkets]
  );

  const handleSelect = (catId) => {
    const visual = CATEGORY_VISUALS[catId] || CATEGORY_VISUALS.trending;
    if (onCategorySelect) {
      onCategorySelect({
        id: catId,
        name: visual.name,
        description: visual.subtitle,
      });
    }
  };

  return (
    <section aria-label="Prediction market categories" style={{ maxWidth: 1080, width: '100%', margin: '0 auto' }}>
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'flex-end',
          justifyContent: 'space-between',
          gap: 12,
          marginBottom: 20,
        }}
      >
        <div>
          <h1 className="font-display" style={{ fontSize: 'clamp(1.4rem, 2.4vw, 1.75rem)', fontWeight: 650 }}>
            Market Sectors
          </h1>
          <p style={{ color: 'var(--text-secondary)', fontSize: 13.5, marginTop: 4 }}>
            Select a sector to load its swipe deck from live Kalshi Trade API v2 contracts.
          </p>
        </div>

        <div
          className="tabular-nums"
          style={{
            padding: '6px 12px',
            borderRadius: 999,
            background: '#121215',
            border: '1px solid var(--border-hairline)',
            fontSize: 12,
            color: 'var(--text-secondary)',
          }}
        >
          {summaries.trending?.totalCount || 44} Active Contracts
        </div>
      </div>

      <div className="ps-cat-grid">
        {PREDSWIPE_CATEGORY_ORDER.map((catId) => {
          const visual = CATEGORY_VISUALS[catId];
          if (!visual) return null;
          const summary = summaries[catId] || { liveCount: 0, totalCount: 4, featuredMarket: null };
          const featured = summary.featuredMarket;
          const featuredPrices = featured ? deriveMarketPrices(featured) : null;
          const isSelected = activeCategory === catId;

          return (
            <button
              key={catId}
              type="button"
              className="ps-cat-tile"
              data-testid={`category-tile-${catId}`}
              onClick={() => handleSelect(catId)}
              style={{
                borderColor: isSelected ? '#fafafa' : undefined,
              }}
            >
              {/* Top Row: Clean Emblem + Brand Cluster + Count */}
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  width: '100%',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <div
                    style={{
                      width: 42,
                      height: 42,
                      borderRadius: 11,
                      padding: 8,
                      background: '#18181d',
                      border: '1px solid var(--border-hairline)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <img
                      src={visual.heroSrc}
                      alt={visual.name}
                      style={{ width: '100%', height: '100%', objectFit: 'contain' }}
                    />
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center' }}>
                    {visual.heroLogos.slice(0, 4).map((logo, idx) => (
                      <div
                        key={logo.key}
                        style={{
                          width: 22,
                          height: 22,
                          borderRadius: '50%',
                          padding: 3,
                          marginLeft: idx === 0 ? 0 : -5,
                          background: '#111114',
                          border: '1px solid rgba(255,255,255,0.12)',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                        }}
                      >
                        <img
                          src={logo.src}
                          alt={logo.label}
                          style={{ width: '100%', height: '100%', objectFit: 'contain' }}
                        />
                      </div>
                    ))}
                  </div>
                </div>

                <span
                  className="tabular-nums"
                  style={{
                    fontSize: 11,
                    fontWeight: 500,
                    padding: '3px 8px',
                    borderRadius: 999,
                    background: 'rgba(255, 255, 255, 0.04)',
                    color: 'var(--text-secondary)',
                    border: '1px solid var(--border-hairline)',
                  }}
                >
                  {summary.liveCount > 0 ? `${summary.liveCount} live` : `${summary.totalCount} mkts`}
                </span>
              </div>

              {/* Title & Description */}
              <div>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <h3 className="font-display" style={{ fontSize: 16.5, fontWeight: 600 }}>
                    {visual.name}
                  </h3>
                  <ArrowUpRight size={15} style={{ color: 'var(--text-muted)' }} />
                </div>
                <p style={{ fontSize: 12.5, color: 'var(--text-secondary)', marginTop: 3 }}>
                  {visual.subtitle}
                </p>
              </div>

              {/* Featured Market Preview */}
              {featured && featuredPrices && (
                <div
                  style={{
                    width: '100%',
                    padding: '8px 10px',
                    borderRadius: 9,
                    background: '#0d0d10',
                    border: '1px solid rgba(255,255,255,0.05)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 10,
                    fontSize: 11.5,
                  }}
                >
                  <span
                    style={{
                      color: 'var(--text-secondary)',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {featured.title || featured.question}
                  </span>
                  <span
                    className="tabular-nums"
                    style={{
                      flexShrink: 0,
                      fontWeight: 600,
                      color: 'var(--text-primary)',
                    }}
                  >
                    {featuredPrices.yesAsk}¢
                  </span>
                </div>
              )}
            </button>
          );
        })}
      </div>
    </section>
  );
}
