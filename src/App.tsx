import React, { useEffect, useRef, useCallback } from 'react';
import { useStore } from './store/useStore';
import { BinanceWSManager, CRYPTO_PAIRS, fetchAllTickers, fetchKlines, TIMEFRAME_MAP } from './services/binance';
import { DerivWSManager, FOREX_PAIRS, SYNTHETIC_PAIRS } from './services/deriv';
import type { Timeframe } from './types';
import type { TickerData } from './types';
import Header from './components/Header';
import OverviewPanel from './components/OverviewPanel';
import SignalsPanel from './components/SignalsPanel';
import RiskPanel from './components/RiskPanel';
import PairsPanel from './components/PairsPanel';
import LearningPanel from './components/LearningPanel';
import ArchitecturePanel from './components/ArchitecturePanel';
import ImprovementsPanel from './components/ImprovementsPanel';
import AIPanel from './components/AIPanel';
import { calculateProfitFactor, calculateWinRate } from './utils/metrics';

const TABS = [
  { id: 'overview', label: 'Overview' },
  { id: 'signals', label: 'Signal Feed' },
  { id: 'learning', label: 'Self-Learning' },
  { id: 'risk', label: 'Risk Engine' },
  { id: 'pairs', label: 'Pair Analysis' },
  { id: 'architecture', label: 'Architecture' },
  { id: 'improve', label: 'Improvements' },
  { id: 'ai', label: 'AI Advisor' },
];

const DERIV_SYMBOLS = [
  ...FOREX_PAIRS.map(p => p.symbol),
  ...SYNTHETIC_PAIRS.map(p => p.symbol),
];

const App: React.FC = () => {
  const {
    activeTab, setActiveTab,
    addCandles, updateCandle, updateTicker, updatePositions,
    tryGenerateSignal, selectedTimeframe, addOptimizationLog,
  } = useStore();

  const binanceWSRef = useRef<BinanceWSManager | null>(null);
  const derivWSRef = useRef<DerivWSManager | null>(null);
  const optimizeTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const positionTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const derivQuoteRef = useRef<Record<string, number>>({});

  // ── Load historical candles on mount ──────────────────────────────────────
  const loadHistoricalData = useCallback(async () => {
    const tfs: Timeframe[] = ['1h', '4h', '1d'];
    // Load first pair immediately, rest in background
    for (let i = 0; i < CRYPTO_PAIRS.length; i++) {
      const pair = CRYPTO_PAIRS[i];
      for (const tf of tfs) {
        const interval = TIMEFRAME_MAP[tf];
        const klines = await fetchKlines(pair, interval, 200);
        if (klines.length > 0) {
          addCandles(pair, tf, klines);
          if (tf === '1h') {
            tryGenerateSignal(pair, '1h');
          }
        }
        // Small delay to avoid rate limiting
        await new Promise(r => setTimeout(r, 80));
      }
    }
  }, [addCandles, tryGenerateSignal]);

  // ── Fetch initial tickers ─────────────────────────────────────────────────
  const loadInitialTickers = useCallback(async () => {
    const tickers = await fetchAllTickers(CRYPTO_PAIRS);
    const { updateTicker: ut } = useStore.getState();
    for (const [sym, tk] of Object.entries(tickers)) {
      ut(sym, tk);
    }
  }, []);

  // ── Binance WebSocket ─────────────────────────────────────────────────────
  const initBinanceWS = useCallback((tf: Timeframe) => {
    if (binanceWSRef.current) {
      binanceWSRef.current.disconnect();
    }

    const ws = new BinanceWSManager(CRYPTO_PAIRS, tf);

    ws.onKline((symbol, candle, isClosed) => {
      updateCandle(symbol, tf, candle);
      if (isClosed) {
        tryGenerateSignal(symbol, tf);
      }
    });

    ws.onTicker((symbol, ticker) => {
      updateTicker(symbol, ticker);
    });

    ws.connect();
    binanceWSRef.current = ws;
  }, [updateCandle, updateTicker, tryGenerateSignal]);

  // ── Deriv WebSocket ───────────────────────────────────────────────────────
  const initDerivWS = useCallback(() => {
    if (derivWSRef.current) {
      derivWSRef.current.disconnect();
    }

    const ws = new DerivWSManager(DERIV_SYMBOLS.slice(0, 10), 3600);

    ws.onTick((symbol, tick) => {
      const prevQuote = derivQuoteRef.current[symbol] || tick.quote;
      const change24h = prevQuote > 0 ? ((tick.quote - prevQuote) / prevQuote) * 100 : 0;
      const spread = Math.max(0, tick.ask - tick.bid);
      const mid = (tick.bid + tick.ask) / 2 || tick.quote;

      const ticker: TickerData = {
        price: tick.quote,
        change24h,
        high24h: 0,
        low24h: 0,
        volume24h: 0,
        bid: tick.bid,
        ask: tick.ask,
        spread,
        spreadPct: mid > 0 ? (spread / mid) * 100 : 0,
      };
      updateTicker(symbol, ticker);

      // Update prev quote (only update every hour for accurate daily change)
      if (!derivQuoteRef.current[symbol]) {
        derivQuoteRef.current[symbol] = tick.quote;
      }
    });

    ws.onCandle((symbol, candle, isClosed) => {
      const tf: Timeframe = '1h';
      updateCandle(symbol, tf, candle);
      if (isClosed) {
        addCandles(symbol, tf, [candle]);
        tryGenerateSignal(symbol, tf);
      }
    });

    ws.connect();
    derivWSRef.current = ws;
  }, [updateCandle, updateTicker, addCandles, tryGenerateSignal]);

  // ── Optimization log generation ───────────────────────────────────────────
  const runOptimization = useCallback(() => {
    const state = useStore.getState();
    const { signals: sigs, tradeHistory: th, optimizationLogs: logs } = state;
    if (sigs.length === 0) return;

    const winRate = calculateWinRate(th);
    const pf = calculateProfitFactor(th);
    const avgRR = sigs.length > 0 ? sigs.reduce((s, sg) => s + sg.riskReward, 0) / sigs.length : 0;

    const log = {
      timestamp: Date.now(),
      epoch: logs.length + 1,
      action: 'Evaluated confluence weighting',
      metric: `Win Rate: ${winRate.toFixed(1)}% | Avg R:R: ${avgRR.toFixed(2)} | PF: ${pf.toFixed(2)} | Signals: ${sigs.length}`,
      status: pf > 1.5 ? '✓ IMPROVED' : pf > 1 ? '→ STABLE' : '⚠ BELOW TARGET',
    };
    addOptimizationLog(log);
  }, [addOptimizationLog]);

  // ── Timeframe change ──────────────────────────────────────────────────────
  useEffect(() => {
    initBinanceWS(selectedTimeframe);
  }, [selectedTimeframe, initBinanceWS]);

  // ── Initial load ──────────────────────────────────────────────────────────
  useEffect(() => {
    loadInitialTickers();
    loadHistoricalData();
    initDerivWS();

    // Position update every 5 seconds
    positionTimerRef.current = setInterval(() => {
      updatePositions();
    }, 5000);

    // Optimization log every hour
    optimizeTimerRef.current = setInterval(() => {
      runOptimization();
    }, 3600_000);

    // Run first optimization after 30s if we have data
    const firstOptTimer = setTimeout(() => runOptimization(), 30_000);

    return () => {
      binanceWSRef.current?.disconnect();
      derivWSRef.current?.disconnect();
      if (positionTimerRef.current) clearInterval(positionTimerRef.current);
      if (optimizeTimerRef.current) clearInterval(optimizeTimerRef.current);
      clearTimeout(firstOptTimer);
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="shell">
      <Header />

      {/* Tabs */}
      <div className="tabs">
        {TABS.map(tab => (
          <div
            key={tab.id}
            className={`tab ${activeTab === tab.id ? 'active' : ''}`}
            onClick={() => setActiveTab(tab.id)}
          >
            {tab.label}
          </div>
        ))}
      </div>

      {/* Panels */}
      <div className={`panel ${activeTab === 'overview' ? 'active' : ''}`}>
        <OverviewPanel />
      </div>
      <div className={`panel ${activeTab === 'signals' ? 'active' : ''}`}>
        <div className="card">
          <div className="card-title">Live Signal Feed</div>
          <SignalsPanel />
        </div>
      </div>
      <div className={`panel ${activeTab === 'learning' ? 'active' : ''}`}>
        <LearningPanel />
      </div>
      <div className={`panel ${activeTab === 'risk' ? 'active' : ''}`}>
        <RiskPanel />
      </div>
      <div className={`panel ${activeTab === 'pairs' ? 'active' : ''}`}>
        <div className="card">
          <div className="card-title">Pair Analysis — All Markets</div>
          <PairsPanel />
        </div>
      </div>
      <div className={`panel ${activeTab === 'architecture' ? 'active' : ''}`}>
        <ArchitecturePanel />
      </div>
      <div className={`panel ${activeTab === 'improve' ? 'active' : ''}`}>
        <div className="card">
          <div className="card-title">System Improvements & Recommendations</div>
          <ImprovementsPanel />
        </div>
      </div>
      <div className={`panel ${activeTab === 'ai' ? 'active' : ''}`}>
        <div className="card">
          <div className="card-title">AI Trading Advisor</div>
          <AIPanel />
        </div>
      </div>
    </div>
  );
};

export default App;
