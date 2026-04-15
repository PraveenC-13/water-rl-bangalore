import React, { useContext } from 'react';
import { AppContext } from '../App';

const ALLOC_COLOR = {
  'Low (20%)': '#64748b',
  'Medium (50%)': '#f59e0b',
  'High (80%)': '#22c55e',
};

export default function RLDecisionPanel() {
  const { decisions, isRunning } = useContext(AppContext);

  return (
    <div className="card" style={{ height: '100%' }}>
      <div className="card-header">
        <span className="card-title">🤖 RL Agent Decisions</span>
        <span style={{
          fontSize: 10,
          fontFamily: 'JetBrains Mono, monospace',
          color: '#22c55e',
          background: 'rgba(34,197,94,0.12)',
          padding: '2px 7px',
          borderRadius: 10,
          border: '1px solid rgba(34,197,94,0.25)'
        }}>
          {decisions.length > 0 ? 'DQN / Heuristic' : 'Idle'}
        </span>
      </div>

      {decisions.length === 0 ? (
        <div style={{
          padding: 24,
          textAlign: 'center',
          color: '#475569',
          fontSize: 13
        }}>
          <div style={{ fontSize: 32, marginBottom: 8 }}>🤖</div>
          <div>Run the simulation to see RL agent decisions</div>
          <div style={{ fontSize: 11, marginTop: 4 }}>Agent will optimize water allocation across all zones</div>
        </div>
      ) : (
        <>
          {/* Latest decision highlight */}
          {decisions[0] && (
            <div style={{
              margin: '12px',
              padding: '12px',
              background: 'rgba(0,212,255,0.06)',
              border: '1px solid rgba(0,212,255,0.2)',
              borderRadius: 10,
              animation: 'slideUp 0.3s ease-out'
            }}>
              <div style={{ fontSize: 11, color: '#64748b', marginBottom: 6, textTransform: 'uppercase', letterSpacing: 1 }}>
                Latest Decision — Step {decisions[0].step}
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <span style={{ fontSize: 16 }}>💧</span>
                <span style={{ fontWeight: 700, color: '#00d4ff', fontSize: 15 }}>{decisions[0].zone}</span>
                <span style={{ fontSize: 12, color: '#94a3b8' }}>→</span>
                <span style={{
                  fontSize: 12,
                  fontWeight: 600,
                  color: ALLOC_COLOR[decisions[0].allocation_level] || '#94a3b8',
                  background: `${ALLOC_COLOR[decisions[0].allocation_level]}20`,
                  padding: '2px 8px',
                  borderRadius: 6
                }}>
                  {decisions[0].allocation_level}
                </span>
                {decisions[0].tanker_used > 0 && (
                  <span style={{ fontSize: 11, color: '#f59e0b', background: 'rgba(245,158,11,0.12)', padding: '2px 7px', borderRadius: 6 }}>
                    🚛 Tanker Deployed
                  </span>
                )}
                <span style={{
                  marginLeft: 'auto',
                  fontFamily: 'JetBrains Mono, monospace',
                  fontSize: 12,
                  fontWeight: 700,
                  color: decisions[0].reward >= 0 ? '#22c55e' : '#ef4444'
                }}>
                  {decisions[0].reward >= 0 ? '+' : ''}{decisions[0].reward}
                </span>
              </div>
              {decisions[0].zone_levels && (
                <div style={{ marginTop: 8, display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                  {decisions[0].zone_levels.map((lvl, i) => {
                    const color = lvl < 30 ? '#ef4444' : lvl < 60 ? '#f59e0b' : '#22c55e';
                    return (
                      <div key={i} style={{
                        width: 28,
                        height: 20,
                        borderRadius: 4,
                        background: `${color}30`,
                        border: `1px solid ${color}60`,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontSize: 8,
                        fontFamily: 'JetBrains Mono, monospace',
                        color
                      }}>
                        {Math.round(lvl)}%
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* Decision log */}
          <div className="decision-log" style={{ borderTop: '1px solid #1e3a5f' }}>
            {decisions.slice(0, 15).map((d, i) => (
              <div key={i} className="decision-item">
                <span className="decision-step">#{d.step}</span>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <span className="decision-zone">{d.zone}</span>
                  <span className="decision-alloc"> → {d.allocation_level}</span>
                  {d.tanker_used > 0 && <span style={{ color: '#f59e0b', fontSize: 10 }}> 🚛</span>}
                </div>
                <span className="decision-reward" style={{ color: d.reward >= 0 ? '#22c55e' : '#ef4444' }}>
                  {d.reward >= 0 ? '+' : ''}{d.reward}
                </span>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
