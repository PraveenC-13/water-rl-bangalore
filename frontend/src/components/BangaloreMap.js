import React, { useEffect, useRef, useContext } from 'react';
import { AppContext } from '../App';

// Color helpers
const getZoneColor = (pct) => {
  if (pct < 30) return '#ef4444';
  if (pct < 60) return '#f59e0b';
  return '#22c55e';
};

const getZoneOpacity = (pct) => {
  if (pct < 30) return 0.75;
  if (pct < 60) return 0.55;
  return 0.45;
};

// Approximate polygon bounds per zone (lat/lng offsets from center)
const ZONE_RADIUS = 0.028; // ~3km radius in degrees

export default function BangaloreMap() {
  const { zones } = useContext(AppContext);
  const mapRef = useRef(null);
  const mapInstance = useRef(null);
  const markersRef = useRef([]);

  useEffect(() => {
    // Lazy-load Leaflet to avoid SSR issues
    const L = window.L;
    if (!L) return;

    if (!mapInstance.current) {
      mapInstance.current = L.map(mapRef.current, {
        center: [12.9716, 77.5946],
        zoom: 11,
        zoomControl: true,
        attributionControl: false,
      });

      // Dark tile layer
      L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png', {
        attribution: '© CartoDB',
        subdomains: 'abcd',
        maxZoom: 18,
      }).addTo(mapInstance.current);

      // Attribution control (minimal)
      L.control.attribution({ prefix: 'AquaRL' }).addTo(mapInstance.current);
    }

    // Update zone markers
    const map = mapInstance.current;
    
    // Remove old layers
    markersRef.current.forEach(layer => {
      try { map.removeLayer(layer); } catch (e) {}
    });
    markersRef.current = [];

    zones.forEach(zone => {
      const color = getZoneColor(zone.water_level_pct || 50);
      const opacity = getZoneOpacity(zone.water_level_pct || 50);
      const level = zone.water_level_pct || 50;

      // Draw circle zone
      const circle = L.circle([zone.lat, zone.lng], {
        color: color,
        fillColor: color,
        fillOpacity: opacity,
        weight: 2,
        radius: 2800,
      }).addTo(map);

      // Custom popup
      const popupContent = `
        <div class="zone-popup">
          <h4>${zone.name}</h4>
          <div class="popup-stat">💧 Water Level: <span class="popup-val" style="color:${color}">${level.toFixed(1)}%</span></div>
          <div class="popup-stat">📊 Demand: <span class="popup-val">${(zone.demand || 0).toLocaleString()} kL</span></div>
          <div class="popup-stat">🚰 Supply: <span class="popup-val">${(zone.supply || 0).toLocaleString()} kL</span></div>
          <div class="popup-stat">👥 Population: <span class="popup-val">${(zone.population || 0).toLocaleString()}</span></div>
          <div class="popup-stat">🏷️ Type: <span class="popup-val">${zone.area_type || 'Mixed'}</span></div>
          <div class="popup-stat">⚠️ Status: <span class="popup-val" style="color:${color}">${(zone.status || 'unknown').toUpperCase()}</span></div>
        </div>
      `;

      circle.bindPopup(popupContent, { maxWidth: 220 });

      // Zone label
      const label = L.divIcon({
        className: '',
        html: `
          <div style="
            background: rgba(6,15,30,0.85);
            border: 1px solid ${color};
            border-radius: 6px;
            padding: 3px 7px;
            white-space: nowrap;
            text-align: center;
            font-family: 'Space Grotesk', sans-serif;
          ">
            <div style="font-size: 11px; font-weight: 700; color: ${color}; line-height: 1.2">${zone.name.split(' ')[0]}</div>
            <div style="font-size: 12px; font-weight: 800; color: white; font-family: 'JetBrains Mono', monospace">${level.toFixed(0)}%</div>
          </div>
        `,
        iconAnchor: [40, 15],
        iconSize: [80, 30],
      });

      const labelMarker = L.marker([zone.lat, zone.lng], { icon: label, interactive: false }).addTo(map);

      markersRef.current.push(circle, labelMarker);
    });

    // Pulsing effect for critical zones
    zones.filter(z => (z.water_level_pct || 50) < 30).forEach(zone => {
      const pulseIcon = L.divIcon({
        className: '',
        html: `
          <div style="
            width: 16px; height: 16px;
            background: #ef4444;
            border-radius: 50%;
            animation: pulse 1s ease-in-out infinite;
            box-shadow: 0 0 0 4px rgba(239,68,68,0.3);
          "></div>
        `,
        iconAnchor: [8, 8],
        iconSize: [16, 16],
      });
      const pulse = L.marker([zone.lat + 0.012, zone.lng + 0.015], { icon: pulseIcon, interactive: false }).addTo(map);
      markersRef.current.push(pulse);
    });

  }, [zones]);

  useEffect(() => {
    return () => {
      if (mapInstance.current) {
        mapInstance.current.remove();
        mapInstance.current = null;
      }
    };
  }, []);

  return (
    <div className="map-wrapper" style={{ height: '480px' }}>
      {/* Load Leaflet from CDN */}
      <link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" />
      <script
        src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"
        onLoad={() => {
          if (mapInstance.current === null && mapRef.current) {
            // Trigger re-render after leaflet loads
            window.dispatchEvent(new Event('leaflet-loaded'));
          }
        }}
      />
      <div ref={mapRef} style={{ height: '100%', width: '100%' }} />
      
      {/* Map Legend */}
      <div style={{
        position: 'absolute',
        bottom: 24,
        left: 24,
        background: 'rgba(6,15,30,0.9)',
        border: '1px solid #1e3a5f',
        borderRadius: 8,
        padding: '8px 12px',
        zIndex: 1000,
        pointerEvents: 'none'
      }}>
        {[
          { color: '#ef4444', label: 'Critical (<30%)' },
          { color: '#f59e0b', label: 'Warning (30-60%)' },
          { color: '#22c55e', label: 'Good (>60%)' },
        ].map(item => (
          <div key={item.label} style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 4, fontSize: 11 }}>
            <div style={{ width: 10, height: 10, borderRadius: '50%', background: item.color, flexShrink: 0 }} />
            <span style={{ color: '#94a3b8' }}>{item.label}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
