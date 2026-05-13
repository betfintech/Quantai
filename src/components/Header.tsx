import React, { useState, useEffect } from 'react';

const Header: React.FC = () => {
  const [time, setTime] = useState(new Date());

  useEffect(() => {
    const iv = setInterval(() => setTime(new Date()), 1000);
    return () => clearInterval(iv);
  }, []);

  const utcH = time.getUTCHours();
  const session = utcH < 8 ? 'Asian' : utcH < 16 ? 'European' : 'American';

  const pad = (n: number) => String(n).padStart(2, '0');
  const clockStr = `${pad(time.getUTCHours())}:${pad(time.getUTCMinutes())}:${pad(time.getUTCSeconds())} UTC`;

  return (
    <header style={{
      display: 'flex', alignItems: 'center', justifyContent: 'space-between',
      padding: '24px 0 20px', borderBottom: '1px solid var(--border)', marginBottom: 20,
      flexWrap: 'wrap', gap: 12,
    }}>
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 12 }}>
        <div style={{ fontFamily: 'Syne,sans-serif', fontSize: 22, fontWeight: 800, letterSpacing: '0.1em', color: 'var(--accent)', textShadow: '0 0 24px rgba(0,245,200,0.5)' }}>
          QUANT·AI
        </div>
        <div style={{ fontSize: 10, color: 'var(--muted)', letterSpacing: '0.3em', textTransform: 'uppercase' }}>
          Autonomous Trading Intelligence
        </div>
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: 16, flexWrap: 'wrap' }}>
        <div style={{ fontSize: 11, color: 'var(--muted)', display: 'flex', alignItems: 'center', gap: 6 }}>
          <span style={{ color: 'var(--accent)' }}>●</span>
          <span>{session} Session</span>
        </div>
        <div style={{
          display: 'flex', alignItems: 'center', gap: 7,
          background: 'rgba(0,232,122,0.08)', border: '1px solid rgba(0,232,122,0.25)',
          borderRadius: 20, padding: '5px 14px', fontSize: 11, color: '#00e87a', letterSpacing: '0.15em',
        }}>
          <div style={{
            width: 7, height: 7, borderRadius: '50%', background: '#00e87a',
            boxShadow: '0 0 8px #00e87a',
            animation: 'pulse 1.8s ease-in-out infinite',
          }} />
          SYSTEM ACTIVE
        </div>
        <div style={{ fontSize: 11, color: 'var(--muted)', fontVariantNumeric: 'tabular-nums', letterSpacing: '0.05em' }}>
          {clockStr}
        </div>
      </div>
    </header>
  );
};

export default Header;
