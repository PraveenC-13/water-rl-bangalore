import React, { useState, useEffect, useCallback } from 'react';
import { BrowserRouter as Router, Routes, Route, NavLink } from 'react-router-dom';
import Dashboard from './pages/Dashboard';
import Simulation from './pages/Simulation';
import Analytics from './pages/Analytics';
import { fetchZones, fetchWeather, setWeather as apiSetWeather, simulate, fetchMetrics } from './utils/api';
import './index.css';

export const AppContext = React.createContext(null);

export default function App() {
  const [zones, setZones] = useState([]);
  const [weather, setWeatherState] = useState('normal');
  const [weatherScenarios, setWeatherScenarios] = useState({});
  const [metrics, setMetrics] = useState(null);
  const [decisions, setDecisions] = useState([]);
  const [isRunning, setIsRunning] = useState(false);
  const [reservoir, setReservoir] = useState(75);
  const [loading, setLoading] = useState(true);

  // Initialize data
  useEffect(() => {
    Promise.all([fetchZones(), fetchWeather()])
      .then(([zonesData, weatherData]) => {
        setZones(zonesData.zones || []);
        setReservoir(zonesData.reservoir || 75);
        setWeatherScenarios(weatherData.scenarios || {});
        setWeatherState(weatherData.current || 'normal');
      })
      .catch(() => {
        // Use fallback mock data when backend not available
        setZones(MOCK_ZONES);
        setWeatherScenarios(MOCK_WEATHER);
      })
      .finally(() => setLoading(false));
  }, []);

  // Change weather
  const handleWeatherChange = useCallback(async (newWeather) => {
    setWeatherState(newWeather);
    try {
      await apiSetWeather(newWeather);
      const data = await fetchZones();
      setZones(data.zones || []);
      setReservoir(data.reservoir || 75);
    } catch (e) {
      // Apply mock weather transformation
      const scenario = MOCK_WEATHER[newWeather];
      if (scenario) {
        setZones(prev => prev.map(z => ({
          ...z,
          demand: Math.round(z.demand * scenario.demand_multiplier),
          water_level_pct: Math.max(5, Math.min(100, z.water_level_pct * (newWeather === 'heavy_rain' ? 1.2 : newWeather === 'drought' ? 0.6 : newWeather === 'heatwave' ? 0.75 : 1))),
          status: z.water_level_pct < 30 ? 'critical' : z.water_level_pct < 60 ? 'warning' : 'good'
        })));
        setReservoir(Math.round(scenario.reservoir_level * 100));
      }
    }
    setDecisions([]);
  }, []);

  // Run simulation step
  const handleSimulate = useCallback(async (steps = 1) => {
    setIsRunning(true);
    try {
      const result = await simulate(steps, weather);
      if (result.zones) setZones(result.zones);
      if (result.reservoir !== undefined) setReservoir(result.reservoir);
      if (result.decisions) setDecisions(prev => [...result.decisions, ...prev].slice(0, 50));
      const m = await fetchMetrics();
      setMetrics(m);
    } catch (e) {
      // Mock simulation
      setZones(prev => prev.map(z => {
        const change = (Math.random() - 0.4) * 8;
        const newLevel = Math.max(5, Math.min(100, z.water_level_pct + change));
        return { ...z, water_level_pct: Math.round(newLevel * 10) / 10, status: newLevel < 30 ? 'critical' : newLevel < 60 ? 'warning' : 'good' };
      }));
      setDecisions(prev => [MOCK_DECISION(weather), ...prev].slice(0, 20));
    } finally {
      setIsRunning(false);
    }
  }, [weather]);

  const contextValue = {
    zones, setZones,
    weather, weatherScenarios,
    handleWeatherChange,
    metrics, decisions,
    isRunning, handleSimulate,
    reservoir, loading
  };

  return (
    <AppContext.Provider value={contextValue}>
      <Router>
        <div className="app-shell">
          {/* Header */}
          <header className="app-header">
            <div className="header-brand">
              <span className="brand-icon">💧</span>
              <div>
                <h1 className="brand-title">AquaRL Bangalore</h1>
                <p className="brand-sub">RL-Based Smart Water Distribution System</p>
              </div>
            </div>
            <nav className="app-nav">
              <NavLink to="/" end className={({isActive}) => isActive ? 'nav-link active' : 'nav-link'}>
                🗺️ Dashboard
              </NavLink>
              <NavLink to="/simulation" className={({isActive}) => isActive ? 'nav-link active' : 'nav-link'}>
                🤖 Simulation
              </NavLink>
              <NavLink to="/analytics" className={({isActive}) => isActive ? 'nav-link active' : 'nav-link'}>
                📊 Analytics
              </NavLink>
            </nav>
            <div className="header-status">
              <span className="status-dot" style={{background: isRunning ? '#f59e0b' : '#22c55e'}}></span>
              <span className="status-text">{isRunning ? 'Running...' : 'Ready'}</span>
              <span className="weather-badge">{WEATHER_ICONS[weather]} {weather.replace('_', ' ').toUpperCase()}</span>
            </div>
          </header>

          {/* Main Content */}
          <main className="app-main">
            <Routes>
              <Route path="/" element={<Dashboard />} />
              <Route path="/simulation" element={<Simulation />} />
              <Route path="/analytics" element={<Analytics />} />
            </Routes>
          </main>
        </div>
      </Router>
    </AppContext.Provider>
  );
}

const WEATHER_ICONS = { normal: '🌤️', heatwave: '🔥', drought: '🏜️', heavy_rain: '⛈️' };

const MOCK_ZONES = [
  { id:1, name:'Whitefield', lat:12.9698, lng:77.7499, water_level_pct:54, demand:5200, supply:2800, population:420000, area_type:'IT Hub', priority:'high', status:'warning' },
  { id:2, name:'Yelahanka', lat:13.1007, lng:77.5963, water_level_pct:80, demand:3100, supply:2500, population:280000, area_type:'Residential', priority:'medium', status:'good' },
  { id:3, name:'Hebbal', lat:13.0353, lng:77.5969, water_level_pct:33, demand:2800, supply:1800, population:210000, area_type:'Mixed', priority:'medium', status:'warning' },
  { id:4, name:'Indiranagar', lat:12.9784, lng:77.6408, water_level_pct:72, demand:4500, supply:3200, population:380000, area_type:'Commercial', priority:'high', status:'good' },
  { id:5, name:'Electronic City', lat:12.8399, lng:77.677, water_level_pct:24, demand:6000, supply:2200, population:510000, area_type:'IT Hub', priority:'high', status:'critical' },
  { id:6, name:'Kengeri', lat:12.9063, lng:77.4824, water_level_pct:42, demand:2400, supply:1900, population:195000, area_type:'Residential', priority:'low', status:'warning' },
  { id:7, name:'BTM Layout', lat:12.9165, lng:77.6101, water_level_pct:66, demand:3800, supply:2600, population:320000, area_type:'Mixed', priority:'medium', status:'good' },
  { id:8, name:'KR Puram', lat:13.0089, lng:77.6977, water_level_pct:35, demand:3500, supply:2100, population:290000, area_type:'Residential', priority:'medium', status:'warning' },
];

const MOCK_WEATHER = {
  normal:     { name:'Normal', temperature:28, demand_multiplier:1.0, reservoir_level:0.75, icon:'🌤️', color:'#22c55e' },
  heatwave:   { name:'Heatwave', temperature:42, demand_multiplier:1.85, reservoir_level:0.45, icon:'🔥', color:'#ef4444' },
  drought:    { name:'Drought', temperature:35, demand_multiplier:1.5, reservoir_level:0.22, icon:'🏜️', color:'#f97316' },
  heavy_rain: { name:'Heavy Rain', temperature:22, demand_multiplier:0.7, reservoir_level:0.95, icon:'⛈️', color:'#3b82f6' },
};

const ZONE_NAMES = ['Whitefield','Yelahanka','Hebbal','Indiranagar','Electronic City','Kengeri','BTM Layout','KR Puram'];
let mockStep = 0;
const MOCK_DECISION = (weather) => ({
  step: ++mockStep,
  timestamp: new Date().toISOString(),
  zone: ZONE_NAMES[Math.floor(Math.random() * 8)],
  allocation_level: ['Low (20%)', 'Medium (50%)', 'High (80%)'][Math.floor(Math.random() * 3)],
  allocation_pct: [20, 50, 80][Math.floor(Math.random() * 3)],
  reward: Math.round((Math.random() * 20 - 5) * 10) / 10,
  tanker_used: Math.random() > 0.7 ? 1 : 0,
  agent_type: 'Heuristic',
});
