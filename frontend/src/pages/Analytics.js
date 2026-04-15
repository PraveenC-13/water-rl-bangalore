import React, { useContext, useState, useEffect } from 'react';
import { AppContext } from '../App';
import {
  LineChart, Line, BarChart, Bar, RadarChart, Radar, PolarGrid,
  PolarAngleAxis, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  PieChart, Pie, Cell, Legend
} from 'recharts';

const STATUS_COLOR = { critical: '#ef4444', warning: '#f59e0b', good: '#22c55e' };

const CustomTooltip = ({ active, payload, label }) => {
  if (!active || !payload?.length) return null;
  return (
    <div style={{
      background: '#112240', border: '1px solid #1e3a5f', borderRadius: 8,
      padding: '8px 12px', fontSize: 12
    }}>
      <div style={{ color: '#64748b', marginBottom: 4 }}>Step {label}</div>
      {payload.map((p, i) => (
        <div key={i} style={{ color: p.color, fontFamily: 'JetBrains Mono, monospace' }}>
          {p.name}: {typeof p.value === 'number' ? p.value.toFixed(2) : p.value}
        </div>
      ))}
    </div>
  );
};

export default function Analytics() {
  const { zones, metrics, decisions, weather } = useContext(AppContext);
  const [rewardHistory, setRewardHistory] = useState([]);
  const [shortageHistory, setShortageHistory] = useState([]);

  // Build chart data from decisions
  useEffect(() => {
    if (decisions.length > 0) {
      const reversed = [...decisions].reverse();
      setRewardHistory(reversed.slice(-30).map((d, i) => ({
        step: d.step || i,
        reward: d.reward || 0,
        cumulative: reversed.slice(0, reversed.indexOf(d) + 1).reduce((s, x) => s + (x.reward || 0), 0)
      })));
    }
  }, [decisions]);

  // Zone bar chart data
  const zoneBarData = zones.map(z => ({
    name: z.name.split(' ')[0],
    level: z.water_level_pct || 0,
    demand: Math.round((z.demand || 0) / 100),
    supply: Math.round((z.supply || 0) / 100),
    shortage: Math.max(0, Math.round(((z.demand || 0) - (z.supply || 0)) / 100)),
  }));

  // Radar data for zone health
  const radarData = zones.map(z => ({
    zone: z.name.split(' ')[0],
    level: z.water_level_pct || 0,
    fullMark: 100
  }));

  // Pie chart for zone status distribution
  const criticalCount = zones.filter(z => (z.water_level_pct || 0) < 30).length;
  const warningCount = zones.filter(z => { const p = z.water_level_pct || 0; return p >= 30 && p < 60; }).length;
  const goodCount = zones.filter(z => (z.water_level_pct || 0) >= 60).length;
  const pieData = [
    { name: 'Critical (<30%)', value: criticalCount, color: '#ef4444' },
    { name: 'Warning (30-60%)', value: warningCount, color: '#f59e0b' },
    { name: 'Good (>60%)', value: goodCount, color: '#22c55e' },
  ].filter(d => d.value > 0);

  // Decision zone frequency
  const zoneFreq = {};
  decisions.forEach(d => { zoneFreq[d.zone] = (zoneFreq[d.zone] || 0) + 1; });
  const freqData = Object.entries(zoneFreq).map(([zone, count]) => ({
    zone: zone.split(' ')[0],
    count
  })).sort((a, b) => b.count - a.count);

  // Metrics summary
  const efficiency = metrics?.performance?.efficiency_score ?? Math.round(zones.reduce((s, z) => s + (z.water_level_pct || 0), 0) / Math.max(zones.length, 1));
  const fairness = metrics?.performance?.fairness_index ?? (100 - criticalCount * 12);
  const totalReward = metrics?.performance?.total_reward ?? decisions.reduce((s, d) => s + (d.reward || 0), 0);

  return (
    <div className="page">
      <div style={{ marginBottom: 20 }}>
        <h1 className="page-title">Analytics & Performance</h1>
        <p className="page-sub">Deep analysis of RL agent performance and water distribution efficiency across Bangalore zones</p>
      </div>

      {/* KPI Strip */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 12, marginBottom: 20 }}>
        {[
          { label: 'Total RL Reward', value: totalReward.toFixed(1), unit: 'pts', icon: '⭐', color: totalReward >= 0 ? '#22c55e' : '#ef4444' },
          { label: 'System Efficiency', value: efficiency.toFixed(1), unit: '%', icon: '⚡', color: efficiency >= 70 ? '#22c55e' : '#f59e0b' },
          { label: 'Fairness Score', value: Math.max(0, fairness).toFixed(0), unit: '/100', icon: '⚖️', color: '#00d4ff' },
          { label: 'Decisions Made', value: decisions.length, unit: '', icon: '🤖', color: '#a78bfa' },
        ].map(k => (
          <div key={k.label} className="card" style={{ padding: 16 }}>
            <div style={{ fontSize: 11, color: '#475569', textTransform: 'uppercase', letterSpacing: 1, marginBottom: 8 }}>
              {k.icon} {k.label}
            </div>
            <div style={{ fontFamily: 'JetBrains Mono, monospace', fontSize: 28, fontWeight: 800, color: k.color, lineHeight: 1 }}>
              {k.value}
              <span style={{ fontSize: 13, color: '#64748b', fontWeight: 400 }}>{k.unit}</span>
            </div>
          </div>
        ))}
      </div>

      <div className="analytics-grid">
        {/* Reward History */}
        <div className="card">
          <div className="card-header">
            <span className="card-title">📈 Reward History</span>
            <span style={{ fontSize: 10, color: '#475569' }}>Last 30 steps</span>
          </div>
          <div className="card-body">
            {rewardHistory.length > 1 ? (
              <ResponsiveContainer width="100%" height={220}>
                <LineChart data={rewardHistory}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" />
                  <XAxis dataKey="step" stroke="#334155" tick={{ fontSize: 10 }} />
                  <YAxis stroke="#334155" tick={{ fontSize: 10 }} />
                  <Tooltip content={<CustomTooltip />} />
                  <Line type="monotone" dataKey="reward" stroke="#00d4ff" dot={false} strokeWidth={2} name="Reward" />
                  <Line type="monotone" dataKey="cumulative" stroke="#a78bfa" dot={false} strokeWidth={1.5} strokeDasharray="4 2" name="Cumulative" />
                </LineChart>
              </ResponsiveContainer>
            ) : (
              <EmptyChart label="Run simulation to see reward history" />
            )}
          </div>
        </div>

        {/* Zone Water Levels */}
        <div className="card">
          <div className="card-header">
            <span className="card-title">💧 Zone Water Levels</span>
          </div>
          <div className="card-body">
            <ResponsiveContainer width="100%" height={220}>
              <BarChart data={zoneBarData} barSize={16}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" />
                <XAxis dataKey="name" stroke="#334155" tick={{ fontSize: 10 }} />
                <YAxis domain={[0, 100]} stroke="#334155" tick={{ fontSize: 10 }} unit="%" />
                <Tooltip content={<CustomTooltip />} />
                {/* Reference lines */}
                <Bar dataKey="level" name="Level %" radius={[3, 3, 0, 0]}>
                  {zoneBarData.map((entry, i) => (
                    <Cell key={i} fill={entry.level < 30 ? '#ef4444' : entry.level < 60 ? '#f59e0b' : '#22c55e'} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
            {/* Threshold lines legend */}
            <div style={{ display: 'flex', gap: 12, marginTop: 8, fontSize: 10, color: '#475569' }}>
              <span>🔴 {'<'}30% Critical</span>
              <span>🟡 30-60% Warning</span>
              <span>🟢 {'>'} 60% Good</span>
            </div>
          </div>
        </div>

        {/* Demand vs Supply Comparison */}
        <div className="card">
          <div className="card-header">
            <span className="card-title">📊 Demand vs Supply (×100 kL)</span>
          </div>
          <div className="card-body">
            <ResponsiveContainer width="100%" height={220}>
              <BarChart data={zoneBarData} barGap={2} barSize={10}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" />
                <XAxis dataKey="name" stroke="#334155" tick={{ fontSize: 10 }} />
                <YAxis stroke="#334155" tick={{ fontSize: 10 }} />
                <Tooltip content={<CustomTooltip />} />
                <Legend wrapperStyle={{ fontSize: 11, color: '#94a3b8' }} />
                <Bar dataKey="demand" fill="#ef444460" stroke="#ef4444" strokeWidth={1} name="Demand" radius={[2, 2, 0, 0]} />
                <Bar dataKey="supply" fill="#22c55e60" stroke="#22c55e" strokeWidth={1} name="Supply" radius={[2, 2, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Zone Health Radar */}
        <div className="card">
          <div className="card-header">
            <span className="card-title">🎯 Zone Health Radar</span>
          </div>
          <div className="card-body">
            <ResponsiveContainer width="100%" height={220}>
              <RadarChart data={radarData} cx="50%" cy="50%" outerRadius={80}>
                <PolarGrid stroke="rgba(255,255,255,0.1)" />
                <PolarAngleAxis dataKey="zone" tick={{ fontSize: 10, fill: '#94a3b8' }} />
                <Radar name="Water Level" dataKey="level" stroke="#00d4ff" fill="#00d4ff" fillOpacity={0.15} strokeWidth={2} />
                <Tooltip content={<CustomTooltip />} />
              </RadarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Zone Status Pie */}
        <div className="card">
          <div className="card-header">
            <span className="card-title">🥧 Zone Status Distribution</span>
          </div>
          <div className="card-body" style={{ display: 'flex', alignItems: 'center', gap: 20 }}>
            <ResponsiveContainer width={180} height={180}>
              <PieChart>
                <Pie data={pieData} cx="50%" cy="50%" innerRadius={50} outerRadius={80} paddingAngle={3} dataKey="value">
                  {pieData.map((entry, i) => <Cell key={i} fill={entry.color} />)}
                </Pie>
                <Tooltip formatter={(val, name) => [`${val} zones`, name]} />
              </PieChart>
            </ResponsiveContainer>
            <div style={{ flex: 1 }}>
              {pieData.map(d => (
                <div key={d.name} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                    <div style={{ width: 10, height: 10, borderRadius: 2, background: d.color, flexShrink: 0 }} />
                    <span style={{ fontSize: 11, color: '#94a3b8' }}>{d.name}</span>
                  </div>
                  <span style={{ fontFamily: 'JetBrains Mono, monospace', fontSize: 13, fontWeight: 700, color: d.color }}>
                    {d.value} zone{d.value !== 1 ? 's' : ''}
                  </span>
                </div>
              ))}
              <div style={{ marginTop: 12, padding: '8px 10px', background: 'rgba(255,255,255,0.03)', borderRadius: 8, border: '1px solid #1e3a5f', fontSize: 11, color: '#64748b' }}>
                Weather: <span style={{ color: '#00d4ff', fontWeight: 600 }}>{weather.replace('_', ' ').toUpperCase()}</span>
              </div>
            </div>
          </div>
        </div>

        {/* Agent Decision Frequency */}
        <div className="card">
          <div className="card-header">
            <span className="card-title">🤖 Agent Focus Zones</span>
            <span style={{ fontSize: 10, color: '#475569' }}>{decisions.length} total decisions</span>
          </div>
          <div className="card-body">
            {freqData.length > 0 ? (
              <ResponsiveContainer width="100%" height={200}>
                <BarChart data={freqData} layout="vertical" barSize={14}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" horizontal={false} />
                  <XAxis type="number" stroke="#334155" tick={{ fontSize: 10 }} />
                  <YAxis type="category" dataKey="zone" stroke="#334155" tick={{ fontSize: 10 }} width={60} />
                  <Tooltip content={<CustomTooltip />} />
                  <Bar dataKey="count" fill="#0ea5e9" radius={[0, 3, 3, 0]} name="Decisions" />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <EmptyChart label="Run simulation to see agent zone decisions" />
            )}
          </div>
        </div>
      </div>

      {/* RL Formulation Reference */}
      <div className="card" style={{ marginTop: 16 }}>
        <div className="card-header">
          <span className="card-title">🧠 RL Problem Formulation</span>
        </div>
        <div className="card-body">
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 16, fontSize: 12 }}>
            {[
              {
                title: '📥 State Space (26D)',
                items: ['Zone water levels ×8', 'Zone demands ×8', 'Reservoir level', 'Temperature', 'Tanker availability'],
                color: '#0ea5e9'
              },
              {
                title: '🎮 Action Space (24D)',
                items: ['8 zones × 3 levels', 'Low allocation (20%)', 'Medium allocation (50%)', 'High allocation (80%)', 'Auto tanker deploy'],
                color: '#a78bfa'
              },
              {
                title: '🏆 Reward Function',
                items: ['+10 balanced distribution', '+5 no zone critically low', '-20 any zone empty', '-5 per tanker used', '-10 unfair (high Gini)'],
                color: '#22c55e'
              }
            ].map(section => (
              <div key={section.title} style={{ padding: '12px', background: 'rgba(255,255,255,0.03)', borderRadius: 8, border: `1px solid ${section.color}30` }}>
                <div style={{ fontWeight: 700, color: section.color, marginBottom: 10, fontSize: 13 }}>{section.title}</div>
                {section.items.map(item => (
                  <div key={item} style={{ color: '#94a3b8', marginBottom: 5, paddingLeft: 8, borderLeft: `2px solid ${section.color}40` }}>
                    {item}
                  </div>
                ))}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

function EmptyChart({ label }) {
  return (
    <div style={{ height: 200, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', color: '#334155', gap: 8 }}>
      <div style={{ fontSize: 28 }}>📊</div>
      <div style={{ fontSize: 12 }}>{label}</div>
    </div>
  );
}
