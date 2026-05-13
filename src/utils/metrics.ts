import type { Trade, Position, Candle } from '../types';

export function calculateEquityCurve(startBalance: number, trades: Trade[]) {
  let balance = startBalance;
  return [{ time: Date.now() - 30 * 24 * 3600 * 1000, balance }].concat(
    trades.map(t => {
      balance += t.pnl;
      return { time: t.closedAt, balance };
    })
  );
}

export function calculateProfitFactor(trades: Trade[]): number {
  const gross_profit = trades.filter(t => t.pnl > 0).reduce((s, t) => s + t.pnl, 0);
  const gross_loss = Math.abs(trades.filter(t => t.pnl < 0).reduce((s, t) => s + t.pnl, 0));
  if (gross_loss === 0) return gross_profit > 0 ? 9.99 : 1;
  return gross_profit / gross_loss;
}

export function calculateSharpeRatio(trades: Trade[]): number {
  if (trades.length < 2) return 0;
  const returns = trades.map(t => t.pnl);
  const mean = returns.reduce((s, r) => s + r, 0) / returns.length;
  const variance = returns.reduce((s, r) => s + Math.pow(r - mean, 2), 0) / returns.length;
  const stdDev = Math.sqrt(variance);
  if (stdDev === 0) return 0;
  return (mean / stdDev) * Math.sqrt(252);
}

export function calculateMaxDrawdown(trades: Trade[], startBalance = 10000): number {
  let balance = startBalance;
  let peak = startBalance;
  let maxDD = 0;
  for (const t of trades) {
    balance += t.pnl;
    if (balance > peak) peak = balance;
    const dd = ((peak - balance) / peak) * 100;
    if (dd > maxDD) maxDD = dd;
  }
  return maxDD;
}

export function calculateWinRate(trades: Trade[]): number {
  if (trades.length === 0) return 0;
  return (trades.filter(t => t.pnl > 0).length / trades.length) * 100;
}

export function calculateRealPositionPnL(pos: Position, currentPrice: number): { pnl: number; pnlPercent: number } {
  const qty = pos.quantity;
  const pnl = pos.direction === 'LONG'
    ? (currentPrice - pos.entryPrice) * qty
    : (pos.entryPrice - currentPrice) * qty;
  const pnlPercent = (pnl / (pos.entryPrice * qty)) * 100;
  return { pnl, pnlPercent };
}

export function formatATR(atr: number, price: number, symbol: string): string {
  if (atr === 0) return '—';
  const isForex = !symbol.includes('USDT') && !symbol.includes('USD') && symbol.startsWith('fr');
  if (isForex || price < 10) return atr.toFixed(5);
  if (price < 1000) return `$${atr.toFixed(2)}`;
  return `$${atr.toFixed(0)}`;
}

export function formatVolume(vol: number): string {
  if (vol >= 1e9) return `${(vol / 1e9).toFixed(1)}B`;
  if (vol >= 1e6) return `${(vol / 1e6).toFixed(1)}M`;
  if (vol >= 1e3) return `${(vol / 1e3).toFixed(1)}K`;
  return vol.toFixed(2);
}

export function formatPrice(price: number, symbol: string): string {
  if (!price) return '—';
  if (symbol.includes('JPY')) return price.toFixed(3);
  if (price > 1000) return `$${price.toLocaleString('en-US', { maximumFractionDigits: 2 })}`;
  if (price > 1) return `$${price.toFixed(4)}`;
  return `$${price.toFixed(6)}`;
}

export function getPositionQuantity(_pair: string, entryPrice: number, riskAmount = 50): number {
  // Default: risk $50 per position
  return parseFloat((riskAmount / entryPrice).toFixed(6));
}

export function checkPositionStatus(pos: Position, currentPrice: number): 'OPEN' | 'TP1' | 'TP2' | 'SL' {
  if (pos.direction === 'LONG') {
    if (currentPrice <= pos.stopLoss) return 'SL';
    if (currentPrice >= pos.takeProfit2) return 'TP2';
    if (currentPrice >= pos.takeProfit1) return 'TP1';
  } else {
    if (currentPrice >= pos.stopLoss) return 'SL';
    if (currentPrice <= pos.takeProfit2) return 'TP2';
    if (currentPrice <= pos.takeProfit1) return 'TP1';
  }
  return 'OPEN';
}

export function calculateATRFromCandles(candles: Candle[], period = 14): number {
  if (candles.length < period + 1) return 0;
  const trs: number[] = [];
  for (let i = 1; i < candles.length; i++) {
    const p = candles[i - 1];
    const c = candles[i];
    trs.push(Math.max(c.high - c.low, Math.abs(c.high - p.close), Math.abs(c.low - p.close)));
  }
  return trs.slice(-period).reduce((s, v) => s + v, 0) / period;
}
