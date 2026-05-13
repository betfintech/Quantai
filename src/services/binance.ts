import type { Candle, TickerData } from '../types';

const BASE = 'https://api.binance.com';
const WS_BASE = 'wss://stream.binance.com:9443';

export const CRYPTO_PAIRS = [
  'BTCUSDT', 'ETHUSDT', 'SOLUSDT', 'XRPUSDT', 'ADAUSDT',
  'BNBUSDT', 'DOGEUSDT', 'LINKUSDT', 'MATICUSDT', 'AVAXUSDT',
  'ATOMUSDT', 'DOTUSDT', 'LTCUSDT', 'UNIUSDT', 'NEARUSDT',
];

export const TIMEFRAME_MAP: Record<string, string> = {
  '1h': '1h',
  '4h': '4h',
  '1d': '1d',
};

export async function fetchKlines(symbol: string, interval: string, limit = 200): Promise<Candle[]> {
  try {
    const url = `${BASE}/api/v3/klines?symbol=${symbol}&interval=${interval}&limit=${limit}`;
    const res = await fetch(url);
    if (!res.ok) throw new Error(`Binance klines error: ${res.status}`);
    const data = await res.json();
    return data.map((k: unknown[]) => ({
      time: k[0] as number,
      open: parseFloat(k[1] as string),
      high: parseFloat(k[2] as string),
      low: parseFloat(k[3] as string),
      close: parseFloat(k[4] as string),
      volume: parseFloat(k[5] as string),
    }));
  } catch (e) {
    console.warn(`fetchKlines failed for ${symbol}:`, e);
    return [];
  }
}

export async function fetchTicker24h(symbol: string): Promise<TickerData | null> {
  try {
    const url = `${BASE}/api/v3/ticker/24hr?symbol=${symbol}`;
    const res = await fetch(url);
    if (!res.ok) throw new Error(`Ticker error: ${res.status}`);
    const d = await res.json();
    const bid = parseFloat(d.bidPrice);
    const ask = parseFloat(d.askPrice);
    const mid = (bid + ask) / 2 || parseFloat(d.lastPrice);
    const spread = ask - bid;
    return {
      price: parseFloat(d.lastPrice),
      change24h: parseFloat(d.priceChangePercent),
      high24h: parseFloat(d.highPrice),
      low24h: parseFloat(d.lowPrice),
      volume24h: parseFloat(d.quoteVolume),
      bid,
      ask,
      spread,
      spreadPct: mid > 0 ? (spread / mid) * 100 : 0,
    };
  } catch (e) {
    console.warn(`fetchTicker24h failed for ${symbol}:`, e);
    return null;
  }
}

export async function fetchAllTickers(symbols: string[]): Promise<Record<string, TickerData>> {
  const result: Record<string, TickerData> = {};
  try {
    const url = `${BASE}/api/v3/ticker/24hr`;
    const res = await fetch(url);
    if (!res.ok) throw new Error('Ticker batch error');
    const data = await res.json();
    const set = new Set(symbols);
    for (const d of data) {
      if (!set.has(d.symbol)) continue;
      const bid = parseFloat(d.bidPrice);
      const ask = parseFloat(d.askPrice);
      const mid = (bid + ask) / 2 || parseFloat(d.lastPrice);
      const spread = ask - bid;
      result[d.symbol] = {
        price: parseFloat(d.lastPrice),
        change24h: parseFloat(d.priceChangePercent),
        high24h: parseFloat(d.highPrice),
        low24h: parseFloat(d.lowPrice),
        volume24h: parseFloat(d.quoteVolume),
        bid,
        ask,
        spread,
        spreadPct: mid > 0 ? (spread / mid) * 100 : 0,
      };
    }
  } catch (e) {
    console.warn('fetchAllTickers failed:', e);
  }
  return result;
}

// ── WebSocket Manager ─────────────────────────────────────────────────────────
type KlineCallback = (symbol: string, candle: Candle, isClosed: boolean) => void;
type TickerCallback = (symbol: string, ticker: TickerData) => void;

export class BinanceWSManager {
  private ws: WebSocket | null = null;
  private klineCallback: KlineCallback | null = null;
  private tickerCallback: TickerCallback | null = null;
  private symbols: string[] = [];
  private timeframe: string = '1h';
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private closed = false;

  constructor(symbols: string[], timeframe: string) {
    this.symbols = symbols;
    this.timeframe = timeframe;
  }

  onKline(cb: KlineCallback) { this.klineCallback = cb; return this; }
  onTicker(cb: TickerCallback) { this.tickerCallback = cb; return this; }

  connect() {
    if (this.ws) this.ws.close();

    const streams = [
      ...this.symbols.map(s => `${s.toLowerCase()}@kline_${this.timeframe}`),
      ...this.symbols.map(s => `${s.toLowerCase()}@ticker`),
    ];

    const url = `${WS_BASE}/stream?streams=${streams.join('/')}`;
    this.ws = new WebSocket(url);

    this.ws.onmessage = (evt) => {
      try {
        const msg = JSON.parse(evt.data);
        const data = msg.data || msg;
        if (!data || !data.e) return;

        if (data.e === 'kline') {
          const k = data.k;
          const candle: Candle = {
            time: k.t,
            open: parseFloat(k.o),
            high: parseFloat(k.h),
            low: parseFloat(k.l),
            close: parseFloat(k.c),
            volume: parseFloat(k.v),
          };
          this.klineCallback?.(data.s, candle, k.x);
        }

        if (data.e === '24hrTicker') {
          const bid = parseFloat(data.b);
          const ask = parseFloat(data.a);
          const mid = (bid + ask) / 2 || parseFloat(data.c);
          const spread = ask - bid;
          const ticker: TickerData = {
            price: parseFloat(data.c),
            change24h: parseFloat(data.P),
            high24h: parseFloat(data.h),
            low24h: parseFloat(data.l),
            volume24h: parseFloat(data.q),
            bid,
            ask,
            spread,
            spreadPct: mid > 0 ? (spread / mid) * 100 : 0,
          };
          this.tickerCallback?.(data.s, ticker);
        }
      } catch (e) {
        // ignore parse errors
      }
    };

    this.ws.onclose = () => {
      if (!this.closed) {
        this.reconnectTimer = setTimeout(() => this.connect(), 5000);
      }
    };

    this.ws.onerror = () => {
      this.ws?.close();
    };
  }

  updateTimeframe(tf: string) {
    this.timeframe = tf;
    this.connect();
  }

  disconnect() {
    this.closed = true;
    if (this.reconnectTimer) clearTimeout(this.reconnectTimer);
    this.ws?.close();
  }
}
