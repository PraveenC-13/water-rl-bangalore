import React, { useContext, useState } from 'react';
import { AppContext } from '../App';
import WeatherSelector from '../components/WeatherSelector';
import RLDecisionPanel from '../components/RLDecisionPanel';
import { resetSimulation } from '../utils/api';

const ZONE_NAMES = ['Whitefield','Yelahanka','Hebbal','Indiranagar','Electronic City','Kengeri','BTM Layout','KR Puram'];
const STATUS_COLOR = { critical: '#ef4444', warning: '#f59e0b', good: '#22c55e' };

export default function Simulation() {
  const { zones, weather, isRunning, handleSimulate, setZones } = useContext(AppContext);
  const [autoRun, setAutoRun] = useState(false);
  const [autoInterval, setAutoInterval] = useState(null);
  const [stepCount, setStepCount] = useState(0);

  const handleReset = async () => {
    try {
      await resetSimulation();
    } catch (e) {}
    setStepCount(0);
  };

  const toggleAutoRun = () => {
    if (autoRun) {
      clearInterval(autoInterval);
      setAutoInterval(null);
      setAutoRun(false);
    } else {
      setAutoRun(true);
      const interval = setInterval(() => {
        handleSimulate(1);
        setStepCount(s => s + 1);
      }, 1500);
      setAutoInterval(interval);
    }
  };

  return (
    <div className="page">
      <div style={{ marginBottom: 20 }}>
        <h1 className="page-title">RL Simulation Control</h1>
        <p className="page-sub">Configure weather scenarios and observe RL agent water allocation decisions</p>
      </div>

      <div className="sim-grid">
        {/* Left: Controls */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <WeatherSelector />

          {/* Simulation Controls */}
          <div className="card">
            <div className="card-header">
              <span className="card-title">⚙️ Simulation Controls</span>
              <span style={{ fontFamily: 'JetBrains Mono, monospace', fontSize: 10, color: '#00d4ff' }}>
                STEP {stepCount}
              </span>
            </div>
            <div className="card-body" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <button className="btn btn-primary" onClick={() => { handleSimulate(1); setStepCount(s => s+1); }} disabled={isRunning} style={{ width: '100%', justifyContent: 'center' }}>
                {isRunning ? '⏳ Running...' : '▶ Run 1 Step'}
              </button>
              <button className="btn btn-ghost" onClick={() => { handleSimulate(5); setStepCount(s => s+5); }} disabled={isRunning} style={{ width: '100%', justifyContent: 'center' }}>
                ⏩ Run 5 Steps
              </button>
              <button className="btn btn-ghost" onClick={() => { handleSimulate(10); setStepCount(s => s+10); }} disabled={isRunning} style={{ width: '100%', justifyContent: 'center' }}>
                ⏭ Run 10 Steps
              </button>
              <button
                className={`btn ${autoRun ? 'btn-danger' : 'btn-ghost'}`}
                onClick={toggleAutoRun}
                style={{ width: '100%', justifyContent: 'center' }}
              >
                {autoRun ? '⏹ Stop Auto-Run' : '🔄 Auto-Run (1.5s)'}
              </button>
              <div style={{ height: 1, background: '#1e3a5f', margin: '4px 0' }} />
              <button className="btn btn-danger" onClick={handleReset} style={{ width: '100%', justifyContent: 'center' }}>
                🔁 Reset Simulation
              </button>
            </div>
          </div>

          {/* RL Info */}
          <div className="card">
            <div className="card-header">
              <span className="card-title">🧠 Agent Info</span>
            </div>
            <div className="card-body" style={{ fontSize: 12, color: '#94a3b8', display: 'flex', flexDirection: 'column', gap: 8 }}>
              {[
                ['Algorithm', 'DQN (Deep Q-Network)'],
                ['State Space', '26-dimensional'],
                ['Action Space', '24 discrete actions'],
                ['Network', '[128, 128, 64]'],
                ['Trained On', `${weather} scenario`],
                ['Reward', '+10 balanced, -20 empty'],
              ].map(([k, v]) => (
                <div key={k} style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span style={{ color: '#475569' }}>{k}</span>
                  <span style={{ fontFamily: 'JetBrains Mono, monospace', color: '#00d4ff', fontSize: 11 }}>{v}</span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Right: Zone Allocation Table + Decision Panel */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {/* Zone Allocation Matrix */}
          <div className="card">
            <div className="card-header">
              <span className="card-title">💧 Zone Water Allocation Matrix</span>
            </div>
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
                <thead>
                  <tr style={{ borderBottom: '1px solid #1e3a5f' }}>
                    {['Zone', 'Level %', 'Demand', 'Supply', 'Shortage', 'Status', 'Action'].map(h => (
                      <th key={h} style={{ padding: '10px 12px', textAlign: 'left', color: '#475569', fontWeight: 600, fontSize: 10, textTransform: 'uppercase', letterSpacing: 0.5, whiteSpace: 'nowrap' }}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {zones.map(zone => {
                    const pct = zone.water_level_pct || 0;
                    const color = STATUS_COLOR[zone.status] || '#94a3b8';
                    const shortage = Math.max(0, (zone.demand || 0) - (zone.supply || 0));
                    const action = pct < 30 ? '🔴 CRITICAL' : pct < 60 ? '🟡 MAINTAIN' : '🟢 STABLE';

                    return (
                      <tr key={zone.id} style={{ borderBottom: '1px solid rgba(255,255,255,0.04)' }}>
                        <td style={{ padding: '10px 12px', fontWeight: 600, color: '#e2e8f0' }}>{zone.name}</td>
                        <td style={{ padding: '10px 12px' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                            <div style={{ width: 40, height: 4, background: 'rgba(255,255,255,0.08)', borderRadius: 2, overflow: 'hidden' }}>
                              <div style={{ width: `${pct}%`, height: '100%', background: color }} />
                            </div>
                            <span style={{ fontFamily: 'JetBrains Mono, monospace', color }}>{pct.toFixed(1)}%</span>
                          </div>
                        </td>
                        <td style={{ padding: '10px 12px', fontFamily: 'JetBrains Mono, monospace', color: '#94a3b8' }}>{(zone.demand || 0).toLocaleString()}</td>
                        <td style={{ padding: '10px 12px', fontFamily: 'JetBrains Mono, monospace', color: '#94a3b8' }}>{(zone.supply || 0).toLocaleString()}</td>
                        <td style={{ padding: '10px 12px', fontFamily: 'JetBrains Mono, monospace', color: shortage > 0 ? '#ef4444' : '#22c55e' }}>
                          {shortage > 0 ? `-${shortage.toLocaleString()}` : '0'}
                        </td>
                        <td style={{ padding: '10px 12px' }}>
                          <span style={{ fontSize: 10, fontWeight: 600, color, background: `${color}15`, padding: '2px 6px', borderRadius: 4, textTransform: 'uppercase' }}>
                            {zone.status}
                          </span>
                        </td>
                        <td style={{ padding: '10px 12px', fontSize: 11, color: '#94a3b8' }}>{action}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          <RLDecisionPanel />
        </div>
      </div>
    </div>
  );
}
