import React from 'react';
import { useStore } from '../store/useStore';
import { calculateWinRate, calculateProfitFactor, calculateSharpeRatio } from '../utils/metrics';

const PHASES = [
  { num: 'PHASE 01', name: 'Data Ingestion', desc: 'Streaming real-time OHLCV data from Binance and Deriv across multiple timeframes.' },
  { num: 'PHASE 02', name: 'SMC Analysis', desc: 'Detecting Order Blocks, FVGs, CHoCHs, and Liquidity Levels from actual candle data.' },
  { num: 'PHASE 03', name: 'Signal Scoring', desc: 'Confluence scoring across 5 factors: OB + CHoCH + FVG + EMA + Liquidity.' },
  { num: 'PHASE 04', name: 'Performance Eval', desc: 'Continuous evaluation of win rate, profit factor, and Sharpe ratio from closed trades.' },
  { num: 'PHASE 05', name: 'Parameter Tuning', desc: 'Adapting confluence thresholds based on historical performance metrics.' },
];

const QTable: React.FC = () => {
  const { signals, tradeHistory } = useStore();

  const rows = [
    { label: 'Grade A Signals', total: signals.filter(s => s.grade === 'A').length, wins: tradeHistory.filter(t => { const s = signals.find(sg => sg.pair === t.pair && sg.grade === 'A'); return s && t.pnl > 0; }).length },
    { label: 'Grade B Signals', total: signals.filter(s => s.grade === 'B').length, wins: tradeHistory.filter(t => { const s = signals.find(sg => sg.pair === t.pair && sg.grade === 'B'); return s && t.pnl > 0; }).length },
    { label: 'Grade C Signals', total: signals.filter(s => s.grade === 'C').length, wins: tradeHistory.filter(t => t.pnl > 0).length },
  ];

  return (
    <div style={{ overflowX: 'auto' }}>
      <table style={{ borderCollapse: 'collapse', width: '100%', fontSize: 11 }}>
        <thead>
          <tr style={{ borderBottom: '1px solid var(--border)' }}>
            {['Signal Type', 'Total', 'Wins', 'Win Rate', 'Status'].map(h => (
              <th key={h} style={{ padding: '6px 10px', fontSize: 9, letterSpacing: '0.15em', textTransform: 'uppercase', color: 'var(--muted)', textAlign: h === 'Signal Type' ? 'left' : 'center' }}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map(row => {
            const wr = row.total > 0 ? (row.wins / row.total * 100).toFixed(0) : '—';
            const wrNum = row.total > 0 ? row.wins / row.total * 100 : 0;
            return (
              <tr key={row.label} style={{ borderBottom: '1px solid rgba(26,37,64,0.4)' }}>
                <td style={{ padding: '8px 10px', textAlign: 'left', color: 'var(--text)', fontWeight: 700 }}>{row.label}</td>
                <td style={{ padding: '8px 10px', textAlign: 'center', color: 'var(--muted)' }}>{row.total}</td>
                <td style={{ padding: '8px 10px', textAlign: 'center', color: 'var(--bull)' }}>{row.wins}</td>
                <td style={{ padding: '8px 10px', textAlign: 'center', color: row.total > 0 ? (wrNum >= 50 ? 'var(--bull)' : 'var(--bear)') : 'var(--muted)' }}>{wr}{row.total > 0 ? '%' : ''}</td>
                <td style={{ padding: '8px 10px', textAlign: 'center' }}>
                  <span style={{
                    fontSize: 9, padding: '2px 7px', borderRadius: 3,
                    background: row.total > 0 && wrNum >= 50 ? 'rgba(0,232,122,0.15)' : 'rgba(74,90,122,0.2)',
                    color: row.total > 0 && wrNum >= 50 ? 'var(--bull)' : 'var(--muted)',
                  }}>{row.total > 0 ? (wrNum >= 50 ? '✓ EFFECTIVE' : '→ TRACKING') : '○ PENDING'}</span>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
};

const LearningPanel: React.FC = () => {
  const { signals, tradeHistory, optimizationLogs } = useStore();
  const closedTrades = tradeHistory;

  const winRate = calculateWinRate(closedTrades);
  const pf = calculateProfitFactor(closedTrades);
  const sharpe = calculateSharpeRatio(closedTrades);

  const activePhase = signals.length > 0 ? (closedTrades.length > 0 ? 3 : 2) : 1;

  const confluenceStats = {
    ob: signals.filter(s => s.confluence.orderBlock).length,
    choch: signals.filter(s => s.confluence.choch).length,
    fvg: signals.filter(s => s.confluence.fvg).length,
    ema: signals.filter(s => s.confluence.ema).length,
    liq: signals.filter(s => s.confluence.liquidityLevel).length,
  };
  const total = signals.length || 1;

  return (
    <div>
      {/* Learning Phases */}
      <div style={{ display: 'flex', marginBottom: 24, borderRadius: 6, overflow: 'hidden', border: '1px solid var(--border)' }}>
        {PHASES.map((phase, i) => {
          const isDone = i < activePhase;
          const isActive = i === activePhase;
          return (
            <div key={phase.num} style={{
              flex: 1, padding: '14px 12px', position: 'relative', minWidth: 130,
              background: isDone ? 'rgba(0,245,200,0.04)' : isActive ? 'rgba(123,94,167,0.08)' : 'var(--surface)',
              borderRight: i < PHASES.length - 1 ? '1px solid var(--border)' : 'none',
            }}>
              <div style={{ fontSize: 10, color: 'var(--muted)', letterSpacing: '0.2em', marginBottom: 4 }}>{phase.num}</div>
              <div style={{ fontFamily: 'Syne,sans-serif', fontSize: 12, fontWeight: 700, marginBottom: 6, color: isDone ? 'var(--bull)' : isActive ? 'var(--accent2)' : 'var(--muted)' }}>{phase.name}</div>
              <div style={{ fontSize: 10, color: 'var(--muted)', lineHeight: 1.6 }}>{phase.desc}</div>
              <div style={{
                position: 'absolute', top: 10, right: 10, fontSize: 9, letterSpacing: '0.15em',
                padding: '2px 7px', borderRadius: 3,
                background: isDone ? 'rgba(0,232,122,0.15)' : isActive ? 'rgba(123,94,167,0.2)' : 'rgba(74,90,122,0.2)',
                color: isDone ? 'var(--bull)' : isActive ? 'var(--accent2)' : 'var(--muted)',
              }}>
                {isDone ? 'DONE' : isActive ? 'ACTIVE' : 'PENDING'}
              </div>
            </div>
          );
        })}
      </div>

      {/* Performance Metrics */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', gap: 14, marginBottom: 24 }}>
        {[
          { label: 'Win Rate', value: closedTrades.length > 0 ? `${winRate.toFixed(1)}%` : 'Pending', sub: `${closedTrades.filter(t => t.pnl > 0).length} wins / ${closedTrades.length} trades` },
          { label: 'Profit Factor', value: closedTrades.length > 0 ? pf.toFixed(2) : 'Pending', sub: pf >= 1.5 ? 'Excellent' : pf >= 1 ? 'Acceptable' : 'Below threshold' },
          { label: 'Sharpe Ratio', value: closedTrades.length > 1 ? sharpe.toFixed(2) : 'Pending', sub: 'Annualized, risk-adjusted' },
          { label: 'Total Signals', value: String(signals.length), sub: `${signals.filter(s => s.grade === 'A').length}A · ${signals.filter(s => s.grade === 'B').length}B · ${signals.filter(s => s.grade === 'C').length}C` },
          { label: 'Optimization Logs', value: String(optimizationLogs.length), sub: 'Hourly performance reviews' },
          { label: 'Learning Epoch', value: String(optimizationLogs.length), sub: 'Completed evaluation cycles' },
        ].map(s => (
          <div key={s.label} className="stat">
            <div className="stat-label">{s.label}</div>
            <div className="stat-value" style={{ fontSize: 20 }}>{s.value}</div>
            <div className="stat-sub">{s.sub}</div>
          </div>
        ))}
      </div>

      {/* Confluence Factor Usage */}
      <div className="card" style={{ marginBottom: 24 }}>
        <div className="card-title">Confluence Factor Analysis</div>
        {['Order Block', 'CHoCH', 'FVG', 'EMA Alignment', 'Liquidity Level'].map((name, i) => {
          const counts = [confluenceStats.ob, confluenceStats.choch, confluenceStats.fvg, confluenceStats.ema, confluenceStats.liq];
          const count = counts[i];
          const pct = (count / total) * 100;
          return (
            <div key={name} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '8px 0', borderBottom: '1px solid rgba(26,37,64,0.4)' }}>
              <div style={{ width: 140, fontSize: 11, color: 'var(--muted)' }}>{name}</div>
              <div style={{ flex: 1, height: 6, background: 'var(--surface)', borderRadius: 3, overflow: 'hidden' }}>
                <div style={{ height: '100%', width: `${pct}%`, borderRadius: 3, background: 'linear-gradient(90deg, var(--accent), var(--accent2))', transition: 'width 1s ease' }} />
              </div>
              <div style={{ width: 50, textAlign: 'right', fontSize: 12, color: 'var(--text)', fontVariantNumeric: 'tabular-nums' }}>{pct.toFixed(0)}%</div>
              <div style={{ width: 50, textAlign: 'right', fontSize: 11, color: 'var(--muted)' }}>{count} sigs</div>
            </div>
          );
        })}
      </div>

      {/* Q-Table */}
      <div className="card" style={{ marginBottom: 24 }}>
        <div className="card-title">Signal Grade Performance</div>
        <QTable />
      </div>

      {/* Optimization Log */}
      <div className="card">
        <div className="card-title">Optimization Log</div>
        {optimizationLogs.length === 0 ? (
          <div style={{ color: 'var(--muted)', fontSize: 11, padding: '12px 0' }}>
            Logs are generated hourly from real trade metrics. First log will appear after the first evaluation cycle.
          </div>
        ) : (
          <div style={{ maxHeight: 300, overflowY: 'auto' }}>
            {optimizationLogs.map((log, i) => (
              <div key={i} style={{ display: 'flex', gap: 12, padding: '6px 0', borderBottom: '1px solid rgba(26,37,64,0.3)', fontSize: 11 }}>
                <span style={{ color: 'var(--muted)', width: 70, flexShrink: 0, fontVariantNumeric: 'tabular-nums' }}>
                  {new Date(log.timestamp).toLocaleTimeString()}
                </span>
                <span style={{ color: 'var(--accent2)', width: 55, flexShrink: 0, fontWeight: 700 }}>E{log.epoch}</span>
                <span style={{ color: 'var(--text)', flex: 1 }}>{log.action} — {log.metric}</span>
                <span style={{ color: log.status.includes('IMPROVED') ? 'var(--bull)' : 'var(--muted)' }}>{log.status}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export default LearningPanel;
