"""
FastAPI Backend — Bangalore Water RL System
============================================
Provides REST API endpoints for the water distribution frontend.
The RL agent runs in-process; training can be triggered via API.

Endpoints:
  GET  /                  - Health check
  GET  /zones             - Get all zone data
  GET  /weather           - Get weather scenarios
  POST /simulate          - Run simulation step with RL agent
  GET  /rl-decision       - Get latest RL decision
  GET  /metrics           - Get performance metrics
  POST /set-weather       - Change weather condition
  POST /reset             - Reset simulation
  GET  /training-status   - Check if model is trained
"""

import os
import sys
import json
import time
import random
import numpy as np
from typing import Optional, Dict, Any, List
from pathlib import Path
from datetime import datetime

# FastAPI
from fastapi import FastAPI, HTTPException, BackgroundTasks
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from pydantic import BaseModel

# Add project root to path
PROJECT_ROOT = Path(__file__).parent.parent
sys.path.insert(0, str(PROJECT_ROOT))

from rl_model.environment import BangaloreWaterEnv

# ─────────────────────────────────────────────
# APP SETUP
# ─────────────────────────────────────────────
app = FastAPI(
    title="Bangalore Water RL API",
    description="RL-Based Smart Water Distribution System",
    version="1.0.0"
)

# CORS — allow React frontend
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# ─────────────────────────────────────────────
# GLOBAL STATE
# ─────────────────────────────────────────────
DATASET_DIR = PROJECT_ROOT / "dataset"
MODEL_DIR = PROJECT_ROOT / "rl_model" / "models"

# Singleton environment
_env: Optional[BangaloreWaterEnv] = None
_obs: Optional[np.ndarray] = None
_model = None  # Stable-baselines3 model
_current_weather = "normal"
_episode_metrics = {
    "total_reward": 0.0,
    "total_shortage": 0.0,
    "total_cost": 0.0,
    "steps": 0,
    "episode": 1
}
_rl_decisions: List[Dict] = []
_reward_history: List[float] = []
_shortage_history: List[float] = []
_training_status = {"running": False, "progress": 0, "message": "Not started"}


def get_env() -> BangaloreWaterEnv:
    global _env, _obs
    if _env is None:
        _env = BangaloreWaterEnv(weather=_current_weather, render_mode=None)
        _obs, _ = _env.reset()
    return _env


def load_model(weather: str):
    """Try to load a pre-trained SB3 DQN model."""
    global _model
    try:
        from stable_baselines3 import DQN
        model_path = MODEL_DIR / f"dqn_{weather}.zip"
        if model_path.exists():
            _model = DQN.load(str(model_path))
            return True
        else:
            _model = None
            return False
    except ImportError:
        _model = None
        return False


def get_rl_action(obs: np.ndarray) -> int:
    """
    Get action from RL model or fallback heuristic.
    Heuristic: allocate highest to the most water-deprived zone.
    """
    if _model is not None:
        action, _ = _model.predict(obs, deterministic=True)
        return int(action)
    else:
        # Heuristic fallback: find most critical zone and allocate high
        zone_levels = obs[:8]
        worst_zone = int(np.argmin(zone_levels))
        # Use medium allocation (level 1) to balance across zones
        return worst_zone * 3 + 1


# ─────────────────────────────────────────────
# REQUEST / RESPONSE MODELS
# ─────────────────────────────────────────────
class WeatherRequest(BaseModel):
    weather: str  # "normal" | "heatwave" | "drought" | "heavy_rain"


class SimulateRequest(BaseModel):
    steps: int = 1
    weather: Optional[str] = None


class TrainRequest(BaseModel):
    weather: str = "normal"
    steps: int = 5000


# ─────────────────────────────────────────────
# ENDPOINTS
# ─────────────────────────────────────────────

@app.get("/")
async def root():
    """Health check endpoint."""
    return {
        "status": "online",
        "service": "Bangalore Water RL System",
        "version": "1.0.0",
        "weather": _current_weather,
        "model_loaded": _model is not None,
        "timestamp": datetime.now().isoformat()
    }


@app.get("/zones")
async def get_zones():
    """
    Get current state of all Bangalore zones.
    Returns water level, demand, supply, shortage for each zone.
    """
    env = get_env()
    state = env.get_state_dict()

    # Load base zone metadata
    zones_file = DATASET_DIR / "zones.json"
    if zones_file.exists():
        with open(zones_file) as f:
            base_zones = {z["name"]: z for z in json.load(f)}
    else:
        base_zones = {}

    # Enrich with base metadata
    for zone in state["zones"]:
        base = base_zones.get(zone["name"], {})
        zone["population"] = base.get("population", 0)
        zone["area_type"] = base.get("area_type", "Mixed")
        zone["priority"] = base.get("priority", "medium")
        zone["lat"] = base.get("lat", 12.97)
        zone["lng"] = base.get("lng", 77.59)

    return {
        "zones": state["zones"],
        "reservoir": state["reservoir"],
        "temperature": state["temperature"],
        "tankers_available": state["tankers_available"],
        "weather": state["weather"],
        "step": state["step"]
    }


@app.get("/weather")
async def get_weather():
    """Get all available weather scenarios with their parameters."""
    weather_file = DATASET_DIR / "weather.json"
    if weather_file.exists():
        with open(weather_file) as f:
            scenarios = json.load(f)
    else:
        scenarios = {
            "normal": {"name": "Normal", "temperature": 28, "demand_multiplier": 1.0},
            "heatwave": {"name": "Heatwave", "temperature": 42, "demand_multiplier": 1.85},
            "drought": {"name": "Drought", "temperature": 35, "demand_multiplier": 1.5},
            "heavy_rain": {"name": "Heavy Rain", "temperature": 22, "demand_multiplier": 0.7},
        }

    return {
        "current": _current_weather,
        "scenarios": scenarios
    }


@app.post("/set-weather")
async def set_weather(req: WeatherRequest):
    """
    Change weather condition and reset simulation.
    This reinitializes the environment with new weather parameters.
    """
    global _current_weather, _env, _obs, _episode_metrics, _rl_decisions

    valid = ["normal", "heatwave", "drought", "heavy_rain"]
    if req.weather not in valid:
        raise HTTPException(400, f"Invalid weather. Choose from: {valid}")

    _current_weather = req.weather
    _env = BangaloreWaterEnv(weather=_current_weather, render_mode=None)
    _obs, _ = _env.reset()
    _episode_metrics = {"total_reward": 0.0, "total_shortage": 0.0, "total_cost": 0.0, "steps": 0, "episode": _episode_metrics.get("episode", 1)}
    _rl_decisions = []

    # Try to load model for this weather
    loaded = load_model(_current_weather)

    return {
        "success": True,
        "weather": _current_weather,
        "model_loaded": loaded,
        "message": f"Weather set to {_current_weather}. Environment reset."
    }


@app.post("/simulate")
async def simulate(req: SimulateRequest):
    """
    Run RL agent for N simulation steps.
    Returns zone states, agent decisions, and reward.
    """
    global _obs, _episode_metrics, _rl_decisions, _reward_history, _shortage_history

    env = get_env()
    if req.weather and req.weather != _current_weather:
        # Quick weather update without full reset
        env.set_weather(req.weather)

    steps = max(1, min(req.steps, 20))  # Cap at 20 steps per call
    step_results = []

    for _ in range(steps):
        if _obs is None:
            _obs, _ = env.reset()

        # Get RL decision
        action = get_rl_action(_obs)
        zone_idx = action // 3
        alloc_level = action % 3
        alloc_names = ["Low (20%)", "Medium (50%)", "High (80%)"]

        # Execute step
        new_obs, reward, terminated, truncated, info = env.step(action)
        _obs = new_obs

        # Build decision record
        decision = {
            "step": env.step_count,
            "timestamp": datetime.now().isoformat(),
            "action": int(action),
            "zone": BangaloreWaterEnv.ZONE_NAMES[zone_idx],
            "zone_idx": zone_idx,
            "allocation_level": alloc_names[alloc_level],
            "allocation_pct": [20, 50, 80][alloc_level],
            "reward": round(float(reward), 2),
            "zone_levels": [round(x * 100, 1) for x in info.get("zone_levels", [])],
            "reservoir": round(float(info.get("reservoir", 0)) * 100, 1),
            "tanker_used": info.get("tanker_used", 0),
            "agent_type": "DQN" if _model else "Heuristic"
        }

        _rl_decisions.insert(0, decision)
        _rl_decisions = _rl_decisions[:50]  # Keep last 50

        # Update metrics
        _episode_metrics["total_reward"] += float(reward)
        _episode_metrics["total_shortage"] += float(info.get("shortage", 0))
        _episode_metrics["total_cost"] += float(env.total_cost)
        _episode_metrics["steps"] += 1

        _reward_history.append(round(float(reward), 2))
        _shortage_history.append(round(float(info.get("shortage", 0)), 2))
        _reward_history = _reward_history[-100:]
        _shortage_history = _shortage_history[-100:]

        step_results.append(decision)

        # Reset if episode done
        if terminated or truncated:
            _obs, _ = env.reset()
            _episode_metrics["episode"] += 1

    # Get current zone state
    state = env.get_state_dict()

    return {
        "success": True,
        "steps_run": steps,
        "decisions": step_results,
        "zones": state["zones"],
        "reservoir": state["reservoir"],
        "temperature": state["temperature"],
        "tankers_available": state["tankers_available"],
        "metrics": {
            "total_reward": round(_episode_metrics["total_reward"], 2),
            "total_shortage": round(_episode_metrics["total_shortage"], 0),
            "total_cost": round(_episode_metrics["total_cost"], 2),
            "steps": _episode_metrics["steps"],
            "episode": _episode_metrics["episode"]
        }
    }


@app.get("/rl-decision")
async def get_rl_decision():
    """Get the latest RL agent decision and decision history."""
    latest = _rl_decisions[0] if _rl_decisions else None

    # Compute water allocation table
    env = get_env()
    zone_levels = env.zone_water / env.zone_capacities

    allocation_table = []
    for i, name in enumerate(BangaloreWaterEnv.ZONE_NAMES):
        allocation_table.append({
            "zone": name,
            "water_level_pct": round(float(zone_levels[i]) * 100, 1),
            "demand": round(float(env.zone_demands[i]), 0),
            "supply": round(float(env.zone_water[i]), 0),
            "recommended_action": "Increase" if zone_levels[i] < 0.4 else ("Maintain" if zone_levels[i] < 0.7 else "Reduce"),
            "priority": "Critical" if zone_levels[i] < 0.3 else ("High" if zone_levels[i] < 0.5 else "Normal")
        })

    return {
        "latest_decision": latest,
        "decision_history": _rl_decisions[:10],
        "allocation_table": allocation_table,
        "agent_type": "DQN" if _model else "Heuristic",
        "model_loaded": _model is not None,
        "total_decisions": len(_rl_decisions)
    }


@app.get("/metrics")
async def get_metrics():
    """
    Get comprehensive performance metrics for the current simulation.
    Includes efficiency, fairness, and shortage stats.
    """
    env = get_env()
    zone_levels = env.zone_water / env.zone_capacities

    # Fairness: Gini coefficient (lower = more fair)
    gini = env._gini_coefficient(zone_levels)
    fairness_index = round((1 - gini) * 100, 1)

    # Efficiency: how close supply is to demand
    total_demand = float(np.sum(env.zone_demands))
    total_supply = float(np.sum(env.zone_water))
    efficiency = round(min(100, (total_supply / (total_demand + 1e-8)) * 100), 1)

    # Zone health
    critical_zones = int(np.sum(zone_levels < 0.3))
    healthy_zones = int(np.sum(zone_levels >= 0.6))
    warning_zones = 8 - critical_zones - healthy_zones

    # Compute cumulative reward stats
    mean_reward = round(float(np.mean(_reward_history)) if _reward_history else 0, 2)
    mean_shortage = round(float(np.mean(_shortage_history)) if _shortage_history else 0, 2)

    return {
        "performance": {
            "total_reward": round(_episode_metrics["total_reward"], 2),
            "mean_step_reward": mean_reward,
            "efficiency_score": efficiency,
            "fairness_index": fairness_index,
            "gini_coefficient": round(gini, 3),
        },
        "shortage": {
            "total_shortage": round(_episode_metrics["total_shortage"], 0),
            "mean_shortage_per_step": mean_shortage,
            "critical_zones": critical_zones,
            "warning_zones": warning_zones,
            "healthy_zones": healthy_zones,
        },
        "cost": {
            "total_cost": round(_episode_metrics["total_cost"], 2),
            "tanker_cost_multiplier": env.tanker_cost_mult,
            "tankers_available": env.tankers_available,
        },
        "reservoir": {
            "level_pct": round(float(env.reservoir) * 100, 1),
            "capacity": env.reservoir_capacity,
            "weather_effect": _current_weather,
        },
        "history": {
            "reward_history": _reward_history[-30:],
            "shortage_history": _shortage_history[-30:],
            "steps": _episode_metrics["steps"],
            "episodes": _episode_metrics["episode"]
        }
    }


@app.post("/reset")
async def reset_simulation():
    """Reset the simulation to initial state."""
    global _env, _obs, _episode_metrics, _rl_decisions, _reward_history, _shortage_history

    _env = BangaloreWaterEnv(weather=_current_weather, render_mode=None)
    _obs, _ = _env.reset()
    _episode_metrics = {"total_reward": 0.0, "total_shortage": 0.0, "total_cost": 0.0, "steps": 0, "episode": 1}
    _rl_decisions = []
    _reward_history = []
    _shortage_history = []

    return {
        "success": True,
        "message": "Simulation reset successfully",
        "weather": _current_weather
    }


@app.get("/training-status")
async def training_status():
    """Check if RL model training is available and model status."""
    models = {}
    for weather in ["normal", "heatwave", "drought", "heavy_rain"]:
        model_path = MODEL_DIR / f"dqn_{weather}.zip"
        models[weather] = {
            "trained": model_path.exists(),
            "path": str(model_path)
        }

    try:
        import stable_baselines3
        sb3_version = stable_baselines3.__version__
        sb3_available = True
    except ImportError:
        sb3_version = None
        sb3_available = False

    return {
        "stable_baselines3_available": sb3_available,
        "sb3_version": sb3_version,
        "current_weather": _current_weather,
        "model_loaded": _model is not None,
        "models": models,
        "training": _training_status
    }


@app.post("/train")
async def trigger_training(req: TrainRequest, background_tasks: BackgroundTasks):
    """
    Trigger RL model training in the background.
    Training runs asynchronously; poll /training-status for progress.
    """
    if _training_status["running"]:
        return {"success": False, "message": "Training already in progress"}

    def run_training():
        global _training_status
        _training_status = {"running": True, "progress": 0, "message": f"Training on {req.weather}..."}
        try:
            from rl_model.train import train_agent
            metrics = train_agent(
                weather=req.weather,
                total_steps=req.steps,
                eval_after=False,
                verbose=0
            )
            _training_status = {
                "running": False,
                "progress": 100,
                "message": f"Training complete! Reward: {metrics.get('eval_mean_reward', 'N/A')}",
                "metrics": metrics
            }
            # Reload model
            load_model(req.weather)
        except Exception as e:
            _training_status = {"running": False, "progress": 0, "message": f"Training failed: {str(e)}"}

    background_tasks.add_task(run_training)
    return {
        "success": True,
        "message": f"Training started for {req.weather} scenario ({req.steps} steps)",
        "poll_endpoint": "/training-status"
    }


# ─────────────────────────────────────────────
# STARTUP
# ─────────────────────────────────────────────
@app.on_event("startup")
async def startup():
    """Initialize environment and try to load pre-trained model on startup."""
    print("\n🚰 Bangalore Water RL System starting up...")
    get_env()
    loaded = load_model(_current_weather)
    print(f"   Environment initialized: {_current_weather}")
    print(f"   Model loaded: {loaded}")
    print(f"   API ready at http://localhost:8000\n")


if __name__ == "__main__":
    import uvicorn
    uvicorn.run("main:app", host="0.0.0.0", port=8000, reload=True)
