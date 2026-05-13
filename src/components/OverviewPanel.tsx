import React, { useMemo } from 'react';
import { useStore } from '../store/useStore';
import Chart from './Chart';
import {
  calculateWinRate, calculateProfitFactor, calculateMaxDrawdown,
  calculateSharpeRatio, calculateEquityCurve, formatPrice
} from '../utils/metrics';
import { CRYPTO_PAIRS } from '../services/binance';
import { FOREX_PAIRS } from '../services/deriv';

const Heatmap: React.FC = () => {
  const { tickers } = useStore();
  const allPairs = [
    ...CRYPTO_PAIRS.slice(0, 10).map(s => ({ key: s, label: s.replace('USDT', '') })),
    ...FOREX_PAIRS.slice(0, 7).map(p => ({ key: p.symbol, label: p.display })),
  ];

  const getColor = (chg: number) => {
    if (chg > 3) return '#00e87a';
    if (chg > 1) return '#4adb8a';
    if (chg > 0) return '#2a7a4a';
    if (chg > -1) return '#7a2a3a';
    if (chg > -3) return '#cc3355';
    return '#ff4466';
  };

  const getBg = (chg: number) => {
    if (chg > 3) return 'rgba(0,232,122,0.2)';
    if (chg > 1) return 'rgba(0,232,122,0.1)';
    if (chg > 0) return 'rgba(0,232,122,0.05)';
    if (chg > -1) return 'rgba(255,68,102,0.05)';
    if (chg > -3) return 'rgba(255,68,102,0.1)';
    return 'rgba(255,68,102,0.2)';
  };

  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(110px, 1fr))', gap: 8 }}>
      {allPairs.map(({ key, label }) => {
        const tk = tickers[key];
        const chg = tk?.change24h ?? null;
        return (
          <div key={key} style={{
            background: chg !== null ? getBg(chg) : 'var(--surface)',
            border: '1px solid var(--border)', borderRadius: 6, padding: '10px 8px',
            textAlign: 'center', cursor: 'default',
          }}>
            <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--text)', marginBottom: 4 }}>{label}</div>
            {tk ? (
              <>
                <div style={{ fontSize: 12, color: 'var(--text)', fontVariantNumeric: 'tabular-nums' }}>
                  {formatPrice(tk.price, key)}
                </div>
                <div style={{ fontSize: 11, color: getColor(chg!), fontWeight: 700 }}>
                  {chg! > 0 ? '+' : ''}{chg!.toFixed(2)}%
                </div>
              </>
            ) : (
              <div style={{ fontSize: 10, color: 'var(--muted)' }}>Loading…</div>
            )}
          </div>
        );
      })}
    </div>
  );
};

const EquityCurveCanvas: React.FC<{ data: { time: number; balance: number }[] }> = ({ data }) => {
  const canvasRef = React.useRef<HTMLCanvasElement>(null);

  React.useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || data.length < 2) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = window.devicePixelRatio;
    canvas.width = canvas.offsetWidth * dpr;
    canvas.height = canvas.offsetHeight * dpr;
    ctx.scale(dpr, dpr);

    const W = canvas.offsetWidth;
    const H = canvas.offsetHeight;
    const pad = 8;

    const balances = data.map(d => d.balance);
    const minB = Math.min(...balances);
    const maxB = Math.max(...balances);
    const range = maxB - minB || 1;

    const px = (i: number) => pad + (i / (data.length - 1)) * (W - pad * 2);
    const py = (b: number) => H - pad - ((b - minB) / range) * (H - pad * 2);

    // Gradient fill
    const grad = ctx.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, 'rgba(0,245,200,0.25)');
    grad.addColorStop(1, 'rgba(0,245,200,0.01)');

    ctx.beginPath();
    ctx.moveTo(px(0), py(data[0].balance));
    for (let i = 1; i < data.length; i++) ctx.lineTo(px(i), py(data[i].balance));
    ctx.lineTo(px(data.length - 1), H);
    ctx.lineTo(px(0), H);
    ctx.closePath();
    ctx.fillStyle = grad;
    ctx.fill();

    // Line
    ctx.beginPath();
    ctx.moveTo(px(0), py(data[0].balance));
    for (let i = 1; i < data.length; i++) ctx.lineTo(px(i), py(data[i].balance));
    ctx.strokeStyle = '#00f5c8';
    ctx.lineWidth = 2;
    ctx.stroke();
  }, [data]);

  if (data.length < 2) return (
    <div style={{ height: 100, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--muted)', fontSize: 11 }}>
      Equity curve builds from closed trades
    </div>
  );

  return <canvas ref={canvasRef} style={{ width: '100%', height: 100, display: 'block' }} />;
};

const OverviewPanel: React.FC = () => {
  const { signals, positions, tradeHistory, tickers, startBalance } = useStore();

  const closedTrades = tradeHistory;
  const openPositions = positions.filter(p => p.status === 'OPEN');
  const activeSignals = signals.filter(s => s.status === 'OPEN');

  const winRate = calculateWinRate(closedTrades);
  const pf = calculateProfitFactor(closedTrades);
  const maxDD = calculateMaxDrawdown(closedTrades, startBalance);
  const sharpe = calculateSharpeRatio(closedTrades);
  const totalPnL = closedTrades.reduce((s, t) => s + t.pnl, 0);
  const avgRR = signals.length > 0 ? signals.reduce((s, sg) => s + sg.riskReward, 0) / signals.length : 0;

  const equityCurve = useMemo(
    () => calculateEquityCurve(startBalance, closedTrades),
    [closedTrades, startBalance]
  );

  const todayPnL = closedTrades.filter(t => {
    const d = new Date(t.closedAt);
    const now = new Date();
    return d.toDateString() === now.toDateString();
  }).reduce((s, t) => s + t.pnl, 0);

  // Total portfolio value from open positions
  const floatingPnL = openPositions.reduce((s, p) => s + p.pnl, 0);

  const statCards = [
    { label: 'Win Rate (7d)', value: closedTrades.length > 0 ? `${winRate.toFixed(1)}%` : '—', sub: `${closedTrades.filter(t => t.pnl > 0).length}W / ${closedTrades.filter(t => t.pnl < 0).length}L`, cls: 'bull' },
    { label: 'Avg R:R', value: avgRR > 0 ? avgRR.toFixed(2) : '—', sub: 'risk:reward ratio', cls: '' },
    { label: 'Active Pairs', value: String(Object.keys(tickers).length), sub: 'streaming live', cls: 'warn' },
    { label: 'Open Positions', value: String(openPositions.length), sub: activeSignals.length + ' active signals', cls: '' },
    { label: 'Total P&L', value: closedTrades.length > 0 ? `$${totalPnL.toFixed(2)}` : '—', sub: `Floating: $${floatingPnL.toFixed(2)}`, cls: totalPnL >= 0 ? 'bull' : 'bear' },
    { label: "Today's P&L", value: `$${todayPnL.toFixed(2)}`, sub: new Date().toLocaleDateString(), cls: todayPnL >= 0 ? 'bull' : 'bear' },
    { label: 'Profit Factor', value: closedTrades.length > 0 ? pf.toFixed(2) : '—', sub: '>1.5 is good', cls: pf >= 1.5 ? 'bull' : pf >= 1 ? 'warn' : 'bear' },
    { label: 'Max Drawdown', value: closedTrades.length > 0 ? `${maxDD.toFixed(1)}%` : '—', sub: 'peak-to-trough', cls: maxDD > 10 ? 'bear' : 'warn' },
    { label: 'Sharpe Ratio', value: closedTrades.length > 1 ? sharpe.toFixed(2) : '—', sub: 'annualized', cls: sharpe >= 1 ? 'bull' : '' },
    { label: 'Signals Today', value: String(signals.filter(s => new Date(s.createdAt).toDateString() === new Date().toDateString()).length), sub: 'generated today', cls: 'bull' },
  ];

  return (
    <div>
      {/* KPI Grid */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(180px, 1fr))', gap: 14, marginBottom: 24 }}>
        {statCards.map(s => (
          <div key={s.label} className={`stat ${s.cls}`} style={{ '--accent-line': s.cls === 'bull' ? 'var(--bull)' : s.cls === 'bear' ? 'var(--bear)' : s.cls === 'warn' ? 'var(--warn)' : 'var(--accent)' } as React.CSSProperties}>
            <div className="stat-label">{s.label}</div>
            <div className="stat-value">{s.value}</div>
            <div className="stat-sub">{s.sub}</div>
          </div>
        ))}
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: 16, marginBottom: 24 }}>
        {/* Chart */}
        <Chart />

        {/* Equity + Heatmap */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div className="card">
            <div className="card-title">Equity Curve</div>
            <EquityCurveCanvas data={equityCurve} />
            <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 8, fontSize: 11 }}>
              <span style={{ color: 'var(--muted)' }}>Start: ${startBalance.toLocaleString()}</span>
              <span style={{ color: 'var(--accent)' }}>Now: ${(startBalance + totalPnL).toFixed(2)}</span>
            </div>
          </div>

          <div className="card">
            <div className="card-title">Open Positions</div>
            {openPositions.length === 0 ? (
              <div style={{ color: 'var(--muted)', fontSize: 11, padding: '8px 0' }}>No open positions</div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {openPositions.slice(0, 5).map(pos => (
                  <div key={pos.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 0', borderBottom: '1px solid var(--border)' }}>
                    <div>
                      <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--text)' }}>{pos.pair}</div>
                      <div style={{ fontSize: 10, color: pos.direction === 'LONG' ? 'var(--bull)' : 'var(--bear)' }}>{pos.direction}</div>
                    </div>
                    <div style={{ textAlign: 'right' }}>
                      <div style={{ fontSize: 12, color: pos.pnl >= 0 ? 'var(--bull)' : 'var(--bear)', fontWeight: 700 }}>
                        {pos.pnl >= 0 ? '+' : ''}${pos.pnl.toFixed(2)}
                      </div>
                      <div style={{ fontSize: 10, color: 'var(--muted)' }}>{pos.pnlPercent.toFixed(2)}%</div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Heatmap */}
      <div className="card" style={{ marginBottom: 24 }}>
        <div className="card-title">Market Heatmap (24h Change)</div>
        <Heatmap />
      </div>

      {/* Recent Signals */}
      <div className="card">
        <div className="card-title">Recent Signals</div>
        {signals.length === 0 ? (
          <div style={{ color: 'var(--muted)', fontSize: 11 }}>Analyzing market data… signals will appear when conditions are met.</div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            {signals.slice(0, 5).map(sig => (
              <div key={sig.id} style={{
                display: 'grid', gridTemplateColumns: '100px 60px 1fr 100px 60px',
                gap: 12, padding: '10px 14px', background: 'var(--surface)',
                border: '1px solid var(--border)', borderRadius: 6, fontSize: 12, alignItems: 'center',
              }}>
                <span style={{ fontWeight: 700, color: 'var(--text)' }}>{sig.pair}</span>
                <span style={{
                  fontSize: 11, fontWeight: 700, padding: '2px 6px', borderRadius: 4, textAlign: 'center',
                  background: sig.direction === 'LONG' ? 'rgba(0,232,122,0.15)' : 'rgba(255,68,102,0.15)',
                  color: sig.direction === 'LONG' ? 'var(--bull)' : 'var(--bear)',
                  border: `1px solid ${sig.direction === 'LONG' ? 'rgba(0,232,122,0.3)' : 'rgba(255,68,102,0.3)'}`,
                }}>{sig.direction}</span>
                <span style={{ color: 'var(--muted)', fontSize: 11, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{sig.reason}</span>
                <span style={{ color: 'var(--text)', fontVariantNumeric: 'tabular-nums' }}>
                  {formatPrice(sig.entryPrice, sig.pair)}
                </span>
                <span style={{
                  fontSize: 11, fontWeight: 700, padding: '2px 6px', borderRadius: 3, textAlign: 'center',
                  background: sig.grade === 'A' ? 'rgba(0,245,200,0.15)' : sig.grade === 'B' ? 'rgba(255,187,51,0.15)' : 'rgba(74,90,122,0.2)',
                  color: sig.grade === 'A' ? 'var(--accent)' : sig.grade === 'B' ? 'var(--warn)' : 'var(--muted)',
                }}>{sig.grade}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export default OverviewPanel;
