/**
 * API utility for communicating with the FastAPI backend.
 * Falls back gracefully if backend is not available.
 */

const API_BASE = "https://water-rl-bangalore.onrender.com";

async function apiCall(endpoint, options = {}) {
  const response = await fetch(`${BASE_URL}${endpoint}`, {
    headers: { 'Content-Type': 'application/json', ...options.headers },
    ...options,
  });
  if (!response.ok) throw new Error(`API error: ${response.status}`);
  return response.json();
}

export const fetchZones = () => apiCall('/zones');

export const fetchWeather = () => apiCall('/weather');

export const setWeather = (weather) => apiCall('/set-weather', {
  method: 'POST',
  body: JSON.stringify({ weather }),
});

export const simulate = (steps = 1, weather = null) => apiCall('/simulate', {
  method: 'POST',
  body: JSON.stringify({ steps, weather }),
});

export const fetchRLDecision = () => apiCall('/rl-decision');

export const fetchMetrics = () => apiCall('/metrics');

export const resetSimulation = () => apiCall('/reset', { method: 'POST' });

export const fetchTrainingStatus = () => apiCall('/training-status');

export const triggerTraining = (weather, steps) => apiCall('/train', {
  method: 'POST',
  body: JSON.stringify({ weather, steps }),
});
