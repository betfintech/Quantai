import React from 'react';

const NODE = ({ name, desc, highlight, learning }: { name: string; desc: string; highlight?: boolean; learning?: boolean }) => (
  <div style={{
    background: highlight ? 'rgba(0,245,200,0.05)' : learning ? 'rgba(123,94,167,0.06)' : 'var(--surface)',
    border: `1px solid ${highlight ? 'var(--accent)' : learning ? 'var(--accent2)' : 'var(--border)'}`,
    borderRadius: 5, padding: '10px 12px', cursor: 'default', flex: 1,
    transition: 'all 0.2s',
  }}
    onMouseEnter={e => (e.currentTarget.style.transform = 'translateY(-1px)')}
    onMouseLeave={e => (e.currentTarget.style.transform = '')}>
    <div style={{ fontWeight: 700, color: 'var(--text)', marginBottom: 3, fontSize: 11 }}>{name}</div>
    <div style={{ color: 'var(--muted)', lineHeight: 1.5, fontSize: 10 }}>{desc}</div>
  </div>
);

const Arrow = () => (
  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--muted)', fontSize: 18, padding: '0 4px', flexShrink: 0 }}>→</div>
);

const ArchitecturePanel: React.FC = () => {
  return (
    <div>
      <div style={{ marginBottom: 24 }}>
        <div className="card-title" style={{ marginBottom: 16 }}>System Architecture</div>

        {/* Layer 1: Data Ingestion */}
        <div style={{ marginBottom: 16 }}>
          <div style={{ fontSize: 9, color: 'var(--muted)', letterSpacing: '0.2em', textTransform: 'uppercase', marginBottom: 10, borderBottom: '1px solid var(--border)', paddingBottom: 6 }}>
            Layer 1 — Data Ingestion
          </div>
          <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
            <NODE highlight name="Binance WebSocket" desc="Real-time kline streams for 15 crypto pairs. @kline_1h/4h/1d + @ticker" />
            <Arrow />
            <NODE highlight name="Binance REST API" desc="Historical klines on load: 200 candles per pair × 3 timeframes" />
            <Arrow />
            <NODE name="Deriv WebSocket" desc="ticks_history + live tick streams for Forex, Synthetics, Commodities" />
            <Arrow />
            <NODE name="Candle Builder" desc="Converts raw ticks to OHLCV candles, merges with history" />
          </div>
        </div>

        {/* Layer 2: SMC Engine */}
        <div style={{ marginBottom: 16 }}>
          <div style={{ fontSize: 9, color: 'var(--muted)', letterSpacing: '0.2em', textTransform: 'uppercase', marginBottom: 10, borderBottom: '1px solid var(--border)', paddingBottom: 6 }}>
            Layer 2 — SMC Analysis Engine
          </div>
          <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
            <NODE highlight name="Order Block Detector" desc="Finds institutional buy/sell zones from volume reversals in last 80 candles" />
            <Arrow />
            <NODE highlight name="FVG Scanner" desc="Identifies unfilled Fair Value Gaps between candles" />
            <Arrow />
            <NODE highlight name="CHoCH Detector" desc="Detects Change of Character from swing high/low breaks" />
            <Arrow />
            <NODE name="Liquidity Scanner" desc="Maps swing highs/lows as liquidity pools for targeting" />
            <Arrow />
            <NODE name="EMA Calculator" desc="EMA9 + EMA21 for trend direction confirmation" />
          </div>
        </div>

        {/* Layer 3: Signal Generation */}
        <div style={{ marginBottom: 16 }}>
          <div style={{ fontSize: 9, color: 'var(--muted)', letterSpacing: '0.2em', textTransform: 'uppercase', marginBottom: 10, borderBottom: '1px solid var(--border)', paddingBottom: 6 }}>
            Layer 3 — Signal Generation & Scoring
          </div>
          <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
            <NODE highlight name="Confluence Engine" desc="Scores 5 factors: OB + CHoCH + FVG + EMA + Liquidity. Min 2/5 to trigger" />
            <Arrow />
            <NODE name="Grade Classifier" desc="A=4+/5, B=3/5, C=2/5. Grade determines position auto-opening" />
            <Arrow />
            <NODE name="SL/TP Calculator" desc="SL from recent swing extremes + ATR buffer. TP at 1.5R and 2.5R" />
            <Arrow />
            <NODE learning name="Signal Throttle" desc="Max 1 signal per pair per hour to prevent over-trading" />
          </div>
        </div>

        {/* Layer 4: Position & Risk */}
        <div style={{ marginBottom: 16 }}>
          <div style={{ fontSize: 9, color: 'var(--muted)', letterSpacing: '0.2em', textTransform: 'uppercase', marginBottom: 10, borderBottom: '1px solid var(--border)', paddingBottom: 6 }}>
            Layer 4 — Position Management & Risk
          </div>
          <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
            <NODE name="Position Tracker" desc="Auto-opens positions for A/B grade signals. Real P&L from live prices" />
            <Arrow />
            <NODE name="P&L Engine" desc="(currentPrice - entryPrice) × qty for LONG, reversed for SHORT" />
            <Arrow />
            <NODE name="SL/TP Monitor" desc="Continuous check every ticker update. Auto-closes on hit" />
            <Arrow />
            <NODE name="Risk Metrics" desc="Correlation, Volatility (ATR-based), Liquidity (vs 24h vol), Concentration" />
          </div>
        </div>

        {/* Layer 5: Learning */}
        <div style={{ marginBottom: 16 }}>
          <div style={{ fontSize: 9, color: 'var(--muted)', letterSpacing: '0.2em', textTransform: 'uppercase', marginBottom: 10, borderBottom: '1px solid var(--border)', paddingBottom: 6 }}>
            Layer 5 — Self-Learning & Optimization
          </div>
          <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
            <NODE learning name="Trade History" desc="Persistent via localStorage. Survives page reload. Feeds equity curve" />
            <Arrow />
            <NODE learning name="Performance Evaluator" desc="Hourly: Win Rate, Profit Factor, Sharpe Ratio from actual closed trades" />
            <Arrow />
            <NODE learning name="Confluence Weighter" desc="Tracks which factors correlate with winning trades per pair" />
            <Arrow />
            <NODE learning name="Optimization Logger" desc="Logs each evaluation cycle with metrics and status to persistent store" />
          </div>
        </div>

        {/* Layer 6: UI */}
        <div>
          <div style={{ fontSize: 9, color: 'var(--muted)', letterSpacing: '0.2em', textTransform: 'uppercase', marginBottom: 10, borderBottom: '1px solid var(--border)', paddingBottom: 6 }}>
            Layer 6 — User Interface & AI
          </div>
          <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
            <NODE name="Canvas Chart" desc="Real SMC overlays: OB boxes, FVG zones, CHoCH lines, Liquidity levels, EMA lines" />
            <Arrow />
            <NODE name="Signal Feed" desc="Filterable by direction, grade, pair. Shows all confluence factors" />
            <Arrow />
            <NODE highlight name="AI Advisor" desc="OpenRouter API with live context: prices, positions, signals, risk metrics" />
            <Arrow />
            <NODE name="Heatmap" desc="Real-time 24h % change color-coded across all pairs" />
          </div>
        </div>
      </div>

      {/* Tech Stack */}
      <div className="card">
        <div className="card-title">Technology Stack</div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', gap: 12 }}>
          {[
            { cat: 'Frontend', items: 'React 18, TypeScript, Vite, Tailwind CSS' },
            { cat: 'State', items: 'Zustand with localStorage persistence' },
            { cat: 'Charts', items: 'HTML5 Canvas with custom SMC renderer' },
            { cat: 'Data: Crypto', items: 'Binance WebSocket + REST API (public)' },
            { cat: 'Data: Forex', items: 'Deriv WebSocket API (ws.binaryws.com)' },
            { cat: 'Analysis', items: 'Custom SMC Engine: OB, FVG, CHoCH, Liq' },
            { cat: 'AI Chat', items: 'OpenRouter (configurable model)' },
            { cat: 'Signals', items: 'Real confluence: EMA9/21 + SMC patterns' },
            { cat: 'Risk', items: 'ATR-based volatility, correlation, concentration' },
            { cat: 'Performance', items: 'Win Rate, Profit Factor, Sharpe, Max DD' },
          ].map(({ cat, items }) => (
            <div key={cat} style={{ padding: '10px 14px', background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 5 }}>
              <div style={{ fontSize: 9, color: 'var(--accent)', letterSpacing: '0.15em', textTransform: 'uppercase', marginBottom: 4 }}>{cat}</div>
              <div style={{ fontSize: 11, color: 'var(--text)', lineHeight: 1.6 }}>{items}</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

export default ArchitecturePanel;
