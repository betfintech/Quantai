import type { Candle, TickerData } from '../types';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const DERIV_APP_ID = (import.meta as any).env?.VITE_DERIV_APP_ID || '1089';
const DERIV_WS = `wss://ws.binaryws.com/websockets/v3?app_id=${DERIV_APP_ID}`;

export const FOREX_PAIRS = [
  { symbol: 'frxEURUSD', display: 'EUR/USD' },
  { symbol: 'frxGBPUSD', display: 'GBP/USD' },
  { symbol: 'frxUSDJPY', display: 'USD/JPY' },
  { symbol: 'frxAUDUSD', display: 'AUD/USD' },
  { symbol: 'frxUSDCHF', display: 'USD/CHF' },
  { symbol: 'frxNZDUSD', display: 'NZD/USD' },
  { symbol: 'frxUSDCAD', display: 'USD/CAD' },
];

export const SYNTHETIC_PAIRS = [
  { symbol: 'R_10', display: 'Volatility 10' },
  { symbol: 'R_25', display: 'Volatility 25' },
  { symbol: 'R_50', display: 'Volatility 50' },
  { symbol: 'R_75', display: 'Volatility 75' },
  { symbol: 'R_100', display: 'Volatility 100' },
  { symbol: 'BOOM300N', display: 'Boom 300' },
  { symbol: 'CRASH300N', display: 'Crash 300' },
];

type TickCallback = (symbol: string, tick: { bid: number; ask: number; quote: number }) => void;
type CandleCallback = (symbol: string, candle: Candle, isClosed: boolean) => void;

export class DerivWSManager {
  private ws: WebSocket | null = null;
  private tickCallback: TickCallback | null = null;
  private candleCallback: CandleCallback | null = null;
  private symbols: string[];
  private granularity: number;
  private closed = false;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private pendingOHLC: Record<string, { o: number; h: number; l: number; c: number; epoch: number; vol: number }> = {};
  private reqIdMap: Map<number, string> = new Map();
  private reqCounter = 1;

  constructor(symbols: string[], granularity = 3600) {
    this.symbols = symbols;
    this.granularity = granularity;
  }

  onTick(cb: TickCallback) { this.tickCallback = cb; return this; }
  onCandle(cb: CandleCallback) { this.candleCallback = cb; return this; }

  connect() {
    if (this.ws) this.ws.close();
    this.ws = new WebSocket(DERIV_WS);

    this.ws.onopen = () => {
      // Subscribe to ticks for each symbol
      for (const sym of this.symbols) {
        const reqId = this.reqCounter++;
        this.reqIdMap.set(reqId, sym);
        this.send({ ticks: sym, subscribe: 1, req_id: reqId });
        // Fetch history
        const histId = this.reqCounter++;
        this.reqIdMap.set(histId, sym);
        this.send({
          ticks_history: sym,
          adjust_start_time: 1,
          count: 200,
          end: 'latest',
          granularity: this.granularity,
          start: 1,
          style: 'candles',
          subscribe: 1,
          req_id: histId,
        });
      }
    };

    this.ws.onmessage = (evt) => {
      try {
        const msg = JSON.parse(evt.data);
        if (msg.error) { console.warn('Deriv error:', msg.error.message); return; }

        if (msg.msg_type === 'tick') {
          const t = msg.tick;
          const bid = t.bid ?? t.quote;
          const ask = t.ask ?? t.quote;
          const quote = t.quote;
          this.tickCallback?.(t.symbol, { bid, ask, quote });

          // Build OHLC candle from ticks
          const sym = t.symbol;
          const bucket = Math.floor(t.epoch / this.granularity) * this.granularity;
          if (!this.pendingOHLC[sym] || this.pendingOHLC[sym].epoch !== bucket) {
            if (this.pendingOHLC[sym]) {
              const p = this.pendingOHLC[sym];
              const c: Candle = { time: p.epoch * 1000, open: p.o, high: p.h, low: p.l, close: p.c, volume: p.vol };
              this.candleCallback?.(sym, c, true);
            }
            this.pendingOHLC[sym] = { o: quote, h: quote, l: quote, c: quote, epoch: bucket, vol: 0 };
          } else {
            const p = this.pendingOHLC[sym];
            p.h = Math.max(p.h, quote);
            p.l = Math.min(p.l, quote);
            p.c = quote;
            p.vol += 1;
            const live: Candle = { time: p.epoch * 1000, open: p.o, high: p.h, low: p.l, close: p.c, volume: p.vol };
            this.candleCallback?.(sym, live, false);
          }
        }

        if (msg.msg_type === 'candles') {
          const sym = msg.echo_req?.ticks_history || (msg.req_id && this.reqIdMap.get(msg.req_id));
          if (!sym || !msg.candles) return;
          for (const c of msg.candles) {
            const candle: Candle = {
              time: c.epoch * 1000,
              open: c.open,
              high: c.high,
              low: c.low,
              close: c.close,
              volume: 1,
            };
            this.candleCallback?.(sym, candle, true);
          }
        }

        if (msg.msg_type === 'ohlc') {
          const o = msg.ohlc;
          if (!o) return;
          const candle: Candle = {
            time: o.open_time * 1000,
            open: parseFloat(o.open),
            high: parseFloat(o.high),
            low: parseFloat(o.low),
            close: parseFloat(o.close),
            volume: 1,
          };
          this.candleCallback?.(o.symbol, candle, o.epoch !== o.open_time);
        }
      } catch (e) {
        // ignore
      }
    };

    this.ws.onclose = () => {
      if (!this.closed) {
        this.reconnectTimer = setTimeout(() => this.connect(), 7000);
      }
    };
  }

  private send(msg: object) {
    if (this.ws?.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(msg));
    }
  }

  disconnect() {
    this.closed = true;
    if (this.reconnectTimer) clearTimeout(this.reconnectTimer);
    this.ws?.close();
  }
}

export function buildDerivTicker(quote: number, prevQuote: number, bid: number, ask: number): TickerData {
  const spread = Math.max(0, ask - bid);
  const mid = (bid + ask) / 2 || quote;
  return {
    price: quote,
    change24h: prevQuote > 0 ? ((quote - prevQuote) / prevQuote) * 100 : 0,
    high24h: 0,
    low24h: 0,
    volume24h: 0,
    bid,
    ask,
    spread,
    spreadPct: mid > 0 ? (spread / mid) * 100 : 0,
  };
}
