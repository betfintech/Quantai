import React, { useMemo } from 'react';
import { useStore } from '../store/useStore';
import { formatPrice } from '../utils/metrics';
import { calculateATR } from '../utils/smc';

const RiskPanel: React.FC = () => {
  const { positions, tickers, candles, tradeHistory, startBalance, selectedTimeframe } = useStore();
  const openPositions = positions.filter(p => p.status === 'OPEN');

  // Real risk metrics from actual positions
  const riskMetrics = useMemo(() => {
    if (openPositions.length === 0) {
      return { correlation: 0, volatility: 0, liquidity: 0, concentration: 0 };
    }

    // Volatility risk: sum of ATR-based risk per position
    let volRisk = 0;
    for (const pos of openPositions) {
      const cv = candles[pos.pair]?.[selectedTimeframe];
      const atr = cv && cv.length > 14 ? calculateATR(cv, 14) : 0;
      const posVal = pos.quantity * pos.currentPrice;
      if (pos.currentPrice > 0 && atr > 0) {
        volRisk += (atr / pos.currentPrice) * posVal;
      }
    }

    // Liquidity risk: position value vs volume
    let liqRisk = 0;
    for (const pos of openPositions) {
      const vol = tickers[pos.pair]?.volume24h || 0;
      const posVal = pos.quantity * pos.currentPrice;
      if (vol > 0) liqRisk += (posVal / vol) * 10000;
    }

    // Concentration risk: single pair exposure
    const totalExposure = openPositions.reduce((s, p) => s + Math.abs(p.quantity * p.currentPrice), 0);
    let concentration = 0;
    if (totalExposure > 0) {
      const maxExposure = Math.max(...openPositions.map(p => Math.abs(p.quantity * p.currentPrice)));
      concentration = (maxExposure / totalExposure) * 100;
    }

    // Simple correlation proxy: count long vs short direction mismatch
    const longs = openPositions.filter(p => p.direction === 'LONG').length;
    const shorts = openPositions.filter(p => p.direction === 'SHORT').length;
    const total = openPositions.length;
    const correlation = total > 0 ? Math.abs(longs - shorts) / total * 100 : 0;

    return {
      correlation: Math.min(100, correlation),
      volatility: Math.min(100, volRisk * 10),
      liquidity: Math.min(100, liqRisk),
      concentration: Math.min(100, concentration),
    };
  }, [openPositions, candles, tickers, selectedTimeframe]);

  const totalPnL = openPositions.reduce((s, p) => s + p.pnl, 0);
  const closedTrades = tradeHistory;
  const totalClosedPnL = closedTrades.reduce((s, t) => s + t.pnl, 0);
  const balance = startBalance + totalClosedPnL + totalPnL;

  return (
    <div>
      {/* Risk Meters */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16, marginBottom: 24 }}>
        <div className="card">
          <div className="card-title">Risk Exposure</div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            {[
              { label: 'Correlation Risk', val: riskMetrics.correlation },
              { label: 'Volatility Risk', val: riskMetrics.volatility },
              { label: 'Liquidity Risk', val: riskMetrics.liquidity },
              { label: 'Concentration', val: riskMetrics.concentration },
            ].map(({ label, val }) => (
              <div key={label} style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11 }}>
                  <span style={{ color: 'var(--text)' }}>{label}</span>
                  <span style={{
                    color: val > 66 ? 'var(--bear)' : val > 33 ? 'var(--warn)' : 'var(--bull)',
                    fontWeight: 700,
                  }}>{val.toFixed(1)}%</span>
                </div>
                <div style={{ height: 8, background: 'var(--surface)', borderRadius: 4, overflow: 'hidden' }}>
                  <div style={{
                    height: '100%', borderRadius: 4, width: `${Math.min(100, val)}%`,
                    background: val > 66
                      ? 'linear-gradient(90deg, var(--bear), #cc0022)'
                      : val > 33
                      ? 'linear-gradient(90deg, var(--warn), #ff8800)'
                      : 'linear-gradient(90deg, var(--bull), #00c060)',
                    transition: 'width 0.8s ease',
                  }} />
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="card">
          <div className="card-title">Portfolio Summary</div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {[
              { label: 'Account Balance', val: `$${balance.toFixed(2)}`, color: 'var(--accent)' },
              { label: 'Start Balance', val: `$${startBalance.toLocaleString()}`, color: 'var(--muted)' },
              { label: 'Closed P&L', val: `${totalClosedPnL >= 0 ? '+' : ''}$${totalClosedPnL.toFixed(2)}`, color: totalClosedPnL >= 0 ? 'var(--bull)' : 'var(--bear)' },
              { label: 'Floating P&L', val: `${totalPnL >= 0 ? '+' : ''}$${totalPnL.toFixed(2)}`, color: totalPnL >= 0 ? 'var(--bull)' : 'var(--bear)' },
              { label: 'Open Positions', val: String(openPositions.length), color: 'var(--text)' },
              { label: 'Closed Trades', val: String(closedTrades.length), color: 'var(--text)' },
              { label: 'Total Exposure', val: `$${openPositions.reduce((s, p) => s + p.quantity * p.currentPrice, 0).toFixed(2)}`, color: 'var(--warn)' },
            ].map(({ label, val, color }) => (
              <div key={label} style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid rgba(26,37,64,0.5)', paddingBottom: 6 }}>
                <span style={{ fontSize: 11, color: 'var(--muted)' }}>{label}</span>
                <span style={{ fontSize: 12, color, fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>{val}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Positions Table */}
      <div className="card" style={{ marginBottom: 24 }}>
        <div className="card-title">Open Positions</div>
        {openPositions.length === 0 ? (
          <div style={{ color: 'var(--muted)', fontSize: 11, padding: '12px 0' }}>
            No open positions. Signals with grade A/B will automatically open positions.
          </div>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 11 }}>
              <thead>
                <tr style={{ borderBottom: '1px solid var(--border)' }}>
                  {['Pair', 'Dir', 'Entry', 'Current', 'SL', 'TP1', 'P&L', 'P&L%', 'Opened'].map(h => (
                    <th key={h} style={{ padding: '6px 10px', fontSize: 9, letterSpacing: '0.15em', textTransform: 'uppercase', color: 'var(--muted)', textAlign: 'left' }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {openPositions.map(pos => (
                  <tr key={pos.id} style={{ borderBottom: '1px solid rgba(26,37,64,0.4)' }}>
                    <td style={{ padding: '9px 10px', fontWeight: 700, color: 'var(--text)' }}>{pos.pair.replace('USDT', '')}</td>
                    <td style={{ padding: '9px 10px', color: pos.direction === 'LONG' ? 'var(--bull)' : 'var(--bear)', fontWeight: 700 }}>{pos.direction}</td>
                    <td style={{ padding: '9px 10px', color: 'var(--muted)', fontVariantNumeric: 'tabular-nums' }}>{formatPrice(pos.entryPrice, pos.pair)}</td>
                    <td style={{ padding: '9px 10px', color: 'var(--text)', fontVariantNumeric: 'tabular-nums' }}>{formatPrice(pos.currentPrice, pos.pair)}</td>
                    <td style={{ padding: '9px 10px', color: 'var(--bear)', fontVariantNumeric: 'tabular-nums' }}>{formatPrice(pos.stopLoss, pos.pair)}</td>
                    <td style={{ padding: '9px 10px', color: 'var(--bull)', fontVariantNumeric: 'tabular-nums' }}>{formatPrice(pos.takeProfit1, pos.pair)}</td>
                    <td style={{ padding: '9px 10px', color: pos.pnl >= 0 ? 'var(--bull)' : 'var(--bear)', fontWeight: 700 }}>
                      {pos.pnl >= 0 ? '+' : ''}${pos.pnl.toFixed(2)}
                    </td>
                    <td style={{ padding: '9px 10px', color: pos.pnlPercent >= 0 ? 'var(--bull)' : 'var(--bear)' }}>
                      {pos.pnlPercent >= 0 ? '+' : ''}{pos.pnlPercent.toFixed(2)}%
                    </td>
                    <td style={{ padding: '9px 10px', color: 'var(--muted)', fontSize: 10 }}>
                      {new Date(pos.openedAt).toLocaleTimeString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Trade History */}
      <div className="card">
        <div className="card-title">Trade History</div>
        {closedTrades.length === 0 ? (
          <div style={{ color: 'var(--muted)', fontSize: 11, padding: '12px 0' }}>No closed trades yet.</div>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 11 }}>
              <thead>
                <tr style={{ borderBottom: '1px solid var(--border)' }}>
                  {['Pair', 'Dir', 'Entry', 'Exit', 'P&L', 'Reason', 'Closed'].map(h => (
                    <th key={h} style={{ padding: '6px 10px', fontSize: 9, letterSpacing: '0.15em', textTransform: 'uppercase', color: 'var(--muted)', textAlign: 'left' }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {[...closedTrades].reverse().map(t => (
                  <tr key={t.id} style={{ borderBottom: '1px solid rgba(26,37,64,0.4)' }}>
                    <td style={{ padding: '9px 10px', fontWeight: 700, color: 'var(--text)' }}>{t.pair.replace('USDT', '')}</td>
                    <td style={{ padding: '9px 10px', color: t.direction === 'LONG' ? 'var(--bull)' : 'var(--bear)' }}>{t.direction}</td>
                    <td style={{ padding: '9px 10px', color: 'var(--muted)', fontVariantNumeric: 'tabular-nums' }}>{formatPrice(t.entryPrice, t.pair)}</td>
                    <td style={{ padding: '9px 10px', color: 'var(--text)', fontVariantNumeric: 'tabular-nums' }}>{formatPrice(t.exitPrice, t.pair)}</td>
                    <td style={{ padding: '9px 10px', color: t.pnl >= 0 ? 'var(--bull)' : 'var(--bear)', fontWeight: 700 }}>
                      {t.pnl >= 0 ? '+' : ''}${t.pnl.toFixed(2)}
                    </td>
                    <td style={{ padding: '9px 10px', color: 'var(--muted)', fontSize: 10 }}>{t.exitReason}</td>
                    <td style={{ padding: '9px 10px', color: 'var(--muted)', fontSize: 10 }}>
                      {new Date(t.closedAt).toLocaleDateString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};

export default RiskPanel;
