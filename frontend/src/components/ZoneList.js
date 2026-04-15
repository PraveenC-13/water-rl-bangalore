import React, { useContext, useState } from 'react';
import { AppContext } from '../App';

const STATUS_COLOR = { critical: '#ef4444', warning: '#f59e0b', good: '#22c55e' };
const STATUS_ICON = { critical: '🔴', warning: '🟡', good: '🟢' };

export default function ZoneList() {
  const { zones } = useContext(AppContext);
  const [sortBy, setSortBy] = useState('status');

  const sorted = [...zones].sort((a, b) => {
    if (sortBy === 'status') return (a.water_level_pct || 0) - (b.water_level_pct || 0);
    if (sortBy === 'name') return a.name.localeCompare(b.name);
    if (sortBy === 'demand') return (b.demand || 0) - (a.demand || 0);
    return 0;
  });

  return (
    <div className="card" style={{ height: '100%' }}>
      <div className="card-header">
        <span className="card-title">Zone Status</span>
        <select
          value={sortBy}
          onChange={e => setSortBy(e.target.value)}
          style={{
            background: 'rgba(255,255,255,0.05)',
            border: '1px solid #1e3a5f',
            borderRadius: 6,
            color: '#94a3b8',
            fontSize: 11,
            padding: '3px 6px',
            cursor: 'pointer'
          }}
        >
          <option value="status">Sort: Level</option>
          <option value="name">Sort: Name</option>
          <option value="demand">Sort: Demand</option>
        </select>
      </div>

      <div style={{ overflowY: 'auto', maxHeight: 380 }}>
        {sorted.map(zone => {
          const pct = zone.water_level_pct || 0;
          const color = STATUS_COLOR[zone.status] || '#94a3b8';
          const icon = STATUS_ICON[zone.status] || '⚪';
          const shortage = Math.max(0, (zone.demand || 0) - (zone.supply || 0));

          return (
            <div key={zone.id} className="zone-row">
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <span>{icon}</span>
                  <span className="zone-name" style={{ color }}>{zone.name}</span>
                  <span style={{ fontSize: 10, color: '#475569', background: 'rgba(255,255,255,0.04)', padding: '1px 5px', borderRadius: 4 }}>
                    {zone.area_type}
                  </span>
                </div>
                <span style={{
                  fontFamily: 'JetBrains Mono, monospace',
                  fontSize: 14,
                  fontWeight: 700,
                  color
                }}>
                  {pct.toFixed(1)}%
                </span>
              </div>

              {/* Level bar */}
              <div className="level-bar" style={{ marginBottom: 6 }}>
                <div
                  className="level-fill"
                  style={{
                    width: `${pct}%`,
                    background: `linear-gradient(90deg, ${color}60, ${color})`,
                  }}
                />
              </div>

              {/* Stats row */}
              <div className="zone-stats">
                <span>📊 Demand: {(zone.demand || 0).toLocaleString()}</span>
                <span>🚰 Supply: {(zone.supply || 0).toLocaleString()}</span>
                {shortage > 0 && <span style={{ color: '#ef4444' }}>⚠️ -{shortage.toLocaleString()}</span>}
                <span>👥 {((zone.population || 0) / 1000).toFixed(0)}k</span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
