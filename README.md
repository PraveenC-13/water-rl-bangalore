# 💧 AquaRL Bangalore — RL-Based Smart Water Distribution System

> An AI-powered water distribution optimization system for Bangalore using Deep Reinforcement Learning, real-time map visualization, and extreme weather simulation.

![Tech Stack](https://img.shields.io/badge/AI-Deep%20Q%20Network-blue) ![Backend](https://img.shields.io/badge/Backend-FastAPI-green) ![Frontend](https://img.shields.io/badge/Frontend-React%20%2B%20Leaflet-cyan) ![RL](https://img.shields.io/badge/RL-Stable--Baselines3-orange)

---

## 🗺️ Overview

This system uses **Deep Q-Learning (DQN)** to optimally allocate water across 8 Bangalore zones during extreme weather events (heatwaves, drought, heavy rain). The RL agent learns to:

- Minimize water shortage across all zones
- Reduce unnecessary tanker deployment costs
- Balance water distribution fairly (minimize Gini coefficient)
- Conserve reservoir levels

---

## 🏗️ Project Structure

```
water-rl-bangalore/
├── frontend/                    # React.js + Tailwind + Leaflet
│   ├── src/
│   │   ├── App.js               # Root app + global state
│   │   ├── pages/
│   │   │   ├── Dashboard.js     # Map + zone status view
│   │   │   ├── Simulation.js    # RL control panel
│   │   │   └── Analytics.js     # Charts + performance
│   │   ├── components/
│   │   │   ├── BangaloreMap.js  # Leaflet map with zone circles
│   │   │   ├── ZoneList.js      # Sortable zone status list
│   │   │   ├── WeatherSelector.js
│   │   │   ├── RLDecisionPanel.js
│   │   │   ├── MetricsPanel.js
│   │   │   └── ReservoirGauge.js
│   │   └── utils/api.js         # Backend API calls
│   └── public/index.html
│
├── backend/
│   ├── main.py                  # FastAPI app with all endpoints
│   └── requirements.txt
│
├── rl_model/
│   ├── environment.py           # Custom Gymnasium environment
│   ├── train.py                 # DQN training script
│   ├── models/                  # Saved .zip model files (auto-created)
│   └── __init__.py
│
├── dataset/
│   ├── zones.json               # Bangalore zone metadata
│   └── weather.json             # Weather scenario configs
│
├── docker-compose.yml
├── Dockerfile.backend
└── README.md
```

---

## ⚡ Quick Start

### Option A: Run Locally (Recommended for Development)

#### 1. Backend Setup

```bash
# Navigate to project root
cd water-rl-bangalore

# Create Python virtual environment
python -m venv venv
source venv/bin/activate        # Windows: venv\Scripts\activate

# Install dependencies
pip install -r backend/requirements.txt

# Start FastAPI backend
cd backend
uvicorn main:app --host 0.0.0.0 --port 8000 --reload
```

Backend runs at: **http://localhost:8000**  
API docs at: **http://localhost:8000/docs**

#### 2. Frontend Setup

```bash
# In a new terminal
cd water-rl-bangalore/frontend

# Install Node dependencies
npm install

# Start React development server
npm start
```

Frontend runs at: **http://localhost:3000**

#### 3. Train the RL Agent (Optional but Recommended)

```bash
# From project root, activate venv
source venv/bin/activate

# Train on normal weather (10,000 steps, ~2-3 min)
python rl_model/train.py --weather normal --steps 10000 --eval

# Train on heatwave scenario
python rl_model/train.py --weather heatwave --steps 15000 --eval

# Train all scenarios
python rl_model/train.py --all-weather --steps 10000

# Run a quick demo episode
python rl_model/train.py --demo --weather heatwave
```

Trained models saved to: `rl_model/models/dqn_{weather}.zip`

---

### Option B: Docker Compose

```bash
cd water-rl-bangalore

# Build and start all services
docker-compose up --build

# Access:
# Frontend → http://localhost:3000
# Backend  → http://localhost:8000
# API Docs → http://localhost:8000/docs
```

---

## 🔌 API Endpoints

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/` | Health check |
| GET | `/zones` | All zone water data |
| GET | `/weather` | Weather scenarios |
| POST | `/set-weather` | Change weather condition |
| POST | `/simulate` | Run RL agent N steps |
| GET | `/rl-decision` | Latest agent decision |
| GET | `/metrics` | Performance metrics |
| POST | `/reset` | Reset simulation |
| GET | `/training-status` | Model training status |
| POST | `/train` | Trigger training (async) |

### Example API calls:

```bash
# Get zone status
curl http://localhost:8000/zones

# Set weather to heatwave
curl -X POST http://localhost:8000/set-weather \
  -H "Content-Type: application/json" \
  -d '{"weather": "heatwave"}'

# Run 5 simulation steps
curl -X POST http://localhost:8000/simulate \
  -H "Content-Type: application/json" \
  -d '{"steps": 5}'

# Get metrics
curl http://localhost:8000/metrics
```

---

## 🤖 RL System Design

### Environment: `BangaloreWaterEnv`

```python
class BangaloreWaterEnv(gym.Env):
    # State: 26-dimensional
    # [zone_levels(8), zone_demands(8), reservoir, temp, tankers]
    
    # Action: 24 discrete
    # 8 zones × 3 allocation levels (low=20%, medium=50%, high=80%)
    
    # Reward:
    # +10 all zones balanced (>60%)
    # +5  no zone critical   (>20%)
    # -20 per empty zone     (<5%)
    # -5  tanker cost penalty
    # -10 high Gini unfairness
```

### DQN Agent Configuration

```python
DQN(
    policy="MlpPolicy",
    learning_rate=1e-3,
    buffer_size=50000,
    batch_size=64,
    gamma=0.95,              # discount factor
    exploration_fraction=0.3, # ε-greedy exploration
    policy_kwargs=dict(net_arch=[128, 128, 64])
)
```

### Weather Impact on Environment

| Weather | Demand | Reservoir | Tanker Cost | Temp |
|---------|--------|-----------|-------------|------|
| Normal | ×1.0 | 75% | ×1.0 | 28°C |
| Heatwave | ×1.85 | 45% | ×1.6 | 42°C |
| Drought | ×1.5 | 22% | ×2.1 | 35°C |
| Heavy Rain | ×0.7 | 95% | ×0.8 | 22°C |

---

## 🗺️ Bangalore Zones

| Zone | Population | Area Type | Priority | Lat | Lng |
|------|-----------|-----------|----------|-----|-----|
| Whitefield | 420,000 | IT Hub | High | 12.9698 | 77.7499 |
| Yelahanka | 280,000 | Residential | Medium | 13.1007 | 77.5963 |
| Hebbal | 210,000 | Mixed | Medium | 13.0353 | 77.5969 |
| Indiranagar | 380,000 | Commercial | High | 12.9784 | 77.6408 |
| Electronic City | 510,000 | IT Hub | High | 12.8399 | 77.6770 |
| Kengeri | 195,000 | Residential | Low | 12.9063 | 77.4824 |
| BTM Layout | 320,000 | Mixed | Medium | 12.9165 | 77.6101 |
| KR Puram | 290,000 | Residential | Medium | 13.0089 | 77.6977 |

---

## 📊 Frontend Pages

### 1. Dashboard
- Interactive Leaflet.js map of Bangalore
- Zone circles colored by water level (🔴<30% 🟡30-60% 🟢>60%)
- Reservoir gauge with animated fill
- Zone status list with sortable columns
- Performance metrics grid

### 2. Simulation
- Weather scenario selector (4 conditions)
- Step-by-step and auto-run controls
- Zone allocation matrix table
- Real-time RL decision log

### 3. Analytics
- Reward history line chart
- Zone water level bar chart
- Demand vs supply comparison
- Zone health radar chart
- Status distribution pie chart
- Agent decision frequency by zone
- RL formulation reference panel

---

## 🛠️ Tech Stack

**Frontend:**
- React 18 + React Router 6
- Tailwind CSS (utility styling)
- Leaflet.js (map visualization)
- Recharts (data visualization)
- Space Grotesk + JetBrains Mono fonts

**Backend:**
- FastAPI (REST API)
- Uvicorn (ASGI server)
- Pydantic (data validation)

**AI/RL:**
- Gymnasium (custom environment)
- Stable-Baselines3 DQN
- PyTorch (neural network)
- NumPy (numerical computation)

**Infrastructure:**
- Docker + Docker Compose
- Nginx (frontend serving)

---

## 🎮 App Workflow

```
User selects "Heatwave" weather
         ↓
Demand increases × 1.85, reservoir drops to 45%
         ↓
RL Agent observes 26-dimensional state
         ↓
DQN outputs action: "Allocate HIGH to Electronic City"
         ↓
Environment executes: water transferred, tanker if needed
         ↓
Reward computed: +5 (no empty zones) - 3 (tanker cost)
         ↓
Map updates with new zone water levels
         ↓
Metrics panel shows efficiency, fairness, shortage
```

---

## 📈 Performance Targets

| Metric | Target | Description |
|--------|--------|-------------|
| Efficiency Score | >70% | Supply/demand ratio |
| Fairness Index | >75/100 | 1 - Gini coefficient |
| Critical Zones | 0 | Zones below 30% |
| Total Shortage | Minimize | kL unmet demand |
| Reward per Episode | >500 | Cumulative reward |

---

## 🔧 Extending the System

### Add a new zone:
1. Add entry to `dataset/zones.json`
2. Add to `BangaloreWaterEnv.ZONE_NAMES` and `BASE_DEMANDS`
3. Update `n_zones = 9` in environment
4. Retrain the agent

### Add a new weather scenario:
1. Add to `dataset/weather.json`
2. Add to `BangaloreWaterEnv.WEATHER_CONFIGS`
3. Add to frontend `WEATHER_CONFIG` in `WeatherSelector.js`

### Improve the RL agent:
- Try PPO: `from stable_baselines3 import PPO`
- Add prioritized replay buffer
- Increase `net_arch` to `[256, 256, 128]`
- Train for 50,000+ steps for better convergence

---

## 📦 Dependencies

**Python (backend + RL):**
```
fastapi==0.109.0
uvicorn==0.27.0
gymnasium==0.29.1
stable-baselines3==2.2.1
torch==2.1.2
numpy==1.26.3
```

**Node.js (frontend):**
```
react==18.2.0
leaflet==1.9.4
recharts==2.10.0
react-router-dom==6.21.0
axios==1.6.2
```

---

## 🚨 Troubleshooting

**Backend won't start:**
```bash
# Check Python version (need 3.9+)
python --version

# Reinstall deps
pip install -r backend/requirements.txt --upgrade
```

**Map not showing:**
```bash
# Leaflet loads from CDN — check internet connection
# Or install locally:
cd frontend && npm install leaflet react-leaflet
```

**RL model not training:**
```bash
# stable-baselines3 needs PyTorch
pip install torch stable-baselines3

# Check GPU/CPU compatibility
python -c "import torch; print(torch.cuda.is_available())"
```

**Frontend can't connect to backend:**
```bash
# Ensure backend is running on port 8000
curl http://localhost:8000/

# Check CORS in backend/main.py
# App works in demo mode even without backend
```

---

## 📝 License

MIT License — Free to use, modify, and distribute.

---

*Built with ❤️ for Bangalore's water management challenges*
