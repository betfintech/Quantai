export interface Candle {
  time: number; // Unix ms
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export interface SMCLevels {
  orderBlocks: OrderBlock[];
  fvgs: FVG[];
  chochs: CHOCH[];
  liquidityLevels: LiquidityLevel[];
  ema9: number[];
  ema21: number[];
}

export interface OrderBlock {
  index: number;
  level: number;
  direction: 'bullish' | 'bearish';
  high: number;
  low: number;
  confirmedAt: number;
}

export interface FVG {
  index: number;
  high: number;
  low: number;
  direction: 'bullish' | 'bearish';
  confirmedAt: number;
  filled: boolean;
}

export interface CHOCH {
  index: number;
  level: number;
  direction: 'bullish' | 'bearish';
  confirmedAt: number;
}

export interface LiquidityLevel {
  level: number;
  type: 'high' | 'low';
  index: number;
}

export interface Signal {
  id: string;
  pair: string;
  timeframe: string;
  direction: 'LONG' | 'SHORT';
  entryPrice: number;
  stopLoss: number;
  takeProfit1: number;
  takeProfit2: number;
  riskReward: number;
  confluence: {
    orderBlock: boolean;
    choch: boolean;
    fvg: boolean;
    ema: boolean;
    liquidityLevel: boolean;
  };
  confluenceCount: number;
  grade: 'A' | 'B' | 'C';
  reason: string;
  createdAt: number;
  status: 'OPEN' | 'CLOSED' | 'CANCELLED';
  closedPrice: number | null;
}

export interface Position {
  id: string;
  signalId: string;
  pair: string;
  direction: 'LONG' | 'SHORT';
  entryPrice: number;
  currentPrice: number;
  quantity: number;
  pnl: number;
  pnlPercent: number;
  stopLoss: number;
  takeProfit1: number;
  takeProfit2: number;
  status: 'OPEN' | 'CLOSED';
  openedAt: number;
  closedAt: number | null;
  exitPrice: number | null;
  exitReason: string | null;
}

export interface Trade {
  id: string;
  pair: string;
  direction: 'LONG' | 'SHORT';
  entryPrice: number;
  exitPrice: number;
  quantity: number;
  pnl: number;
  closedAt: number;
  exitReason: string;
}

export interface TickerData {
  price: number;
  change24h: number;
  high24h: number;
  low24h: number;
  volume24h: number;
  bid: number;
  ask: number;
  spread: number;
  spreadPct: number;
}

export interface PairData {
  symbol: string;
  displayName: string;
  exchange: 'binance' | 'deriv';
  category: 'crypto' | 'forex' | 'synthetic' | 'commodity' | 'index';
  ticker: TickerData | null;
  candles: Record<string, Candle[]>; // timeframe -> candles
  trend: 'BULLISH' | 'BEARISH' | 'NEUTRAL';
  volatility: number; // ATR/price * 100
  atr: number;
}

export interface OptimizationLog {
  timestamp: number;
  epoch: number;
  action: string;
  metric: string;
  status: string;
}

export interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
  timestamp: number;
}

export type Timeframe = '1h' | '4h' | '1d';
