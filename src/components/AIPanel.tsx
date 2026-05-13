import React, { useState, useRef, useEffect } from 'react';
import { useStore } from '../store/useStore';
import { formatPrice } from '../utils/metrics';
import { calculateATR } from '../utils/smc';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const OPENROUTER_KEY = (import.meta as any).env?.VITE_OPENROUTER_KEY || '';

const AIPanel: React.FC = () => {
  const { chatMessages, addChatMessage, aiLoading, setAiLoading,
    signals, positions, tradeHistory, tickers, candles, selectedTimeframe } = useStore();
  const [input, setInput] = useState('');
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [chatMessages, aiLoading]);

  const buildContext = () => {
    const openPositions = positions.filter(p => p.status === 'OPEN');
    const closedTrades = tradeHistory;

    const pairsCtx = Object.entries(tickers).slice(0, 8).map(([sym, tk]) => {
      const cv = candles[sym]?.[selectedTimeframe];
      const atr = cv ? calculateATR(cv, 14) : 0;
      return {
        pair: sym,
        price: formatPrice(tk.price, sym),
        change24h: `${tk.change24h.toFixed(2)}%`,
        atr: atr > 0 ? formatPrice(atr, sym) : '—',
      };
    });

    return {
      currentTime: new Date().toISOString(),
      session: (() => {
        const h = new Date().getUTCHours();
        return h < 8 ? 'Asian' : h < 16 ? 'European' : 'American';
      })(),
      marketData: pairsCtx,
      openPositions: openPositions.map(p => ({
        pair: p.pair,
        direction: p.direction,
        entryPrice: p.entryPrice,
        currentPrice: p.currentPrice,
        pnl: `$${p.pnl.toFixed(2)}`,
        pnlPercent: `${p.pnlPercent.toFixed(2)}%`,
        stopLoss: p.stopLoss,
        takeProfit1: p.takeProfit1,
      })),
      recentSignals: signals.slice(0, 5).map(s => ({
        pair: s.pair,
        direction: s.direction,
        grade: s.grade,
        confluenceCount: s.confluenceCount,
        reason: s.reason,
        riskReward: s.riskReward.toFixed(2),
      })),
      portfolioMetrics: {
        totalPnL: `$${closedTrades.reduce((s, t) => s + t.pnl, 0).toFixed(2)}`,
        winRate: closedTrades.length > 0
          ? `${(closedTrades.filter(t => t.pnl > 0).length / closedTrades.length * 100).toFixed(1)}%`
          : 'No closed trades',
        totalTrades: closedTrades.length,
        openPositionsCount: openPositions.length,
      },
    };
  };

  const sendMessage = async () => {
    const text = input.trim();
    if (!text || aiLoading) return;

    const userMsg = { role: 'user' as const, content: text, timestamp: Date.now() };
    addChatMessage(userMsg);
    setInput('');
    setAiLoading(true);

    try {
      const context = buildContext();

      if (!OPENROUTER_KEY) {
        // Fallback response when no API key is configured
        const fallback = generateFallbackResponse(text, context);
        setTimeout(() => {
          addChatMessage({ role: 'assistant', content: fallback, timestamp: Date.now() });
          setAiLoading(false);
        }, 800);
        return;
      }

      const response = await fetch('https://openrouter.ai/api/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${OPENROUTER_KEY}`,
          'Content-Type': 'application/json',
          'HTTP-Referer': window.location.origin,
          'X-Title': 'QUANT-AI Trading Dashboard',
        },
        body: JSON.stringify({
          model: 'openai/gpt-4o-mini',
          messages: [
            {
              role: 'system',
              content: `You are QUANT·AI, a professional quantitative trading advisor embedded in a live trading dashboard. 
You analyze Smart Money Concepts (SMC) signals including Order Blocks, Fair Value Gaps, Change of Character (CHoCH), and Liquidity Levels.
You have access to real-time market data. Be concise, analytical, and actionable.
Focus on: risk management, signal quality, market context, and specific trade recommendations based on the data provided.
Format responses clearly with sections when needed. Keep responses under 300 words.`,
            },
            {
              role: 'user',
              content: `Live Dashboard Context:\n${JSON.stringify(context, null, 2)}\n\nUser Question: ${text}`,
            },
          ],
          max_tokens: 500,
        }),
      });

      if (!response.ok) {
        const err = await response.json();
        throw new Error(err.error?.message || 'API error');
      }

      const data = await response.json();
      const reply = data.choices?.[0]?.message?.content || 'No response received.';
      addChatMessage({ role: 'assistant', content: reply, timestamp: Date.now() });
    } catch (err: unknown) {
      const errorMsg = err instanceof Error ? err.message : 'Unknown error';
      addChatMessage({
        role: 'assistant',
        content: `⚠️ AI Error: ${errorMsg}\n\nTo enable AI: Set VITE_OPENROUTER_KEY in your .env file with an OpenRouter API key.`,
        timestamp: Date.now(),
      });
    } finally {
      setAiLoading(false);
    }
  };

  return (
    <div>
      {/* Info banner if no API key */}
      {!OPENROUTER_KEY && (
        <div style={{
          padding: '12px 16px', marginBottom: 16, borderRadius: 6,
          background: 'rgba(255,187,51,0.08)', border: '1px solid rgba(255,187,51,0.25)',
          fontSize: 11, color: 'var(--warn)', lineHeight: 1.7,
        }}>
          ⚡ <strong>AI Mode:</strong> Running in local analysis mode. Set <code style={{ background: 'rgba(0,0,0,0.3)', padding: '1px 4px', borderRadius: 2 }}>VITE_OPENROUTER_KEY</code> in .env to enable OpenRouter AI.
        </div>
      )}

      {/* Chat History */}
      <div style={{
        background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 6,
        padding: 16, maxHeight: 480, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 12,
        marginBottom: 12,
      }}>
        {chatMessages.length === 0 && (
          <div style={{ color: 'var(--muted)', fontSize: 12, textAlign: 'center', padding: '20px 0' }}>
            <div style={{ fontSize: 24, marginBottom: 8 }}>🤖</div>
            Ask me about signals, positions, market conditions, or risk management.<br />
            I have access to all live market data and your portfolio.
          </div>
        )}

        {chatMessages.map((msg, i) => (
          <div key={i} style={{
            display: 'flex', gap: 10, alignItems: 'flex-start',
            flexDirection: msg.role === 'user' ? 'row-reverse' : 'row',
          }}>
            <div style={{
              width: 28, height: 28, borderRadius: '50%', display: 'flex', alignItems: 'center',
              justifyContent: 'center', fontSize: 11, flexShrink: 0,
              background: msg.role === 'assistant' ? 'rgba(0,245,200,0.15)' : 'rgba(123,94,167,0.2)',
              border: `1px solid ${msg.role === 'assistant' ? 'rgba(0,245,200,0.3)' : 'rgba(123,94,167,0.4)'}`,
              color: msg.role === 'assistant' ? 'var(--accent)' : 'var(--accent2)',
            }}>
              {msg.role === 'assistant' ? 'AI' : 'U'}
            </div>
            <div style={{
              maxWidth: '80%', padding: '10px 14px', fontSize: 12, lineHeight: 1.7,
              background: msg.role === 'assistant' ? 'var(--card)' : 'rgba(123,94,167,0.15)',
              border: `1px solid ${msg.role === 'assistant' ? 'var(--border)' : 'rgba(123,94,167,0.3)'}`,
              color: 'var(--text)',
              borderRadius: msg.role === 'assistant' ? '2px 8px 8px 8px' : '8px 2px 8px 8px',
              whiteSpace: 'pre-wrap',
            }}>
              {msg.content}
              <div style={{ fontSize: 9, color: 'var(--muted)', marginTop: 4 }}>
                {new Date(msg.timestamp).toLocaleTimeString()}
              </div>
            </div>
          </div>
        ))}

        {aiLoading && (
          <div style={{ display: 'flex', gap: 10, alignItems: 'flex-start' }}>
            <div style={{
              width: 28, height: 28, borderRadius: '50%', display: 'flex', alignItems: 'center',
              justifyContent: 'center', fontSize: 11,
              background: 'rgba(0,245,200,0.15)', border: '1px solid rgba(0,245,200,0.3)', color: 'var(--accent)',
            }}>AI</div>
            <div style={{ padding: '12px 14px', background: 'var(--card)', border: '1px solid var(--border)', borderRadius: '2px 8px 8px 8px' }}>
              {[0, 200, 400].map(delay => (
                <span key={delay} style={{
                  display: 'inline-block', width: 5, height: 5, borderRadius: '50%',
                  background: 'var(--accent)', margin: '0 2px',
                  animation: `tdot 1.2s ease ${delay}ms infinite`,
                }} />
              ))}
            </div>
          </div>
        )}
        <div ref={bottomRef} />
      </div>

      {/* Input */}
      <div style={{ display: 'flex', gap: 10 }}>
        <input
          type="text"
          value={input}
          onChange={e => setInput(e.target.value)}
          onKeyDown={e => e.key === 'Enter' && !e.shiftKey && sendMessage()}
          placeholder="Ask about signals, positions, market conditions…"
          style={{
            flex: 1, background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 6,
            padding: '10px 14px', color: 'var(--text)', fontFamily: 'Space Mono,monospace', fontSize: 12,
            outline: 'none',
          }}
          disabled={aiLoading}
        />
        <button
          onClick={sendMessage}
          disabled={aiLoading || !input.trim()}
          style={{
            background: 'rgba(0,245,200,0.1)', border: '1px solid rgba(0,245,200,0.3)',
            borderRadius: 6, padding: '10px 20px', color: 'var(--accent)',
            fontFamily: 'Space Mono,monospace', fontSize: 11, cursor: 'pointer',
            letterSpacing: '0.1em', opacity: (aiLoading || !input.trim()) ? 0.4 : 1,
          }}
        >
          SEND
        </button>
      </div>

      {/* Quick prompts */}
      <div style={{ display: 'flex', gap: 8, marginTop: 10, flexWrap: 'wrap' }}>
        {[
          'What are the best signals right now?',
          'Analyze my open positions',
          'Is the market bullish or bearish?',
          'What is the current risk level?',
          'Which pair has the best setup?',
        ].map(prompt => (
          <button key={prompt} onClick={() => setInput(prompt)}
            style={{
              padding: '4px 10px', borderRadius: 4, border: '1px solid var(--border)',
              background: 'transparent', color: 'var(--muted)',
              fontFamily: 'Space Mono,monospace', fontSize: 10, cursor: 'pointer',
            }}>
            {prompt}
          </button>
        ))}
      </div>
    </div>
  );
};

function generateFallbackResponse(question: string, ctx: Record<string, unknown>): string {
  const q = question.toLowerCase();
  const ctxData = ctx as {
    marketData: Array<{ pair: string; price: string; change24h: string }>;
    openPositions: Array<{ pair: string; direction: string; pnl: string }>;
    portfolioMetrics: { winRate: string; totalPnL: string; totalTrades: number };
    session: string;
    recentSignals: Array<{ pair: string; direction: string; grade: string; reason: string; confluenceCount?: number }>;
  };

  if (q.includes('signal') || q.includes('best')) {
    const sigs = ctxData.recentSignals || [];
    if (sigs.length === 0) return '📡 No signals have been generated yet. The system is analyzing candle data — signals appear when CHoCH + Order Block + EMA confluence conditions are met. This typically takes a few minutes after initial data load.';
    const topSig = sigs.find(s => s.grade === 'A') || sigs[0];
    return `📊 **Top Signal Analysis**\n\nHighest quality signal: **${topSig.pair} ${topSig.direction}** (Grade ${topSig.grade})\nReason: ${topSig.reason}\n\nAll recent signals:\n${sigs.map(s => `• ${s.pair} ${s.direction} [${s.grade}] — ${s.confluenceCount}/5 confluence`).join('\n')}\n\n💡 Focus on Grade A signals with 4+ confluence factors for highest probability setups.`;
  }

  if (q.includes('position') || q.includes('portfolio')) {
    const pos = ctxData.openPositions || [];
    const metrics = ctxData.portfolioMetrics;
    if (pos.length === 0) return `📂 **Portfolio Status**\n\nNo open positions currently. Win rate: ${metrics.winRate} | Total P&L: ${metrics.totalPnL} | ${metrics.totalTrades} closed trades.\n\nGrade A and B signals will automatically open positions with $50 risk per trade.`;
    return `📂 **Open Positions (${pos.length})**\n\n${pos.map(p => `• **${p.pair}** ${p.direction}: P&L = ${p.pnl}`).join('\n')}\n\nPortfolio: ${metrics.winRate} win rate | ${metrics.totalPnL} total P&L`;
  }

  if (q.includes('bull') || q.includes('bear') || q.includes('market')) {
    const mkt = ctxData.marketData || [];
    const gainers = mkt.filter(m => parseFloat(m.change24h) > 0);
    const losers = mkt.filter(m => parseFloat(m.change24h) < 0);
    const sentiment = gainers.length > losers.length ? 'BULLISH' : 'BEARISH';
    return `🌐 **Market Sentiment: ${sentiment}**\n\n${gainers.length} pairs gaining vs ${losers.length} declining in the last 24h.\n\nSession: ${ctxData.session}\n\nTop movers:\n${mkt.slice(0, 4).map(m => `• ${m.pair}: ${m.price} (${m.change24h})`).join('\n')}\n\n💡 ${sentiment === 'BULLISH' ? 'Favor LONG setups with bullish CHoCH confirmation.' : 'Favor SHORT setups with bearish CHoCH confirmation.'}`;
  }

  if (q.includes('risk')) {
    const pos = ctxData.openPositions || [];
    return `⚠️ **Risk Assessment**\n\nOpen positions: ${pos.length}\nCorrelated exposure: ${pos.filter(p => p.direction === 'LONG').length} LONG, ${pos.filter(p => p.direction === 'SHORT').length} SHORT\n\nKey risks:\n• Avoid >3 positions in same direction simultaneously\n• Keep total exposure <5% of portfolio\n• Grade C signals carry higher false-positive risk\n\n💡 Risk metrics update in real-time from live position P&L.`;
  }

  return `🤖 **QUANT·AI Analysis**\n\nI'm analyzing your question: "${question}"\n\nDashboard status:\n• ${ctxData.marketData?.length || 0} pairs being monitored\n• ${ctxData.openPositions?.length || 0} open positions\n• ${ctxData.recentSignals?.length || 0} recent signals\n• Session: ${ctxData.session}\n\nSet VITE_OPENROUTER_KEY in .env for full AI-powered analysis with GPT-4.`;
}

export default AIPanel;
