import React, { useContext } from 'react';
import { AppContext } from '../App';

export default function MetricsPanel() {
  const { metrics, zones, reservoir } = useContext(AppContext);

  // Compute zone health from zones data if metrics not available
  const criticalCount = zones.filter(z => (z.water_level_pct || 0) < 30).length;
  const goodCount = zones.filter(z => (z.water_level_pct || 0) >= 60).length;

  const totalReward = metrics?.performance?.total_reward ?? 0;
  const efficiency = metrics?.performance?.efficiency_score ?? 
    Math.round(zones.reduce((s, z) => s + (z.water_level_pct || 0), 0) / Math.max(zones.length, 1));
  const fairness = metrics?.performance?.fairness_index ?? 
    Math.round(100 - (criticalCount / Math.max(zones.length, 1)) * 100);
  const totalShortage = metrics?.shortage?.total_shortage ?? 0;
  const totalCost = metrics?.cost?.total_cost ?? 0;
  const steps = metrics?.history?.steps ?? 0;

  const items = [
    { label: 'Total Reward', value: totalReward.toFixed(1), unit: 'pts', color: totalReward >= 0 ? '#22c55e' : '#ef4444', icon: '⭐' },
    { label: 'Efficiency', value: efficiency.toFixed(1), unit: '%', color: efficiency >= 70 ? '#22c55e' : efficiency >= 40 ? '#f59e0b' : '#ef4444', icon: '⚡' },
    { label: 'Fairness Index', value: fairness.toFixed(0), unit: '/100', color: fairness >= 70 ? '#22c55e' : '#f59e0b', icon: '⚖️' },
    { label: 'Shortage', value: totalShortage.toFixed(0), unit: 'kL', color: totalShortage > 5000 ? '#ef4444' : '#f59e0b', icon: '⚠️' },
    { label: 'Tanker Cost', value: totalCost.toFixed(0), unit: '₹k', color: '#94a3b8', icon: '🚛' },
    { label: 'Reservoir', value: (reservoir || 0).toFixed(0), unit: '%', color: reservoir > 50 ? '#22c55e' : reservoir > 25 ? '#f59e0b' : '#ef4444', icon: '🏊' },
    { label: 'Critical Zones', value: criticalCount, unit: `/${zones.length}`, color: criticalCount > 0 ? '#ef4444' : '#22c55e', icon: '🔴' },
    { label: 'Sim Steps', value: steps, unit: '', color: '#00d4ff', icon: '🔄' },
  ];

  return (
    <div className="card">
      <div className="card-header">
        <span className="card-title">📈 Performance Metrics</span>
      </div>
      <div className="card-body">
        <div className="metric-grid">
          {items.map(item => (
            <div key={item.label} className="metric-item">
              <div className="metric-label">{item.icon} {item.label}</div>
              <div className="metric-value" style={{ color: item.color }}>
                {typeof item.value === 'number' ? item.value.toLocaleString() : item.value}
                <span style={{ fontSize: 12, color: '#64748b' }}>{item.unit}</span>
              </div>
            </div>
          ))}
        </div>

        {/* Zone health bar */}
        <div style={{ marginTop: 14, padding: '10px 12px', background: 'rgba(255,255,255,0.03)', borderRadius: 8, border: '1px solid #1e3a5f' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6, fontSize: 11, color: '#64748b' }}>
            <span>Zone Distribution</span>
            <span>{criticalCount} critical · {zones.length - criticalCount - goodCount} warning · {goodCount} good</span>
          </div>
          <div style={{ display: 'flex', height: 8, borderRadius: 4, overflow: 'hidden', gap: 1 }}>
            <div style={{ flex: criticalCount, background: '#ef4444', minWidth: criticalCount > 0 ? 4 : 0 }} />
            <div style={{ flex: zones.length - criticalCount - goodCount, background: '#f59e0b', minWidth: (zones.length - criticalCount - goodCount) > 0 ? 4 : 0 }} />
            <div style={{ flex: goodCount, background: '#22c55e', minWidth: goodCount > 0 ? 4 : 0 }} />
          </div>
        </div>
      </div>
    </div>
  );
}
