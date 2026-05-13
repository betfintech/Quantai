import type { Candle, OrderBlock, FVG, CHOCH, LiquidityLevel, SMCLevels } from '../types';

// ── EMA Calculation ──────────────────────────────────────────────────────────
export function calculateEMA(candles: Candle[], period: number): number[] {
  if (candles.length < period) return [];
  const k = 2 / (period + 1);
  const result: number[] = [];
  let ema = candles.slice(0, period).reduce((s, c) => s + c.close, 0) / period;
  for (let i = 0; i < period - 1; i++) result.push(NaN);
  result.push(ema);
  for (let i = period; i < candles.length; i++) {
    ema = candles[i].close * k + ema * (1 - k);
    result.push(ema);
  }
  return result;
}

// ── ATR Calculation ──────────────────────────────────────────────────────────
export function calculateATR(candles: Candle[], period = 14): number {
  if (candles.length < period + 1) return 0;
  const trs: number[] = [];
  for (let i = 1; i < candles.length; i++) {
    const prev = candles[i - 1];
    const cur = candles[i];
    trs.push(Math.max(
      cur.high - cur.low,
      Math.abs(cur.high - prev.close),
      Math.abs(cur.low - prev.close)
    ));
  }
  return trs.slice(-period).reduce((s, v) => s + v, 0) / period;
}

// ── Swing Highs / Lows ───────────────────────────────────────────────────────
function findSwingHighs(candles: Candle[], lookback = 5): number[] {
  const swings: number[] = [];
  for (let i = lookback; i < candles.length - lookback; i++) {
    const high = candles[i].high;
    let isSwing = true;
    for (let j = i - lookback; j <= i + lookback; j++) {
      if (j !== i && candles[j].high >= high) { isSwing = false; break; }
    }
    if (isSwing) swings.push(i);
  }
  return swings;
}

function findSwingLows(candles: Candle[], lookback = 5): number[] {
  const swings: number[] = [];
  for (let i = lookback; i < candles.length - lookback; i++) {
    const low = candles[i].low;
    let isSwing = true;
    for (let j = i - lookback; j <= i + lookback; j++) {
      if (j !== i && candles[j].low <= low) { isSwing = false; break; }
    }
    if (isSwing) swings.push(i);
  }
  return swings;
}

// ── Order Block Detection ─────────────────────────────────────────────────────
export function detectOrderBlocks(candles: Candle[], lookback = 80): OrderBlock[] {
  const obs: OrderBlock[] = [];
  const start = Math.max(0, candles.length - lookback);

  for (let i = start + 2; i < candles.length - 2; i++) {
    const c = candles[i];
    const next = candles[i + 1];
    const next2 = candles[i + 2];

    // Bullish OB: bearish candle followed by strong bullish move
    if (c.close < c.open) {
      const bull1 = next.close > next.open;
      const bull2 = next2.close > next2.open;
      const momentum = (next2.close - c.open) / c.open;
      if (bull1 && bull2 && momentum > 0.003) {
        obs.push({
          index: i,
          level: c.low,
          direction: 'bullish',
          high: c.open,
          low: c.low,
          confirmedAt: c.time,
        });
      }
    }

    // Bearish OB: bullish candle followed by strong bearish move
    if (c.close > c.open) {
      const bear1 = next.close < next.open;
      const bear2 = next2.close < next2.open;
      const momentum = (c.open - next2.close) / c.open;
      if (bear1 && bear2 && momentum > 0.003) {
        obs.push({
          index: i,
          level: c.high,
          direction: 'bearish',
          high: c.high,
          low: c.close,
          confirmedAt: c.time,
        });
      }
    }

    // Avoid duplicates — keep at most one per 5 candles
    if (obs.length >= 2) {
      const last = obs[obs.length - 1];
      const prev2 = obs[obs.length - 2];
      if (last.index - prev2.index < 3) obs.splice(obs.length - 2, 1);
    }
  }

  return obs.slice(-8);
}

// ── FVG Detection ─────────────────────────────────────────────────────────────
export function detectFVGs(candles: Candle[], lookback = 80): FVG[] {
  const fvgs: FVG[] = [];
  const start = Math.max(1, candles.length - lookback);

  for (let i = start + 1; i < candles.length; i++) {
    const prev = candles[i - 2];
    const cur = candles[i];

    // Bullish FVG: cur.low > prev.high (gap up)
    if (cur.low > prev.high) {
      fvgs.push({
        index: i,
        high: cur.low,
        low: prev.high,
        direction: 'bullish',
        confirmedAt: cur.time,
        filled: false,
      });
    }

    // Bearish FVG: cur.high < prev.low (gap down)
    if (cur.high < prev.low) {
      fvgs.push({
        index: i,
        high: prev.low,
        low: cur.high,
        direction: 'bearish',
        confirmedAt: cur.time,
        filled: false,
      });
    }
  }

  // Mark filled FVGs
  for (const fvg of fvgs) {
    for (let i = fvg.index + 1; i < candles.length; i++) {
      const c = candles[i];
      if (fvg.direction === 'bullish' && c.low <= fvg.low) { fvg.filled = true; break; }
      if (fvg.direction === 'bearish' && c.high >= fvg.high) { fvg.filled = true; break; }
    }
  }

  return fvgs.filter(f => !f.filled).slice(-6);
}

// ── CHOCH Detection ───────────────────────────────────────────────────────────
export function detectCHOCHs(candles: Candle[], lookback = 80): CHOCH[] {
  const chochs: CHOCH[] = [];
  const start = Math.max(10, candles.length - lookback);
  const swingHighs = findSwingHighs(candles, 3);
  const swingLows = findSwingLows(candles, 3);

  for (let i = start + 1; i < candles.length; i++) {
    const c = candles[i];
    const prev = candles[i - 1];

    // Bullish CHOCH: breaks above last swing high
    const recentHighs = swingHighs.filter(idx => idx < i && idx >= i - 20);
    if (recentHighs.length > 0) {
      const lastHigh = Math.max(...recentHighs.map(idx => candles[idx].high));
      if (prev.close < lastHigh && c.close > lastHigh) {
        chochs.push({ index: i, level: lastHigh, direction: 'bullish', confirmedAt: c.time });
      }
    }

    // Bearish CHOCH: breaks below last swing low
    const recentLows = swingLows.filter(idx => idx < i && idx >= i - 20);
    if (recentLows.length > 0) {
      const lastLow = Math.min(...recentLows.map(idx => candles[idx].low));
      if (prev.close > lastLow && c.close < lastLow) {
        chochs.push({ index: i, level: lastLow, direction: 'bearish', confirmedAt: c.time });
      }
    }
  }

  return chochs.slice(-4);
}

// ── Liquidity Levels ──────────────────────────────────────────────────────────
export function detectLiquidityLevels(candles: Candle[], lookback = 80): LiquidityLevel[] {
  const levels: LiquidityLevel[] = [];
  const slice = candles.slice(-lookback);
  const offset = candles.length - slice.length;

  const swingHighs = findSwingHighs(slice, 4);
  const swingLows = findSwingLows(slice, 4);

  for (const idx of swingHighs.slice(-4)) {
    levels.push({ level: slice[idx].high, type: 'high', index: offset + idx });
  }
  for (const idx of swingLows.slice(-4)) {
    levels.push({ level: slice[idx].low, type: 'low', index: offset + idx });
  }

  return levels;
}

// ── Trend Detection ───────────────────────────────────────────────────────────
export function detectTrend(
  candles: Candle[],
  ema9: number[],
  ema21: number[]
): 'BULLISH' | 'BEARISH' | 'NEUTRAL' {
  if (candles.length < 21) return 'NEUTRAL';
  const last = candles[candles.length - 1].close;
  const e9 = ema9[ema9.length - 1];
  const e21 = ema21[ema21.length - 1];
  if (!e9 || !e21 || isNaN(e9) || isNaN(e21)) return 'NEUTRAL';
  if (last > e9 && e9 > e21) return 'BULLISH';
  if (last < e9 && e9 < e21) return 'BEARISH';
  return 'NEUTRAL';
}

// ── Full SMC Analysis ─────────────────────────────────────────────────────────
export function analyzeSMC(candles: Candle[]): SMCLevels {
  const ema9 = calculateEMA(candles, 9);
  const ema21 = calculateEMA(candles, 21);
  return {
    orderBlocks: detectOrderBlocks(candles),
    fvgs: detectFVGs(candles),
    chochs: detectCHOCHs(candles),
    liquidityLevels: detectLiquidityLevels(candles),
    ema9,
    ema21,
  };
}

// ── Signal Generation ─────────────────────────────────────────────────────────
export function generateSignalFromSMC(
  pair: string,
  timeframe: string,
  candles: Candle[],
  smc: SMCLevels
) {
  if (candles.length < 30) return null;

  const lastCandle = candles[candles.length - 1];
  const price = lastCandle.close;
  const ema9 = smc.ema9[smc.ema9.length - 1];
  const ema21 = smc.ema21[smc.ema21.length - 1];
  const atr = calculateATR(candles, 14);

  if (!ema9 || !ema21 || isNaN(ema9) || isNaN(ema21)) return null;

  // Determine direction from EMA alignment
  const bullish = price > ema9 && ema9 > ema21;
  const bearish = price < ema9 && ema9 < ema21;
  if (!bullish && !bearish) return null;

  const direction: 'LONG' | 'SHORT' = bullish ? 'LONG' : 'SHORT';

  // Check confluence
  const tolerance = price * 0.02; // 2% tolerance for nearby levels

  const hasOB = smc.orderBlocks.some(ob => {
    if (direction === 'LONG' && ob.direction === 'bullish') return Math.abs(ob.level - price) < tolerance * 3;
    if (direction === 'SHORT' && ob.direction === 'bearish') return Math.abs(ob.level - price) < tolerance * 3;
    return false;
  });

  const hasChoch = smc.chochs.some(c => {
    if (direction === 'LONG') return c.direction === 'bullish' && c.confirmedAt > Date.now() - 24 * 3600 * 1000 * 7;
    return c.direction === 'bearish' && c.confirmedAt > Date.now() - 24 * 3600 * 1000 * 7;
  });

  const hasFvg = smc.fvgs.some(f => {
    if (direction === 'LONG') return f.direction === 'bullish' && Math.abs(f.low - price) < tolerance * 5;
    return f.direction === 'bearish' && Math.abs(f.high - price) < tolerance * 5;
  });

  const hasLiquidity = smc.liquidityLevels.some(l => Math.abs(l.level - price) < tolerance * 4);

  const confluence = {
    orderBlock: hasOB,
    choch: hasChoch,
    fvg: hasFvg,
    ema: bullish || bearish,
    liquidityLevel: hasLiquidity,
  };

  const confluenceCount = Object.values(confluence).filter(Boolean).length;
  if (confluenceCount < 2) return null;

  const grade: 'A' | 'B' | 'C' = confluenceCount >= 4 ? 'A' : confluenceCount === 3 ? 'B' : 'C';

  // Entry, SL, TP
  let entryPrice = price;
  let stopLoss: number;
  let takeProfit1: number;
  let takeProfit2: number;

  if (direction === 'LONG') {
    // SL below recent swing low
    const recentLows = candles.slice(-20).map(c => c.low);
    stopLoss = Math.min(...recentLows) - atr * 0.3;
    const risk = entryPrice - stopLoss;
    takeProfit1 = entryPrice + risk * 1.5;
    takeProfit2 = entryPrice + risk * 2.5;
  } else {
    // SL above recent swing high
    const recentHighs = candles.slice(-20).map(c => c.high);
    stopLoss = Math.max(...recentHighs) + atr * 0.3;
    const risk = stopLoss - entryPrice;
    takeProfit1 = entryPrice - risk * 1.5;
    takeProfit2 = entryPrice - risk * 2.5;
  }

  const risk = Math.abs(entryPrice - stopLoss);
  const reward = Math.abs(takeProfit1 - entryPrice);
  const riskReward = risk > 0 ? reward / risk : 0;

  // Build reason text
  const parts: string[] = [];
  if (hasChoch) parts.push('CHoCH Confirmed');
  if (hasOB) parts.push('Order Block Mitigation');
  if (hasFvg) parts.push('FVG Continuation');
  if (confluence.ema) parts.push(`EMA ${bullish ? 'Bullish' : 'Bearish'} Alignment`);
  if (hasLiquidity) parts.push('Liquidity Sweep');
  const reason = parts.join(' + ') || 'EMA Structure Signal';

  return {
    pair,
    timeframe,
    direction,
    entryPrice,
    stopLoss,
    takeProfit1,
    takeProfit2,
    riskReward,
    confluence,
    confluenceCount,
    grade,
    reason,
  };
}
