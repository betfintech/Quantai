import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { Candle, Signal, Position, Trade, TickerData, ChatMessage, OptimizationLog } from '../types';
import type { Timeframe } from '../types';
import { analyzeSMC, generateSignalFromSMC } from '../utils/smc';
import { calculateRealPositionPnL, checkPositionStatus, getPositionQuantity } from '../utils/metrics';
import { v4 as uuid } from 'uuid';

export type PairCategory = 'crypto' | 'forex' | 'synthetic' | 'all';

interface StoreState {
  // Candles per pair per timeframe
  candles: Record<string, Record<Timeframe, Candle[]>>;
  // Tickers per pair
  tickers: Record<string, TickerData>;
  // Deriv prev quotes for change calc
  derivPrevQuotes: Record<string, number>;
  // Signals
  signals: Signal[];
  // Positions
  positions: Position[];
  // Trade history
  tradeHistory: Trade[];
  // Chat messages
  chatMessages: ChatMessage[];
  // Optimization logs
  optimizationLogs: OptimizationLog[];
  // Chart state
  selectedPair: string;
  selectedTimeframe: Timeframe;
  showOB: boolean;
  showFVG: boolean;
  showCHOCH: boolean;
  showLiquidity: boolean;
  showEMA: boolean;
  // Active tab
  activeTab: string;
  // Signal filters
  signalFilterDir: 'ALL' | 'LONG' | 'SHORT';
  signalFilterGrade: 'ALL' | 'A' | 'B' | 'C';
  signalFilterPair: string;
  // Pair category filter
  pairCategory: PairCategory;
  // Start balance
  startBalance: number;
  // Last signal generation per pair
  lastSignalTime: Record<string, number>;
  // AI loading
  aiLoading: boolean;

  // Actions
  addCandles: (pair: string, tf: Timeframe, candles: Candle[]) => void;
  updateCandle: (pair: string, tf: Timeframe, candle: Candle) => void;
  updateTicker: (pair: string, ticker: TickerData) => void;
  updateDerivQuote: (pair: string, quote: number) => void;
  tryGenerateSignal: (pair: string, tf: Timeframe) => void;
  openPositionFromSignal: (signal: Signal) => void;
  updatePositions: () => void;
  setSelectedPair: (pair: string) => void;
  setSelectedTimeframe: (tf: Timeframe) => void;
  setActiveTab: (tab: string) => void;
  setShowOB: (v: boolean) => void;
  setShowFVG: (v: boolean) => void;
  setShowCHOCH: (v: boolean) => void;
  setShowLiquidity: (v: boolean) => void;
  setShowEMA: (v: boolean) => void;
  setSignalFilterDir: (v: 'ALL' | 'LONG' | 'SHORT') => void;
  setSignalFilterGrade: (v: 'ALL' | 'A' | 'B' | 'C') => void;
  setSignalFilterPair: (v: string) => void;
  setPairCategory: (v: PairCategory) => void;
  addChatMessage: (msg: ChatMessage) => void;
  setAiLoading: (v: boolean) => void;
  addOptimizationLog: (log: OptimizationLog) => void;
}

export const useStore = create<StoreState>()(
  persist(
    (set, get) => ({
      candles: {},
      tickers: {},
      derivPrevQuotes: {},
      signals: [],
      positions: [],
      tradeHistory: [],
      chatMessages: [],
      optimizationLogs: [],
      selectedPair: 'BTCUSDT',
      selectedTimeframe: '1h',
      showOB: true,
      showFVG: true,
      showCHOCH: true,
      showLiquidity: true,
      showEMA: true,
      activeTab: 'overview',
      signalFilterDir: 'ALL',
      signalFilterGrade: 'ALL',
      signalFilterPair: 'ALL',
      pairCategory: 'all',
      startBalance: 10000,
      lastSignalTime: {},
      aiLoading: false,

      addCandles: (pair, tf, newCandles) => set(state => {
        const existing = state.candles[pair]?.[tf] || [];
        const map = new Map<number, Candle>();
        for (const c of existing) map.set(c.time, c);
        for (const c of newCandles) map.set(c.time, c);
        const sorted = Array.from(map.values()).sort((a, b) => a.time - b.time);
        return {
          candles: {
            ...state.candles,
            [pair]: { ...(state.candles[pair] || {}), [tf]: sorted },
          },
        };
      }),

      updateCandle: (pair, tf, candle) => set(state => {
        const existing = state.candles[pair]?.[tf] || [];
        const idx = existing.findIndex(c => c.time === candle.time);
        let updated: Candle[];
        if (idx >= 0) {
          updated = [...existing];
          updated[idx] = candle;
        } else {
          updated = [...existing, candle].sort((a, b) => a.time - b.time);
          if (updated.length > 500) updated = updated.slice(-500);
        }
        return {
          candles: {
            ...state.candles,
            [pair]: { ...(state.candles[pair] || {}), [tf]: updated },
          },
        };
      }),

      updateTicker: (pair, ticker) => set(state => ({
        tickers: { ...state.tickers, [pair]: ticker },
      })),

      updateDerivQuote: (pair, quote) => set(state => ({
        derivPrevQuotes: { ...state.derivPrevQuotes, [pair]: state.derivPrevQuotes[pair] ?? quote },
      })),

      tryGenerateSignal: (pair, tf) => {
        const state = get();
        const now = Date.now();
        const lastTime = state.lastSignalTime[`${pair}-${tf}`] || 0;
        // Throttle: at most one signal per pair per timeframe per hour
        if (now - lastTime < 3600_000) return;

        const candles = state.candles[pair]?.[tf];
        if (!candles || candles.length < 30) return;

        const smc = analyzeSMC(candles);
        const raw = generateSignalFromSMC(pair, tf, candles, smc);
        if (!raw) return;

        // Check if we already have an open signal for this pair with same direction
        const existing = state.signals.find(
          s => s.pair === pair && s.direction === raw.direction && s.status === 'OPEN'
        );
        if (existing) return;

        const signal: Signal = {
          id: uuid(),
          ...raw,
          createdAt: now,
          status: 'OPEN',
          closedPrice: null,
        };

        set(st => ({
          signals: [signal, ...st.signals].slice(0, 100),
          lastSignalTime: { ...st.lastSignalTime, [`${pair}-${tf}`]: now },
        }));

        // Automatically open position for grade A and B signals
        if (signal.grade === 'A' || signal.grade === 'B') {
          get().openPositionFromSignal(signal);
        }
      },

      openPositionFromSignal: (signal) => {
        const qty = getPositionQuantity(signal.pair, signal.entryPrice, 50);
        const pos: Position = {
          id: uuid(),
          signalId: signal.id,
          pair: signal.pair,
          direction: signal.direction,
          entryPrice: signal.entryPrice,
          currentPrice: signal.entryPrice,
          quantity: qty,
          pnl: 0,
          pnlPercent: 0,
          stopLoss: signal.stopLoss,
          takeProfit1: signal.takeProfit1,
          takeProfit2: signal.takeProfit2,
          status: 'OPEN',
          openedAt: Date.now(),
          closedAt: null,
          exitPrice: null,
          exitReason: null,
        };
        set(st => ({ positions: [...st.positions, pos] }));
      },

      updatePositions: () => {
        const state = get();
        const updatedPositions: Position[] = [];
        const newTrades: Trade[] = [];

        for (const pos of state.positions) {
          if (pos.status === 'CLOSED') { updatedPositions.push(pos); continue; }

          const ticker = state.tickers[pos.pair];
          if (!ticker) { updatedPositions.push(pos); continue; }

          const currentPrice = ticker.price;
          const { pnl, pnlPercent } = calculateRealPositionPnL(pos, currentPrice);
          const status = checkPositionStatus({ ...pos, currentPrice }, currentPrice);

          if (status !== 'OPEN') {
            const exitReason = status === 'SL' ? 'Stop Loss Hit' : status === 'TP1' ? 'TP1 Hit' : 'TP2 Hit';
            const closed: Position = {
              ...pos,
              currentPrice,
              pnl,
              pnlPercent,
              status: 'CLOSED',
              closedAt: Date.now(),
              exitPrice: currentPrice,
              exitReason,
            };
            updatedPositions.push(closed);
            newTrades.push({
              id: uuid(),
              pair: pos.pair,
              direction: pos.direction,
              entryPrice: pos.entryPrice,
              exitPrice: currentPrice,
              quantity: pos.quantity,
              pnl,
              closedAt: Date.now(),
              exitReason,
            });

            // Update signal status
            set(st => ({
              signals: st.signals.map(s =>
                s.id === pos.signalId ? { ...s, status: 'CLOSED' as const, closedPrice: currentPrice } : s
              ),
            }));
          } else {
            updatedPositions.push({ ...pos, currentPrice, pnl, pnlPercent });
          }
        }

        if (newTrades.length > 0) {
          set(st => ({
            positions: updatedPositions,
            tradeHistory: [...st.tradeHistory, ...newTrades],
          }));
        } else {
          set({ positions: updatedPositions });
        }
      },

      setSelectedPair: (pair) => set({ selectedPair: pair }),
      setSelectedTimeframe: (tf) => set({ selectedTimeframe: tf }),
      setActiveTab: (tab) => set({ activeTab: tab }),
      setShowOB: (v) => set({ showOB: v }),
      setShowFVG: (v) => set({ showFVG: v }),
      setShowCHOCH: (v) => set({ showCHOCH: v }),
      setShowLiquidity: (v) => set({ showLiquidity: v }),
      setShowEMA: (v) => set({ showEMA: v }),
      setSignalFilterDir: (v) => set({ signalFilterDir: v }),
      setSignalFilterGrade: (v) => set({ signalFilterGrade: v }),
      setSignalFilterPair: (v) => set({ signalFilterPair: v }),
      setPairCategory: (v) => set({ pairCategory: v }),
      addChatMessage: (msg) => set(st => ({ chatMessages: [...st.chatMessages, msg] })),
      setAiLoading: (v) => set({ aiLoading: v }),
      addOptimizationLog: (log) => set(st => ({ optimizationLogs: [log, ...st.optimizationLogs].slice(0, 30) })),
    }),
    {
      name: 'quant-ai-store',
      partialize: (state) => ({
        tradeHistory: state.tradeHistory,
        signals: state.signals.slice(0, 50),
        chatMessages: state.chatMessages.slice(-20),
        optimizationLogs: state.optimizationLogs,
        selectedPair: state.selectedPair,
        selectedTimeframe: state.selectedTimeframe,
        startBalance: state.startBalance,
        showOB: state.showOB,
        showFVG: state.showFVG,
        showCHOCH: state.showCHOCH,
        showLiquidity: state.showLiquidity,
        showEMA: state.showEMA,
      }),
    }
  )
);
