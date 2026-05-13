import React, { useEffect, useRef, useMemo } from 'react';
import { useStore } from '../store/useStore';
import { analyzeSMC } from '../utils/smc';
import type { Candle } from '../types';

const COLORS = {
  bull: '#00e87a',
  bear: '#ff4466',
  ema9: '#3b82f6',
  ema21: '#f97316',
  ob_bull: 'rgba(0,232,122,0.12)',
  ob_bear: 'rgba(255,68,102,0.12)',
  fvg_bull: 'rgba(123,94,167,0.15)',
  fvg_bear: 'rgba(255,68,102,0.1)',
  choch: '#00f5c8',
  liq: 'rgba(200,216,240,0.5)',
  grid: 'rgba(26,37,64,0.6)',
  text: '#4a5a7a',
  bg: '#0f1525',
};

function drawChart(
  canvas: HTMLCanvasElement,
  candles: Candle[],
  smc: ReturnType<typeof analyzeSMC>,
  showOB: boolean,
  showFVG: boolean,
  showCHOCH: boolean,
  showLiquidity: boolean,
  showEMA: boolean
) {
  const ctx = canvas.getContext('2d');
  if (!ctx || candles.length < 2) return;

  const W = canvas.width;
  const H = canvas.height;
  const paddingL = 72;
  const paddingR = 16;
  const paddingT = 20;
  const paddingB = 40;
  const chartW = W - paddingL - paddingR;
  const chartH = H - paddingT - paddingB;

  const visible = candles.slice(-120);
  const candleW = chartW / visible.length;
  const bodyW = Math.max(1, candleW * 0.6);

  // Price range
  let minP = Infinity, maxP = -Infinity;
  for (const c of visible) {
    if (c.low < minP) minP = c.low;
    if (c.high > maxP) maxP = c.high;
  }
  // Add padding
  const range = maxP - minP;
  minP -= range * 0.05;
  maxP += range * 0.05;

  const px = (i: number) => paddingL + (i + 0.5) * candleW;
  const py = (price: number) => paddingT + chartH - ((price - minP) / (maxP - minP)) * chartH;

  // Background
  ctx.fillStyle = COLORS.bg;
  ctx.fillRect(0, 0, W, H);

  // Grid
  ctx.strokeStyle = COLORS.grid;
  ctx.lineWidth = 0.5;
  const priceSteps = 6;
  for (let i = 0; i <= priceSteps; i++) {
    const price = minP + (i / priceSteps) * (maxP - minP);
    const y = py(price);
    ctx.beginPath(); ctx.moveTo(paddingL, y); ctx.lineTo(W - paddingR, y); ctx.stroke();
    ctx.fillStyle = COLORS.text;
    ctx.font = '10px monospace';
    ctx.textAlign = 'right';
    const label = price > 1000 ? price.toFixed(0) : price.toFixed(price > 1 ? 4 : 6);
    ctx.fillText(label, paddingL - 4, y + 3);
  }

  // Time labels (bottom)
  ctx.fillStyle = COLORS.text;
  ctx.font = '9px monospace';
  ctx.textAlign = 'center';
  const step = Math.floor(visible.length / 6);
  for (let i = 0; i < visible.length; i += step) {
    const c = visible[i];
    const d = new Date(c.time);
    const label = `${d.getMonth() + 1}/${d.getDate()} ${d.getHours().toString().padStart(2, '0')}:00`;
    ctx.fillText(label, px(i), H - paddingB + 14);
  }

  // ── Order Blocks ──────────────────────────────────────────────────────────
  if (showOB) {
    for (const ob of smc.orderBlocks) {
      const relIdx = visible.findIndex(c => c.time === ob.confirmedAt);
      if (relIdx < 0) continue;
      const x1 = px(relIdx);
      const x2 = W - paddingR;
      const y1 = py(ob.high);
      const y2 = py(ob.low);
      ctx.fillStyle = ob.direction === 'bullish' ? COLORS.ob_bull : COLORS.ob_bear;
      ctx.fillRect(x1, y1, x2 - x1, y2 - y1);
      ctx.strokeStyle = ob.direction === 'bullish' ? '#00e87a44' : '#ff446644';
      ctx.lineWidth = 1;
      ctx.strokeRect(x1, y1, x2 - x1, y2 - y1);
      ctx.fillStyle = ob.direction === 'bullish' ? '#00e87a' : '#ff4466';
      ctx.font = '9px monospace';
      ctx.textAlign = 'left';
      ctx.fillText(`OB ${ob.direction === 'bullish' ? '▲' : '▼'}`, x1 + 2, y1 + 10);
    }
  }

  // ── FVGs ──────────────────────────────────────────────────────────────────
  if (showFVG) {
    for (const fvg of smc.fvgs) {
      const relIdx = visible.findIndex(c => c.time === fvg.confirmedAt);
      if (relIdx < 0) continue;
      const x1 = px(Math.max(0, relIdx - 2));
      const x2 = px(relIdx) + candleW;
      const y1 = py(fvg.high);
      const y2 = py(fvg.low);
      ctx.fillStyle = fvg.direction === 'bullish' ? COLORS.fvg_bull : COLORS.fvg_bear;
      ctx.fillRect(x1, y1, x2 - x1, y2 - y1);
      ctx.fillStyle = '#7b5ea7';
      ctx.font = '9px monospace';
      ctx.textAlign = 'left';
      ctx.fillText('FVG', x1 + 2, y1 + 10);
    }
  }

  // ── CHOCH Lines ───────────────────────────────────────────────────────────
  if (showCHOCH) {
    for (const ch of smc.chochs) {
      const y = py(ch.level);
      ctx.strokeStyle = COLORS.choch;
      ctx.lineWidth = 1;
      ctx.setLineDash([4, 4]);
      ctx.beginPath(); ctx.moveTo(paddingL, y); ctx.lineTo(W - paddingR, y); ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = COLORS.choch;
      ctx.font = 'bold 9px monospace';
      ctx.textAlign = 'right';
      ctx.fillText(`CHoCH ${ch.direction === 'bullish' ? '▲' : '▼'}`, W - paddingR - 2, y - 3);
    }
  }

  // ── Liquidity Levels ──────────────────────────────────────────────────────
  if (showLiquidity) {
    for (const liq of smc.liquidityLevels) {
      const y = py(liq.level);
      ctx.strokeStyle = 'rgba(200,216,240,0.3)';
      ctx.lineWidth = 0.7;
      ctx.setLineDash([2, 6]);
      ctx.beginPath(); ctx.moveTo(paddingL, y); ctx.lineTo(W - paddingR, y); ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = 'rgba(200,216,240,0.6)';
      ctx.font = '8px monospace';
      ctx.textAlign = 'left';
      ctx.fillText(liq.type === 'high' ? '▲ Supply' : '▼ Demand', paddingL + 2, y - 2);
    }
  }

  // ── EMA Lines ────────────────────────────────────────────────────────────
  if (showEMA) {
    const offset = candles.length - visible.length;
    const drawEMA = (emas: number[], color: string, label: string) => {
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.5;
      ctx.setLineDash([]);
      ctx.beginPath();
      let started = false;
      for (let i = 0; i < visible.length; i++) {
        const ema = emas[offset + i];
        if (!ema || isNaN(ema)) continue;
        const x = px(i);
        const y = py(ema);
        if (!started) { ctx.moveTo(x, y); started = true; }
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
      // Label at end
      const lastEma = emas[emas.length - 1];
      if (lastEma && !isNaN(lastEma)) {
        ctx.fillStyle = color;
        ctx.font = 'bold 9px monospace';
        ctx.textAlign = 'left';
        ctx.fillText(label, W - paddingR + 2, py(lastEma) + 4);
      }
    };
    drawEMA(smc.ema9, COLORS.ema9, 'E9');
    drawEMA(smc.ema21, COLORS.ema21, 'E21');
  }

  // ── Candlesticks ──────────────────────────────────────────────────────────
  for (let i = 0; i < visible.length; i++) {
    const c = visible[i];
    const isBull = c.close >= c.open;
    const color = isBull ? COLORS.bull : COLORS.bear;
    const x = px(i);

    // Wick
    ctx.strokeStyle = color;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x, py(c.high));
    ctx.lineTo(x, py(c.low));
    ctx.stroke();

    // Body
    const bodyTop = py(Math.max(c.open, c.close));
    const bodyBot = py(Math.min(c.open, c.close));
    const bodyH = Math.max(1, bodyBot - bodyTop);
    ctx.fillStyle = isBull ? COLORS.bull : COLORS.bear;
    ctx.fillRect(x - bodyW / 2, bodyTop, bodyW, bodyH);
  }

  // ── Last price line ───────────────────────────────────────────────────────
  if (visible.length > 0) {
    const last = visible[visible.length - 1];
    const y = py(last.close);
    ctx.strokeStyle = last.close >= last.open ? COLORS.bull : COLORS.bear;
    ctx.lineWidth = 0.7;
    ctx.setLineDash([3, 3]);
    ctx.beginPath(); ctx.moveTo(paddingL, y); ctx.lineTo(W - paddingR, y); ctx.stroke();
    ctx.setLineDash([]);
    // Price tag
    const priceLabel = last.close > 1000
      ? last.close.toFixed(0)
      : last.close > 1
      ? last.close.toFixed(4)
      : last.close.toFixed(6);
    const tagColor = last.close >= last.open ? COLORS.bull : COLORS.bear;
    ctx.fillStyle = tagColor;
    ctx.fillRect(0, y - 9, paddingL - 2, 18);
    ctx.fillStyle = '#050810';
    ctx.font = 'bold 9px monospace';
    ctx.textAlign = 'right';
    ctx.fillText(priceLabel, paddingL - 4, y + 3);
  }
}

const Chart: React.FC = () => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const { selectedPair, selectedTimeframe, candles, showOB, showFVG, showCHOCH, showLiquidity, showEMA,
    setShowOB, setShowFVG, setShowCHOCH, setShowLiquidity, setShowEMA, setSelectedTimeframe } = useStore();

  const pairCandles = candles[selectedPair]?.[selectedTimeframe] || [];

  const smc = useMemo(() => {
    if (pairCandles.length < 30) return null;
    return analyzeSMC(pairCandles);
  }, [pairCandles]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !smc || pairCandles.length < 2) return;

    const resize = () => {
      canvas.width = canvas.offsetWidth * window.devicePixelRatio;
      canvas.height = canvas.offsetHeight * window.devicePixelRatio;
      const ctx = canvas.getContext('2d');
      if (ctx) ctx.scale(window.devicePixelRatio, window.devicePixelRatio);
      drawChart(canvas, pairCandles, smc, showOB, showFVG, showCHOCH, showLiquidity, showEMA);
    };

    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);
    return () => ro.disconnect();
  }, [pairCandles, smc, showOB, showFVG, showCHOCH, showLiquidity, showEMA]);

  const tf = ['1h', '4h', '1d'] as const;

  return (
    <div style={{ background: 'var(--card)', border: '1px solid var(--border)', borderRadius: 8, padding: 16 }}>
      {/* Controls */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 12, flexWrap: 'wrap' }}>
        <span style={{ fontFamily: 'Syne,sans-serif', fontWeight: 800, fontSize: 13, color: 'var(--text)' }}>
          {selectedPair.replace('USDT', '/USDT').replace('frx', '')}
        </span>
        {/* Timeframe */}
        <div style={{ display: 'flex', gap: 4 }}>
          {tf.map(t => (
            <button key={t} onClick={() => setSelectedTimeframe(t)}
              style={{
                padding: '3px 10px', borderRadius: 4, border: '1px solid',
                borderColor: selectedTimeframe === t ? 'var(--accent)' : 'var(--border)',
                background: selectedTimeframe === t ? 'rgba(0,245,200,0.1)' : 'transparent',
                color: selectedTimeframe === t ? 'var(--accent)' : 'var(--muted)',
                fontFamily: 'Space Mono,monospace', fontSize: 11, cursor: 'pointer',
              }}>{t.toUpperCase()}</button>
          ))}
        </div>
        {/* Overlay toggles */}
        <div style={{ display: 'flex', gap: 6, marginLeft: 'auto', flexWrap: 'wrap' }}>
          {[
            { label: 'OB', val: showOB, set: setShowOB },
            { label: 'FVG', val: showFVG, set: setShowFVG },
            { label: 'CHoCH', val: showCHOCH, set: setShowCHOCH },
            { label: 'Liq', val: showLiquidity, set: setShowLiquidity },
            { label: 'EMA', val: showEMA, set: setShowEMA },
          ].map(({ label, val, set }) => (
            <button key={label} onClick={() => set(!val)}
              style={{
                padding: '2px 8px', borderRadius: 3, border: '1px solid',
                borderColor: val ? 'var(--accent)' : 'var(--border)',
                background: val ? 'rgba(0,245,200,0.08)' : 'transparent',
                color: val ? 'var(--accent)' : 'var(--muted)',
                fontFamily: 'Space Mono,monospace', fontSize: 10, cursor: 'pointer', letterSpacing: '0.1em',
              }}>{label}</button>
          ))}
        </div>
      </div>

      {/* Canvas */}
      <div style={{ width: '100%', height: 380, position: 'relative' }}>
        {pairCandles.length < 5 ? (
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100%', color: 'var(--muted)', fontSize: 12 }}>
            <span>⏳ Loading chart data…</span>
          </div>
        ) : (
          <canvas ref={canvasRef} style={{ width: '100%', height: '100%', display: 'block' }} />
        )}
      </div>

      {/* SMC Summary */}
      {smc && (
        <div style={{ display: 'flex', gap: 16, marginTop: 12, flexWrap: 'wrap' }}>
          {[
            { label: 'OBs', val: smc.orderBlocks.length, color: '#00e87a' },
            { label: 'FVGs', val: smc.fvgs.length, color: '#7b5ea7' },
            { label: 'CHoCHs', val: smc.chochs.length, color: 'var(--accent)' },
            { label: 'Liq Levels', val: smc.liquidityLevels.length, color: 'var(--muted)' },
          ].map(({ label, val, color }) => (
            <div key={label} style={{ fontSize: 10, color: 'var(--muted)', letterSpacing: '0.1em' }}>
              <span style={{ color, fontWeight: 700 }}>{val}</span> {label}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default Chart;
