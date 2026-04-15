import React, { useContext } from 'react';
import { AppContext } from '../App';

const WEATHER_CONFIG = {
  normal:     { icon: '🌤️', name: 'Normal',      temp: '28°C', color: '#22c55e', desc: 'Standard conditions' },
  heatwave:   { icon: '🔥', name: 'Heatwave',    temp: '42°C', color: '#ef4444', desc: '+85% demand surge' },
  drought:    { icon: '🏜️', name: 'Drought',     temp: '35°C', color: '#f97316', desc: 'Critical water scarcity' },
  heavy_rain: { icon: '⛈️', name: 'Heavy Rain',  temp: '22°C', color: '#3b82f6', desc: 'High reservoir levels' },
};

export default function WeatherSelector() {
  const { weather, handleWeatherChange } = useContext(AppContext);

  return (
    <div className="card">
      <div className="card-header">
        <span className="card-title">☁️ Weather Scenario</span>
      </div>
      <div className="card-body">
        <div className="weather-grid">
          {Object.entries(WEATHER_CONFIG).map(([key, cfg]) => {
            const isActive = weather === key;
            return (
              <button
                key={key}
                className={`weather-btn ${isActive ? 'active' : ''}`}
                onClick={() => handleWeatherChange(key)}
                style={{
                  borderColor: isActive ? cfg.color : undefined,
                  background: isActive ? `${cfg.color}18` : undefined,
                  boxShadow: isActive ? `0 0 12px ${cfg.color}30` : undefined,
                }}
              >
                <div className="weather-icon">{cfg.icon}</div>
                <div className="weather-name" style={{ color: isActive ? cfg.color : undefined }}>{cfg.name}</div>
                <div className="weather-temp">{cfg.temp}</div>
                <div style={{ fontSize: 10, color: '#475569', marginTop: 2 }}>{cfg.desc}</div>
              </button>
            );
          })}
        </div>

        {/* Active weather info */}
        <div style={{
          marginTop: 12,
          padding: '10px 12px',
          background: 'rgba(255,255,255,0.03)',
          borderRadius: 8,
          border: '1px solid #1e3a5f',
          fontSize: 12,
          color: '#94a3b8',
          display: 'flex',
          alignItems: 'center',
          gap: 8
        }}>
          <span style={{ fontSize: 16 }}>{WEATHER_CONFIG[weather]?.icon}</span>
          <div>
            <div style={{ color: WEATHER_CONFIG[weather]?.color, fontWeight: 600, fontSize: 13 }}>
              {WEATHER_CONFIG[weather]?.name} Mode Active
            </div>
            <div>{WEATHER_CONFIG[weather]?.desc}</div>
          </div>
        </div>
      </div>
    </div>
  );
}
