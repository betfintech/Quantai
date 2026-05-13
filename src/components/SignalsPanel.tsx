import React from 'react';
import { useStore } from '../store/useStore';
import { formatPrice } from '../utils/metrics';

const SignalsPanel: React.FC = () => {
  const {
    signals, signalFilterDir, signalFilterGrade, signalFilterPair,
    setSignalFilterDir, setSignalFilterGrade, setSignalFilterPair,
  } = useStore();

  const allPairs = Array.from(new Set(signals.map(s => s.pair)));

  const filtered = signals.filter(s => {
    if (signalFilterDir !== 'ALL' && s.direction !== signalFilterDir) return false;
    if (signalFilterGrade !== 'ALL' && s.grade !== signalFilterGrade) return false;
    if (signalFilterPair !== 'ALL' && s.pair !== signalFilterPair) return false;
    return true;
  });

  const timeAgo = (ts: number) => {
    const diff = (Date.now() - ts) / 1000;
    if (diff < 60) return `${Math.floor(diff)}s`;
    if (diff < 3600) return `${Math.floor(diff / 60)}m`;
    if (diff < 86400) return `${Math.floor(diff / 3600)}h`;
    return `${Math.floor(diff / 86400)}d`;
  };

  return (
    <div>
      {/* Filters */}
      <div style={{ display: 'flex', gap: 12, marginBottom: 16, flexWrap: 'wrap', alignItems: 'center' }}>
        <span style={{ fontSize: 10, color: 'var(--muted)', letterSpacing: '0.2em', textTransform: 'uppercase' }}>Filter:</span>

        {/* Direction */}
        <div style={{ display: 'flex', gap: 4 }}>
          {(['ALL', 'LONG', 'SHORT'] as const).map(d => (
            <button key={d} onClick={() => setSignalFilterDir(d)} style={{
              padding: '4px 10px', borderRadius: 4, border: '1px solid',
              borderColor: signalFilterDir === d ? 'var(--accent)' : 'var(--border)',
              background: signalFilterDir === d ? 'rgba(0,245,200,0.1)' : 'transparent',
              color: signalFilterDir === d ? 'var(--accent)' : 'var(--muted)',
              fontFamily: 'Space Mono,monospace', fontSize: 10, cursor: 'pointer',
            }}>{d}</button>
          ))}
        </div>

        {/* Grade */}
        <div style={{ display: 'flex', gap: 4 }}>
          {(['ALL', 'A', 'B', 'C'] as const).map(g => (
            <button key={g} onClick={() => setSignalFilterGrade(g)} style={{
              padding: '4px 10px', borderRadius: 4, border: '1px solid',
              borderColor: signalFilterGrade === g ? 'var(--accent)' : 'var(--border)',
              background: signalFilterGrade === g ? 'rgba(0,245,200,0.1)' : 'transparent',
              color: signalFilterGrade === g ? 'var(--accent)' : 'var(--muted)',
              fontFamily: 'Space Mono,monospace', fontSize: 10, cursor: 'pointer',
            }}>{g === 'ALL' ? 'All Grades' : `Grade ${g}`}</button>
          ))}
        </div>

        {/* Pair */}
        <select
          value={signalFilterPair}
          onChange={e => setSignalFilterPair(e.target.value)}
          style={{
            background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 4,
            color: 'var(--text)', padding: '4px 10px', fontFamily: 'Space Mono,monospace', fontSize: 10, cursor: 'pointer',
          }}
        >
          <option value="ALL">All Pairs</option>
          {allPairs.map(p => <option key={p} value={p}>{p}</option>)}
        </select>

        <span style={{ marginLeft: 'auto', fontSize: 11, color: 'var(--muted)' }}>
          {filtered.length} / {signals.length} signals
        </span>
      </div>

      {/* Header */}
      <div style={{
        display: 'grid', gridTemplateColumns: '100px 60px 1fr 110px 90px 90px 55px 55px',
        gap: 10, padding: '6px 14px',
        fontSize: 9, letterSpacing: '0.2em', textTransform: 'uppercase', color: 'var(--muted)',
        borderBottom: '1px solid var(--border)', marginBottom: 8,
      }}>
        <span>Pair</span><span>Dir</span><span>Reason</span>
        <span>Entry</span><span>SL</span><span>TP1</span><span>Grade</span><span>Age</span>
      </div>

      {/* Signal Rows */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6, maxHeight: 600, overflowY: 'auto' }}>
        {filtered.length === 0 ? (
          <div style={{ color: 'var(--muted)', fontSize: 11, padding: '20px 14px' }}>
            {signals.length === 0
              ? '⏳ Waiting for signal conditions (CHOCH + OB + EMA confluence)…'
              : 'No signals match current filters'}
          </div>
        ) : (
          filtered.map(sig => (
            <div key={sig.id} style={{
              display: 'grid', gridTemplateColumns: '100px 60px 1fr 110px 90px 90px 55px 55px',
              gap: 10, padding: '11px 14px',
              background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 6,
              fontSize: 12, alignItems: 'center',
              borderLeft: `3px solid ${sig.grade === 'A' ? 'var(--accent)' : sig.grade === 'B' ? 'var(--warn)' : 'var(--border)'}`,
            }}>
              {/* Pair */}
              <span style={{ fontWeight: 700, color: 'var(--text)', fontSize: 13 }}>
                {sig.pair.replace('USDT', '').replace('frx', '')}
                <span style={{ fontWeight: 400, fontSize: 9, color: 'var(--muted)', display: 'block' }}>{sig.timeframe}</span>
              </span>

              {/* Direction */}
              <span style={{
                fontSize: 11, fontWeight: 700, padding: '3px 6px', borderRadius: 4, textAlign: 'center',
                background: sig.direction === 'LONG' ? 'rgba(0,232,122,0.15)' : 'rgba(255,68,102,0.15)',
                color: sig.direction === 'LONG' ? 'var(--bull)' : 'var(--bear)',
                border: `1px solid ${sig.direction === 'LONG' ? 'rgba(0,232,122,0.3)' : 'rgba(255,68,102,0.3)'}`,
              }}>{sig.direction}</span>

              {/* Reason */}
              <span style={{ color: 'var(--muted)', fontSize: 11, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {sig.reason}
                <span style={{ display: 'block', fontSize: 9, color: 'var(--muted)', opacity: 0.7 }}>
                  Confluence: {sig.confluenceCount}/5
                  {sig.confluence.orderBlock ? ' · OB' : ''}
                  {sig.confluence.choch ? ' · CHoCH' : ''}
                  {sig.confluence.fvg ? ' · FVG' : ''}
                  {sig.confluence.ema ? ' · EMA' : ''}
                  {sig.confluence.liquidityLevel ? ' · Liq' : ''}
                </span>
              </span>

              {/* Entry */}
              <span style={{ fontVariantNumeric: 'tabular-nums', color: 'var(--text)', fontSize: 11 }}>
                {formatPrice(sig.entryPrice, sig.pair)}
              </span>

              {/* SL */}
              <span style={{ fontVariantNumeric: 'tabular-nums', color: 'var(--bear)', fontSize: 11 }}>
                {formatPrice(sig.stopLoss, sig.pair)}
              </span>

              {/* TP1 */}
              <span style={{ fontVariantNumeric: 'tabular-nums', color: 'var(--bull)', fontSize: 11 }}>
                {formatPrice(sig.takeProfit1, sig.pair)}
              </span>

              {/* Grade */}
              <span style={{
                fontSize: 11, fontWeight: 700, padding: '2px 6px', borderRadius: 3, textAlign: 'center',
                background: sig.grade === 'A' ? 'rgba(0,245,200,0.15)' : sig.grade === 'B' ? 'rgba(255,187,51,0.15)' : 'rgba(74,90,122,0.2)',
                color: sig.grade === 'A' ? 'var(--accent)' : sig.grade === 'B' ? 'var(--warn)' : 'var(--muted)',
              }}>{sig.grade}</span>

              {/* Age */}
              <span style={{ color: 'var(--muted)', fontSize: 10, textAlign: 'right' }}>
                {timeAgo(sig.createdAt)}
                <span style={{ display: 'block', fontSize: 9, color: sig.status === 'OPEN' ? 'var(--bull)' : sig.status === 'CLOSED' ? 'var(--muted)' : 'var(--bear)' }}>
                  {sig.status}
                </span>
              </span>
            </div>
          ))
        )}
      </div>
    </div>
  );
};

export default SignalsPanel;
