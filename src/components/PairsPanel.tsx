import React, { useState } from 'react';
import { useStore } from '../store/useStore';
import { formatPrice, formatVolume, calculateATRFromCandles } from '../utils/metrics';
import { detectTrend, calculateEMA } from '../utils/smc';
import { CRYPTO_PAIRS } from '../services/binance';
import { FOREX_PAIRS, SYNTHETIC_PAIRS } from '../services/deriv';

type Category = 'all' | 'crypto' | 'forex' | 'synthetic';

const PairsPanel: React.FC = () => {
  const { tickers, candles, selectedTimeframe, setSelectedPair, setActiveTab } = useStore();
  const [category, setCategory] = useState<Category>('all');
  const [search, setSearch] = useState('');

  const allPairsList = [
    ...CRYPTO_PAIRS.map(s => ({ symbol: s, display: s.replace('USDT', '/USDT'), cat: 'crypto' as Category })),
    ...FOREX_PAIRS.map(p => ({ symbol: p.symbol, display: p.display, cat: 'forex' as Category })),
    ...SYNTHETIC_PAIRS.map(p => ({ symbol: p.symbol, display: p.display, cat: 'synthetic' as Category })),
  ];

  const filtered = allPairsList.filter(p => {
    if (category !== 'all' && p.cat !== category) return false;
    if (search && !p.display.toLowerCase().includes(search.toLowerCase())) return false;
    return true;
  });

  const getTrend = (symbol: string) => {
    const cv = candles[symbol]?.[selectedTimeframe];
    if (!cv || cv.length < 21) return 'NEUTRAL';
    const ema9 = calculateEMA(cv, 9);
    const ema21 = calculateEMA(cv, 21);
    return detectTrend(cv, ema9, ema21);
  };

  const getATR = (symbol: string) => {
    const cv = candles[symbol]?.[selectedTimeframe];
    if (!cv || cv.length < 15) return 0;
    return calculateATRFromCandles(cv, 14);
  };

  const getVolatility = (_symbol: string, atr: number, price: number) => {
    if (price === 0 || atr === 0) return 0;
    return (atr / price) * 100;
  };

  return (
    <div>
      {/* Controls */}
      <div style={{ display: 'flex', gap: 12, marginBottom: 16, flexWrap: 'wrap', alignItems: 'center' }}>
        {/* Category filter */}
        {(['all', 'crypto', 'forex', 'synthetic'] as Category[]).map(cat => (
          <button key={cat} onClick={() => setCategory(cat)} style={{
            padding: '5px 14px', borderRadius: 4, border: '1px solid',
            borderColor: category === cat ? 'var(--accent)' : 'var(--border)',
            background: category === cat ? 'rgba(0,245,200,0.1)' : 'transparent',
            color: category === cat ? 'var(--accent)' : 'var(--muted)',
            fontFamily: 'Space Mono,monospace', fontSize: 10, cursor: 'pointer', textTransform: 'capitalize',
          }}>{cat}</button>
        ))}

        <input
          type="text"
          placeholder="Search pairs…"
          value={search}
          onChange={e => setSearch(e.target.value)}
          style={{
            marginLeft: 'auto', background: 'var(--surface)', border: '1px solid var(--border)',
            borderRadius: 4, padding: '5px 12px', color: 'var(--text)',
            fontFamily: 'Space Mono,monospace', fontSize: 11, outline: 'none', width: 160,
          }}
        />
      </div>

      {/* Table */}
      <div style={{ overflowX: 'auto' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse' }}>
          <thead>
            <tr style={{ borderBottom: '1px solid var(--border)' }}>
              {['Pair', 'Price', '24h Chg', 'Trend', 'ATR', 'Volatility', 'Volume', 'Spread', 'Action'].map(h => (
                <th key={h} style={{ padding: '8px 12px', fontSize: 9, letterSpacing: '0.2em', textTransform: 'uppercase', color: 'var(--muted)', textAlign: 'left', whiteSpace: 'nowrap' }}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {filtered.map(pair => {
              const tk = tickers[pair.symbol];
              const atr = getATR(pair.symbol);
              const vol = tk ? getVolatility(pair.symbol, atr, tk.price) : 0;
              const trend = getTrend(pair.symbol);
              const volPct = Math.min(100, vol * 50);

              return (
                <tr key={pair.symbol} style={{ borderBottom: '1px solid rgba(26,37,64,0.4)' }}
                  onMouseEnter={e => (e.currentTarget.style.background = 'rgba(255,255,255,0.02)')}
                  onMouseLeave={e => (e.currentTarget.style.background = '')}>
                  {/* Pair */}
                  <td style={{ padding: '10px 12px' }}>
                    <div style={{ fontWeight: 700, color: 'var(--text)', fontSize: 12 }}>{pair.display}</div>
                    <div style={{ fontSize: 9, color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: '0.1em' }}>{pair.cat}</div>
                  </td>

                  {/* Price */}
                  <td style={{ padding: '10px 12px', fontVariantNumeric: 'tabular-nums', fontSize: 12, color: 'var(--text)' }}>
                    {tk ? formatPrice(tk.price, pair.symbol) : <span style={{ color: 'var(--muted)' }}>—</span>}
                  </td>

                  {/* 24h Change */}
                  <td style={{ padding: '10px 12px' }}>
                    {tk ? (
                      <span style={{ color: tk.change24h >= 0 ? 'var(--bull)' : 'var(--bear)', fontWeight: 700, fontSize: 12 }}>
                        {tk.change24h >= 0 ? '+' : ''}{tk.change24h.toFixed(2)}%
                      </span>
                    ) : <span style={{ color: 'var(--muted)' }}>—</span>}
                  </td>

                  {/* Trend */}
                  <td style={{ padding: '10px 12px' }}>
                    <span style={{
                      fontSize: 10, fontWeight: 700, padding: '2px 8px', borderRadius: 3,
                      background: trend === 'BULLISH' ? 'rgba(0,232,122,0.12)' : trend === 'BEARISH' ? 'rgba(255,68,102,0.12)' : 'rgba(74,90,122,0.15)',
                      color: trend === 'BULLISH' ? 'var(--bull)' : trend === 'BEARISH' ? 'var(--bear)' : 'var(--muted)',
                    }}>{trend}</span>
                  </td>

                  {/* ATR */}
                  <td style={{ padding: '10px 12px', color: 'var(--muted)', fontSize: 11, fontVariantNumeric: 'tabular-nums' }}>
                    {atr > 0 ? formatPrice(atr, pair.symbol) : '—'}
                  </td>

                  {/* Volatility bar */}
                  <td style={{ padding: '10px 12px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <div style={{ width: 60, height: 5, background: 'var(--surface)', borderRadius: 3, overflow: 'hidden' }}>
                        <div style={{
                          height: '100%', width: `${volPct}%`, borderRadius: 3,
                          background: `linear-gradient(90deg, var(--accent), var(--accent2))`,
                          transition: 'width 0.5s ease',
                        }} />
                      </div>
                      <span style={{ fontSize: 10, color: 'var(--muted)' }}>{vol.toFixed(2)}%</span>
                    </div>
                  </td>

                  {/* Volume */}
                  <td style={{ padding: '10px 12px', color: 'var(--muted)', fontSize: 11, fontVariantNumeric: 'tabular-nums' }}>
                    {tk && tk.volume24h > 0 ? formatVolume(tk.volume24h) : '—'}
                  </td>

                  {/* Spread */}
                  <td style={{ padding: '10px 12px', color: 'var(--muted)', fontSize: 11 }}>
                    {tk && tk.spread > 0 ? `${tk.spreadPct.toFixed(3)}%` : '—'}
                  </td>

                  {/* Action */}
                  <td style={{ padding: '10px 12px' }}>
                    <button onClick={() => { setSelectedPair(pair.symbol); setActiveTab('overview'); }}
                      style={{
                        padding: '3px 10px', borderRadius: 4, border: '1px solid rgba(0,245,200,0.3)',
                        background: 'rgba(0,245,200,0.06)', color: 'var(--accent)',
                        fontFamily: 'Space Mono,monospace', fontSize: 10, cursor: 'pointer',
                      }}>Chart</button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div style={{ marginTop: 12, fontSize: 10, color: 'var(--muted)' }}>
        Showing {filtered.length} pairs · Trend calculated from EMA9/21 on {selectedTimeframe} candles · ATR(14)
      </div>
    </div>
  );
};

export default PairsPanel;
