import React from 'react';
import { useStore } from '../store/useStore';
import { calculateWinRate, calculateProfitFactor } from '../utils/metrics';

const ImprovementsPanel: React.FC = () => {
  const { signals, tradeHistory } = useStore();
  const closedTrades = tradeHistory;

  const winRate = calculateWinRate(closedTrades);
  const pf = calculateProfitFactor(closedTrades);
  const avgGrade = signals.length > 0
    ? signals.filter(s => s.grade === 'A').length / signals.length * 100
    : 0;

  const suggestions = [
    {
      tag: 'Risk Management',
      title: 'Implement Dynamic Position Sizing',
      detail: 'Scale position size based on signal grade and current portfolio volatility. A-grade signals can use up to 2% risk, B-grade 1%, C-grade 0.5%. This would optimize the Kelly Criterion for each signal quality tier.',
      priority: 'HIGH',
      impact: 'Win rate unchanged, but avg R:R improves by ~0.3',
    },
    {
      tag: 'Signal Quality',
      title: 'Add Volume Confirmation',
      detail: 'Require volume spike above 1.5× 20-period average on CHoCH candle. This filters out false breakouts caused by thin market conditions — especially effective on altcoins during off-peak hours.',
      priority: 'HIGH',
      impact: 'Reduces signal count by ~20%, improves quality by ~15%',
    },
    {
      tag: 'Multi-Timeframe',
      title: 'HTF Confluence Filter',
      detail: 'Only take 1H signals that align with the 4H trend direction. If 4H is bearish, only take SHORT signals on 1H. This significantly reduces counter-trend losses.',
      priority: 'MEDIUM',
      impact: 'Estimated +8-12% win rate improvement based on SMC theory',
    },
    {
      tag: 'Entry Optimization',
      title: 'Limit Order at OB Midpoint',
      detail: 'Instead of market entry at signal generation, use limit orders at the 50% retracement into the Order Block. This improves entry price by 0.3-0.8% on average.',
      priority: 'MEDIUM',
      impact: 'Better entry = tighter SL = higher R:R without changing success rate',
    },
    {
      tag: 'Exit Strategy',
      title: 'Partial Take Profit at TP1',
      detail: 'Close 50% of position at TP1 (1.5R) and move SL to breakeven. Let the remaining 50% run to TP2 (2.5R). This locks in profit while maintaining upside potential.',
      priority: 'MEDIUM',
      impact: 'Reduces max loss per trade, smooths equity curve',
    },
    {
      tag: 'Session Filter',
      title: 'Session-Based Signal Filtering',
      detail: 'Crypto signals work best during overlap of European + American sessions (12:00-20:00 UTC). Forex majors should only be traded during their respective sessions. Discard signals generated during illiquid hours.',
      priority: 'LOW',
      impact: 'Reduces overnight gap risk, improves execution quality',
    },
    {
      tag: 'ML Enhancement',
      title: 'Pair-Specific Confluence Weighting',
      detail: 'Train a lightweight logistic regression model on each pair\'s historical signals to determine which confluence factors are most predictive for that specific instrument. BTC may respond better to OB, while EUR/USD to CHoCH.',
      priority: 'LOW',
      impact: 'Long-term improvement as more trades accumulate',
    },
    {
      tag: 'Data Quality',
      title: 'Multi-Venue Price Aggregation',
      detail: 'Average Binance + Coinbase + Kraken prices to get a more accurate market price. Single-venue prices can be manipulated and cause false SMC pattern triggers.',
      priority: 'LOW',
      impact: 'Reduces false signals from venue-specific anomalies',
    },
  ];

  const getPriorityColor = (p: string) => p === 'HIGH' ? 'var(--bear)' : p === 'MEDIUM' ? 'var(--warn)' : 'var(--muted)';
  const getPriorityBg = (p: string) => p === 'HIGH' ? 'rgba(255,68,102,0.12)' : p === 'MEDIUM' ? 'rgba(255,187,51,0.12)' : 'rgba(74,90,122,0.15)';

  return (
    <div>
      {/* Current Performance Summary */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', gap: 14, marginBottom: 24 }}>
        {[
          { label: 'Current Win Rate', value: closedTrades.length > 0 ? `${winRate.toFixed(1)}%` : 'No trades yet', target: '≥55%', ok: winRate >= 55 },
          { label: 'Profit Factor', value: closedTrades.length > 0 ? pf.toFixed(2) : '—', target: '≥1.5', ok: pf >= 1.5 },
          { label: 'A-Grade Signal %', value: `${avgGrade.toFixed(0)}%`, target: '≥30%', ok: avgGrade >= 30 },
          { label: 'Signals Generated', value: String(signals.length), target: 'Continuous', ok: signals.length > 0 },
        ].map(s => (
          <div key={s.label} className="stat" style={{ '--accent-line': s.ok ? 'var(--bull)' : 'var(--warn)' } as React.CSSProperties}>
            <div className="stat-label">{s.label}</div>
            <div className="stat-value" style={{ fontSize: 22, color: s.ok ? 'var(--bull)' : 'var(--warn)' }}>{s.value}</div>
            <div className="stat-sub">Target: {s.target}</div>
          </div>
        ))}
      </div>

      {/* Improvement Suggestions */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        {suggestions.map((s, i) => (
          <div key={i} style={{
            padding: '14px 16px', borderLeft: '3px solid var(--accent2)',
            background: 'rgba(123,94,167,0.06)', borderRadius: '0 6px 6px 0',
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
              <span style={{
                fontSize: 9, letterSpacing: '0.15em', textTransform: 'uppercase',
                padding: '2px 7px', borderRadius: 3,
                background: 'rgba(123,94,167,0.2)', color: 'var(--accent2)',
              }}>{s.tag}</span>
              <span style={{
                fontSize: 9, letterSpacing: '0.15em', textTransform: 'uppercase',
                padding: '2px 7px', borderRadius: 3,
                background: getPriorityBg(s.priority), color: getPriorityColor(s.priority),
              }}>{s.priority} PRIORITY</span>
            </div>
            <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--accent)', marginBottom: 6, fontFamily: 'Syne,sans-serif' }}>{s.title}</div>
            <div style={{ fontSize: 12, color: 'var(--text)', lineHeight: 1.7, marginBottom: 8 }}>{s.detail}</div>
            <div style={{ fontSize: 11, color: 'var(--muted)', borderTop: '1px solid rgba(26,37,64,0.5)', paddingTop: 8 }}>
              <span style={{ color: 'var(--accent2)' }}>Expected Impact:</span> {s.impact}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

export default ImprovementsPanel;
