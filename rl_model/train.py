"""
RL Training Script — Bangalore Water Distribution
===================================================
Trains a Deep Q-Network (DQN) agent using Stable-Baselines3 
to optimize water distribution across Bangalore zones.

Usage:
  python train.py --weather normal --steps 10000
  python train.py --weather heatwave --steps 20000 --eval

Requirements:
  pip install stable-baselines3 gymnasium numpy
"""

import os
import sys
import json
import argparse
import numpy as np
import warnings
warnings.filterwarnings("ignore")

# Add parent directory to path
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from rl_model.environment import BangaloreWaterEnv


def train_agent(
    weather: str = "normal",
    total_steps: int = 10000,
    save_path: str = None,
    eval_after: bool = True,
    verbose: int = 1
):
    """
    Train DQN agent on the Bangalore water environment.
    
    Args:
        weather: Weather condition ("normal", "heatwave", "drought", "heavy_rain")
        total_steps: Total training timesteps
        save_path: Path to save trained model
        eval_after: Whether to run evaluation after training
        verbose: Verbosity level
    
    Returns:
        Trained model and evaluation metrics
    """
    try:
        from stable_baselines3 import DQN
        from stable_baselines3.common.env_util import make_vec_env
        from stable_baselines3.common.callbacks import EvalCallback, CheckpointCallback
        from stable_baselines3.common.monitor import Monitor
        SB3_AVAILABLE = True
    except ImportError:
        SB3_AVAILABLE = False
        print("⚠️  stable-baselines3 not installed. Using fallback random agent.")
        print("    Install with: pip install stable-baselines3")

    if save_path is None:
        save_path = os.path.join(os.path.dirname(__file__), f"models/dqn_{weather}")

    os.makedirs(os.path.dirname(save_path), exist_ok=True)

    print(f"\n{'='*60}")
    print(f"🚰 Bangalore Water RL Training")
    print(f"{'='*60}")
    print(f"Weather: {weather.upper()}")
    print(f"Training Steps: {total_steps:,}")
    print(f"Model Save Path: {save_path}")
    print(f"{'='*60}\n")

    # Create environment
    env = BangaloreWaterEnv(weather=weather, render_mode=None, max_steps=100)

    metrics = {
        "weather": weather,
        "total_steps": total_steps,
        "training_complete": False,
        "eval_mean_reward": None,
        "eval_episodes": 0,
        "model_path": save_path + ".zip" if SB3_AVAILABLE else None
    }

    if SB3_AVAILABLE:
        # Wrap in Monitor for logging
        monitored_env = Monitor(env, os.path.join(os.path.dirname(save_path), "train_log"))

        # --- DQN Agent Configuration ---
        model = DQN(
            policy="MlpPolicy",
            env=monitored_env,
            learning_rate=1e-3,
            buffer_size=50000,
            learning_starts=500,
            batch_size=64,
            tau=0.005,                    # soft update coefficient
            gamma=0.95,                   # discount factor
            train_freq=4,                 # update every 4 steps
            gradient_steps=1,
            target_update_interval=500,   # update target network every 500 steps
            exploration_fraction=0.3,     # fraction of steps for epsilon exploration
            exploration_initial_eps=1.0,
            exploration_final_eps=0.05,
            verbose=verbose,
            policy_kwargs=dict(
                net_arch=[128, 128, 64]  # hidden layer sizes
            )
        )

        print("🤖 DQN Agent initialized with:")
        print(f"   Network: [128, 128, 64]")
        print(f"   Learning Rate: 1e-3")
        print(f"   Buffer Size: 50,000")
        print(f"   Exploration: ε=1.0 → 0.05 over {int(total_steps*0.3):,} steps\n")

        # --- Training ---
        print("🏋️  Starting training...")
        model.learn(
            total_timesteps=total_steps,
            progress_bar=(verbose > 0)
        )

        # --- Save Model ---
        model.save(save_path)
        print(f"\n✅ Model saved to: {save_path}.zip")
        metrics["training_complete"] = True

        # --- Evaluation ---
        if eval_after:
            print("\n📊 Evaluating trained agent...")
            eval_env = BangaloreWaterEnv(weather=weather, render_mode=None, max_steps=100)
            eval_rewards = []
            eval_shortages = []
            n_eval = 10

            for ep in range(n_eval):
                obs, _ = eval_env.reset()
                ep_reward = 0
                done = False
                while not done:
                    action, _ = model.predict(obs, deterministic=True)
                    obs, reward, terminated, truncated, info = eval_env.step(int(action))
                    ep_reward += reward
                    done = terminated or truncated
                eval_rewards.append(ep_reward)
                eval_shortages.append(info.get("shortage", 0))

            mean_reward = float(np.mean(eval_rewards))
            std_reward = float(np.std(eval_rewards))
            mean_shortage = float(np.mean(eval_shortages))

            metrics["eval_mean_reward"] = round(mean_reward, 2)
            metrics["eval_std_reward"] = round(std_reward, 2)
            metrics["eval_mean_shortage"] = round(mean_shortage, 2)
            metrics["eval_episodes"] = n_eval

            print(f"\n{'='*60}")
            print(f"📈 Evaluation Results ({n_eval} episodes)")
            print(f"{'='*60}")
            print(f"Mean Reward:   {mean_reward:.2f} ± {std_reward:.2f}")
            print(f"Mean Shortage: {mean_shortage:.0f} units")
            print(f"{'='*60}")

    else:
        # --- Fallback: Rule-based policy for demo ---
        print("🎲 Running rule-based fallback agent (10 episodes)...")
        rewards = []
        for ep in range(10):
            obs, _ = env.reset()
            ep_reward = 0
            done = False
            step = 0
            while not done and step < 100:
                # Simple heuristic: allocate to most critically low zone
                zone_levels = obs[:8]
                worst_zone = np.argmin(zone_levels)
                action = worst_zone * 3 + 2  # high allocation to worst zone
                obs, reward, terminated, truncated, info = env.step(action)
                ep_reward += reward
                done = terminated or truncated
                step += 1
            rewards.append(ep_reward)
        
        mean_reward = float(np.mean(rewards))
        metrics["eval_mean_reward"] = round(mean_reward, 2)
        metrics["training_complete"] = False
        metrics["note"] = "Rule-based fallback. Install stable-baselines3 for DQN training."
        print(f"Rule-based mean reward: {mean_reward:.2f}")

    # Save metrics
    metrics_path = os.path.join(os.path.dirname(save_path), f"metrics_{weather}.json")
    with open(metrics_path, "w") as f:
        json.dump(metrics, f, indent=2)
    print(f"📝 Metrics saved to: {metrics_path}")

    return metrics


def run_single_episode_demo(weather: str = "heatwave", render: bool = True):
    """
    Run a single episode with a heuristic agent for demonstration.
    Shows zone-by-zone decisions.
    """
    print(f"\n{'='*60}")
    print(f"🎮 DEMO: Single Episode — {weather.upper()}")
    print(f"{'='*60}")

    env = BangaloreWaterEnv(weather=weather, render_mode="human" if render else None, max_steps=20)
    obs, _ = env.reset()

    total_reward = 0
    step = 0

    while True:
        # Try to load trained model, fallback to heuristic
        try:
            from stable_baselines3 import DQN
            model_path = os.path.join(os.path.dirname(__file__), f"models/dqn_{weather}.zip")
            if os.path.exists(model_path):
                model = DQN.load(model_path, env=env)
                action, _ = model.predict(obs, deterministic=True)
                action = int(action)
                agent_name = "DQN Agent"
            else:
                raise FileNotFoundError
        except (ImportError, FileNotFoundError):
            zone_levels = obs[:8]
            worst_zone = int(np.argmin(zone_levels))
            action = worst_zone * 3 + 2
            agent_name = "Heuristic Agent"

        zone_idx = action // 3
        alloc_level = ["LOW", "MED", "HIGH"][action % 3]
        print(f"\nStep {step+1} [{agent_name}] → Zone: {env.ZONE_NAMES[zone_idx]}, Level: {alloc_level}")

        obs, reward, terminated, truncated, info = env.step(action)
        total_reward += reward
        step += 1

        if terminated or truncated:
            break

    print(f"\n{'='*60}")
    print(f"Episode complete! Total Reward: {total_reward:.2f}")
    print(f"Total Shortage: {info.get('shortage', 0):.0f}")
    print(f"Total Cost: {info.get('cost', 0):.2f}")
    print(f"{'='*60}")

    return {
        "total_reward": round(total_reward, 2),
        "shortage": info.get("shortage", 0),
        "cost": info.get("cost", 0),
        "steps": step
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Train RL agent for Bangalore water distribution")
    parser.add_argument("--weather", type=str, default="normal",
                        choices=["normal", "heatwave", "drought", "heavy_rain"],
                        help="Weather scenario to train on")
    parser.add_argument("--steps", type=int, default=10000,
                        help="Total training timesteps")
    parser.add_argument("--eval", action="store_true",
                        help="Run evaluation after training")
    parser.add_argument("--demo", action="store_true",
                        help="Run demo episode only")
    parser.add_argument("--all-weather", action="store_true",
                        help="Train on all weather scenarios")
    parser.add_argument("--no-render", action="store_true",
                        help="Disable rendering")

    args = parser.parse_args()

    if args.demo:
        run_single_episode_demo(args.weather, render=not args.no_render)
    elif args.all_weather:
        results = {}
        for w in ["normal", "heatwave", "drought", "heavy_rain"]:
            print(f"\n\n{'#'*60}")
            print(f"# Training on: {w.upper()}")
            print(f"{'#'*60}")
            results[w] = train_agent(w, args.steps, eval_after=True, verbose=0)
        print("\n\n📊 SUMMARY OF ALL TRAINING RUNS:")
        for w, m in results.items():
            print(f"  {w:12s}: reward={m.get('eval_mean_reward', 'N/A')}")
    else:
        metrics = train_agent(
            weather=args.weather,
            total_steps=args.steps,
            eval_after=args.eval
        )
        if args.demo:
            run_single_episode_demo(args.weather, render=not args.no_render)
