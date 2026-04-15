"""
Bangalore Water Distribution RL Environment
============================================
Custom Gymnasium environment implementing the RL problem formulation
for smart water distribution across Bangalore zones during extreme weather.

STATE SPACE:
  - Zone water levels (normalized 0-1) x 8
  - Zone demands (normalized 0-1) x 8
  - Reservoir level (0-1)
  - Temperature (normalized 0-1)
  - Tanker availability (0-1)
  Total: 26-dimensional continuous state

ACTION SPACE:
  - Discrete: 8 zones x 3 allocation levels (low/med/high) = 24 actions
  - Agent picks which zone to prioritize and at what level

REWARD:
  +10 balanced distribution
  +5  no zone critically low
  -20 any zone empty
  -5  per tanker used
  -10 unfair distribution (high gini coefficient)
"""

import gymnasium as gym
import numpy as np
from gymnasium import spaces
import json
import os


class BangaloreWaterEnv(gym.Env):
    """
    Custom Gym environment for Bangalore water distribution optimization.
    
    The agent learns to allocate reservoir water and deploy tankers
    across 8 Bangalore zones to minimize shortage and cost while
    maximizing fairness during various weather conditions.
    """

    metadata = {"render_modes": ["human", "ansi"]}

    # Zone names for reference
    ZONE_NAMES = [
        "Whitefield", "Yelahanka", "Hebbal", "Indiranagar",
        "Electronic City", "Kengeri", "BTM Layout", "KR Puram"
    ]

    # Base demands per zone (liters x1000 per day)
    BASE_DEMANDS = np.array([5200, 3100, 2800, 4500, 6000, 2400, 3800, 3500], dtype=np.float32)

    # Base capacities per zone
    BASE_CAPACITIES = np.array([8000, 6000, 5500, 7500, 9000, 4500, 6500, 6000], dtype=np.float32)

    # Weather multipliers [demand_mult, reservoir_effect]
    WEATHER_CONFIGS = {
        "normal":     {"demand_mult": 1.0,  "reservoir_level": 0.75, "tanker_cost": 1.0,  "temp": 28},
        "heatwave":   {"demand_mult": 1.85, "reservoir_level": 0.45, "tanker_cost": 1.6,  "temp": 42},
        "drought":    {"demand_mult": 1.5,  "reservoir_level": 0.22, "tanker_cost": 2.1,  "temp": 35},
        "heavy_rain": {"demand_mult": 0.7,  "reservoir_level": 0.95, "tanker_cost": 0.8,  "temp": 22},
    }

    def __init__(self, weather="normal", render_mode=None, max_steps=100):
        super().__init__()
        self.render_mode = render_mode
        self.max_steps = max_steps
        self.n_zones = 8

        # Set weather configuration
        self.set_weather(weather)

        # --- ACTION SPACE ---
        # Discrete: each action = (zone_index, allocation_level)
        # allocation_level: 0=low(20%), 1=medium(50%), 2=high(80%)
        # 8 zones * 3 levels = 24 discrete actions
        self.action_space = spaces.Discrete(self.n_zones * 3)

        # --- OBSERVATION SPACE ---
        # [zone_water_levels(8), zone_demands(8), reservoir, temp, tanker_avail]
        # All normalized to [0, 1]
        obs_dim = self.n_zones + self.n_zones + 3  # 8 water + 8 demand + reservoir + temp + tankers
        self.observation_space = spaces.Box(
            low=0.0, high=1.0,
            shape=(obs_dim,),
            dtype=np.float32
        )

        # Initialize state
        self.reset()

    def set_weather(self, weather: str):
        """Update weather configuration."""
        if weather not in self.WEATHER_CONFIGS:
            weather = "normal"
        self.weather = weather
        cfg = self.WEATHER_CONFIGS[weather]
        self.demand_multiplier = cfg["demand_mult"]
        self.reservoir_init = cfg["reservoir_level"]
        self.tanker_cost_mult = cfg["tanker_cost"]
        self.temperature = cfg["temp"]

    def reset(self, seed=None, options=None):
        """Reset environment to initial state."""
        super().reset(seed=seed)

        # Randomize starting water levels (50-100% of capacity)
        self.zone_capacities = self.BASE_CAPACITIES.copy()
        self.zone_water = self.zone_capacities * np.random.uniform(0.5, 1.0, self.n_zones).astype(np.float32)

        # Set demands based on weather
        demand_noise = np.random.uniform(0.9, 1.1, self.n_zones).astype(np.float32)
        self.zone_demands = self.BASE_DEMANDS * self.demand_multiplier * demand_noise

        # Reservoir state
        self.reservoir = float(self.reservoir_init) * np.random.uniform(0.9, 1.0)
        self.reservoir_capacity = 100000.0  # liters x1000

        # Tanker state (0-10 tankers, each delivers 500 units)
        self.tankers_available = int(np.random.randint(3, 8))
        self.tanker_capacity = 500.0  # per tanker per step

        # Metrics
        self.step_count = 0
        self.episode_reward = 0.0
        self.total_shortage = 0.0
        self.total_cost = 0.0
        self.allocation_history = []

        obs = self._get_observation()
        info = {}
        return obs, info

    def step(self, action: int):
        """
        Execute action: allocate water to a zone at a given level.
        
        Action decoding:
          zone_idx = action // 3
          alloc_level = action % 3  → [0.2, 0.5, 0.8] * zone_capacity
        """
        self.step_count += 1

        zone_idx = action // 3
        alloc_level = action % 3
        alloc_fractions = [0.20, 0.50, 0.80]
        alloc_fraction = alloc_fractions[alloc_level]

        # --- WATER ALLOCATION ---
        # How much to release from reservoir to this zone
        reservoir_water = self.reservoir * self.reservoir_capacity
        zone_need = max(0, self.zone_demands[zone_idx] - self.zone_water[zone_idx])
        zone_max_fill = self.zone_capacities[zone_idx] - self.zone_water[zone_idx]

        # Allocate from reservoir
        to_allocate = min(
            alloc_fraction * self.zone_capacities[zone_idx],
            zone_max_fill,
            reservoir_water * 0.15  # can use up to 15% reservoir per step
        )
        to_allocate = max(0, to_allocate)

        # Update reservoir
        self.reservoir = max(0, self.reservoir - to_allocate / self.reservoir_capacity)

        # Update zone water
        self.zone_water[zone_idx] = min(
            self.zone_capacities[zone_idx],
            self.zone_water[zone_idx] + to_allocate
        )

        # --- TANKER DEPLOYMENT ---
        tanker_used = 0
        tanker_cost = 0.0
        # Deploy tanker if zone still critically short
        if self.zone_water[zone_idx] / self.zone_capacities[zone_idx] < 0.25 and self.tankers_available > 0:
            self.tankers_available -= 1
            self.zone_water[zone_idx] = min(
                self.zone_capacities[zone_idx],
                self.zone_water[zone_idx] + self.tanker_capacity
            )
            tanker_used = 1
            tanker_cost = 50.0 * self.tanker_cost_mult  # base cost per tanker

        # --- DAILY DEMAND CONSUMPTION ---
        # Consume water in ALL zones (demand flows out each step)
        consumption_rate = 0.08  # 8% of demand consumed per step
        for i in range(self.n_zones):
            consumed = self.zone_demands[i] * consumption_rate
            self.zone_water[i] = max(0, self.zone_water[i] - consumed)

        # --- NATURAL REPLENISHMENT (rainfall effect) ---
        if self.weather == "heavy_rain":
            rainfall_bonus = np.random.uniform(0, 200)
            self.reservoir = min(1.0, self.reservoir + rainfall_bonus / self.reservoir_capacity)

        # --- TANKER RECHARGE (partial per step) ---
        self.tankers_available = min(10, self.tankers_available + 0.3)
        self.tankers_available = int(self.tankers_available)

        # --- COMPUTE REWARD ---
        reward = self._compute_reward(tanker_cost)
        self.episode_reward += reward
        self.total_cost += tanker_cost

        # --- SHORTAGE TRACKING ---
        for i in range(self.n_zones):
            shortage = max(0, self.zone_demands[i] * consumption_rate - self.zone_water[i])
            self.total_shortage += shortage

        # Log allocation
        self.allocation_history.append({
            "step": self.step_count,
            "zone": self.ZONE_NAMES[zone_idx],
            "allocated": round(to_allocate, 2),
            "tanker_used": tanker_used,
            "reward": round(reward, 2)
        })

        # --- TERMINATION ---
        terminated = self.step_count >= self.max_steps
        truncated = False

        obs = self._get_observation()
        info = {
            "zone_levels": (self.zone_water / self.zone_capacities).tolist(),
            "reservoir": self.reservoir,
            "shortage": self.total_shortage,
            "cost": self.total_cost,
            "tanker_used": tanker_used,
            "episode_reward": self.episode_reward
        }

        if self.render_mode == "human":
            self.render()

        return obs, reward, terminated, truncated, info

    def _compute_reward(self, tanker_cost: float) -> float:
        """
        Reward function:
          +10 balanced distribution (all zones > 60%)
          +5  no zone critically low (all > 20%)
          -20 any zone empty (< 5%)
          -5  per tanker used
          -10 unfair distribution (gini > 0.3)
        """
        reward = 0.0
        zone_levels = self.zone_water / self.zone_capacities  # normalized 0-1

        # Check for empty zones
        empty_zones = np.sum(zone_levels < 0.05)
        reward -= 20.0 * empty_zones

        # Check for critically low zones
        critical_zones = np.sum((zone_levels >= 0.05) & (zone_levels < 0.20))
        reward -= 5.0 * critical_zones

        # Bonus: no zone critically low
        if np.all(zone_levels >= 0.20):
            reward += 5.0

        # Bonus: all zones balanced (>60%)
        if np.all(zone_levels >= 0.60):
            reward += 10.0
        elif np.all(zone_levels >= 0.40):
            reward += 4.0

        # Tanker cost penalty
        reward -= tanker_cost / 20.0  # scale cost to reward units

        # Fairness: Gini coefficient penalty
        gini = self._gini_coefficient(zone_levels)
        if gini > 0.30:
            reward -= 10.0 * (gini - 0.30)

        # Reservoir conservation bonus
        if self.reservoir > 0.40:
            reward += 2.0

        # Overall mean level reward
        mean_level = np.mean(zone_levels)
        reward += mean_level * 5.0

        return float(reward)

    def _gini_coefficient(self, values: np.ndarray) -> float:
        """Compute Gini coefficient for fairness measurement."""
        if np.all(values == 0):
            return 0.0
        sorted_vals = np.sort(values)
        n = len(sorted_vals)
        cumsum = np.cumsum(sorted_vals)
        gini = (2 * np.sum((np.arange(1, n + 1)) * sorted_vals) - (n + 1) * np.sum(sorted_vals))
        gini /= (n * np.sum(sorted_vals) + 1e-8)
        return float(np.clip(gini, 0, 1))

    def _get_observation(self) -> np.ndarray:
        """Build normalized observation vector."""
        zone_levels = self.zone_water / self.zone_capacities
        zone_demands_norm = self.zone_demands / (self.BASE_DEMANDS.max() * 2.0)
        reservoir_norm = np.array([self.reservoir], dtype=np.float32)
        temp_norm = np.array([(self.temperature - 15) / 35.0], dtype=np.float32)
        tanker_norm = np.array([self.tankers_available / 10.0], dtype=np.float32)

        obs = np.concatenate([
            zone_levels.astype(np.float32),
            zone_demands_norm.astype(np.float32),
            reservoir_norm,
            temp_norm,
            tanker_norm
        ])
        return obs.astype(np.float32)

    def get_state_dict(self) -> dict:
        """Return full state as dictionary for API."""
        zone_levels = (self.zone_water / self.zone_capacities * 100).tolist()
        return {
            "zones": [
                {
                    "id": i + 1,
                    "name": self.ZONE_NAMES[i],
                    "water_level_pct": round(zone_levels[i], 1),
                    "demand": round(float(self.zone_demands[i]), 0),
                    "supply": round(float(self.zone_water[i]), 0),
                    "capacity": round(float(self.zone_capacities[i]), 0),
                    "shortage": round(max(0, float(self.zone_demands[i] - self.zone_water[i])), 0),
                    "status": "critical" if zone_levels[i] < 30 else ("warning" if zone_levels[i] < 60 else "good")
                }
                for i in range(self.n_zones)
            ],
            "reservoir": round(self.reservoir * 100, 1),
            "temperature": self.temperature,
            "tankers_available": self.tankers_available,
            "weather": self.weather,
            "step": self.step_count
        }

    def render(self):
        """Simple ASCII render of current state."""
        if self.render_mode not in ["human", "ansi"]:
            return
        print(f"\n{'='*60}")
        print(f"Step {self.step_count} | Weather: {self.weather.upper()} | Reservoir: {self.reservoir*100:.1f}%")
        print(f"{'='*60}")
        for i, name in enumerate(self.ZONE_NAMES):
            level = self.zone_water[i] / self.zone_capacities[i] * 100
            bar = "█" * int(level / 5) + "░" * (20 - int(level / 5))
            status = "🔴" if level < 30 else ("🟡" if level < 60 else "🟢")
            print(f"{status} {name:15s} [{bar}] {level:5.1f}%")
        print(f"{'='*60}")

    def close(self):
        pass
