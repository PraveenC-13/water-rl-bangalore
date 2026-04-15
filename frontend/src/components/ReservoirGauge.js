import React, { useContext } from 'react';
import { AppContext } from '../App';

export default function ReservoirGauge() {
  const { reservoir, weather } = useContext(AppContext);
  const level = reservoir || 0;
  const color = level > 60 ? '#22c55e' : level > 30 ? '#f59e0b' : '#ef4444';

  const WEATHER_TEMP = { normal: 28, heatwave: 42, drought: 35, heavy_rain: 22 };
  const temp = WEATHER_TEMP[weather] || 28;

  return (
    <div className="card">
      <div className="card-header">
        <span className="card-title">🏊 Reservoir Status</span>
        <span style={{ fontFamily: 'JetBrains Mono, monospace', fontSize: 11, color }}>
          {level.toFixed(1)}%
        </span>
      </div>
      <div className="card-body">
        {/* Tank visual */}
        <div className="reservoir-tank" style={{ marginBottom: 12 }}>
          <div
            className="reservoir-fill"
            style={{
              height: `${level}%`,
              background: `linear-gradient(180deg, ${color}90, ${color})`,
            }}
          >
            {/* Wave effect */}
            <div style={{
              position: 'absolute',
              top: -4,
              left: 0,
              right: 0,
              height: 8,
              background: `${color}80`,
              borderRadius: '50% 50% 0 0',
            }} />
          </div>
          <div className="reservoir-label" style={{ color }}>
            {level.toFixed(0)}%
          </div>
        </div>

        {/* Stats */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, fontSize: 12 }}>
          {[
            { label: 'Level', value: `${level.toFixed(1)}%`, color },
            { label: 'Status', value: level > 60 ? 'HEALTHY' : level > 30 ? 'MODERATE' : 'CRITICAL', color },
            { label: 'Temperature', value: `${temp}°C`, color: temp > 38 ? '#ef4444' : '#94a3b8' },
            { label: 'Capacity', value: '100,000 kL', color: '#94a3b8' },
          ].map(s => (
            <div key={s.label} style={{ background: 'rgba(255,255,255,0.03)', borderRadius: 6, padding: '7px 10px', border: '1px solid #1e3a5f' }}>
              <div style={{ fontSize: 10, color: '#475569', textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 2 }}>{s.label}</div>
              <div style={{ fontFamily: 'JetBrains Mono, monospace', fontWeight: 700, color: s.color, fontSize: 13 }}>{s.value}</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
