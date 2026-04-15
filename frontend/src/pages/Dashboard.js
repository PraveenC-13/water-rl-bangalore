import React, { useContext } from 'react';
import { AppContext } from '../App';
import BangaloreMap from '../components/BangaloreMap';
import ZoneList from '../components/ZoneList';
import MetricsPanel from '../components/MetricsPanel';
import ReservoirGauge from '../components/ReservoirGauge';

export default function Dashboard() {
  const { zones, weather, isRunning, handleSimulate, loading } = useContext(AppContext);

  const criticalCount = zones.filter(z => (z.water_level_pct || 0) < 30).length;

  return (
    <div className="page">
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 20 }}>
        <div>
          <h1 className="page-title">Bangalore Water Distribution Dashboard</h1>
          <p className="page-sub">
            Real-time RL-optimized water allocation across {zones.length} zones
            {criticalCount > 0 && <span style={{ color: '#ef4444', fontWeight: 600 }}> · {criticalCount} zone{criticalCount > 1 ? 's' : ''} critical</span>}
          </p>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button
            className="btn btn-primary"
            onClick={() => handleSimulate(1)}
            disabled={isRunning}
          >
            {isRunning ? '⏳ Running...' : '▶ Run Step'}
          </button>
          <button
            className="btn btn-ghost"
            onClick={() => handleSimulate(5)}
            disabled={isRunning}
          >
            ⏩ Run 5 Steps
          </button>
        </div>
      </div>

      {loading ? (
        <div style={{ textAlign: 'center', padding: 60, color: '#475569' }}>
          <div style={{ fontSize: 40, marginBottom: 12 }}>💧</div>
          <div>Loading Bangalore water system...</div>
        </div>
      ) : (
        <div className="dashboard-grid">
          {/* Map - spans 2 rows */}
          <div className="dashboard-map" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <BangaloreMap />
            <MetricsPanel />
          </div>

          {/* Right column */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <ReservoirGauge />
            <ZoneList />
          </div>
        </div>
      )}
    </div>
  );
}
