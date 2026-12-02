import type { StopCluster, StopDirectionGroup } from '../types/transit';
import { NextStopsInline } from './NextStopsHint';

interface DirectionCompassProps {
  bearing: number;
  size?: number;
  color?: string;
}

export function DirectionArrowIcon({ bearing, size = 14, color = 'var(--ios-blue)' }: DirectionCompassProps) {
  return (
    <span
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        width: size + 8,
        height: size + 8,
        borderRadius: 999,
        background: 'var(--pill-bg)',
        border: '0.5px solid var(--glass-rim-soft)',
        flexShrink: 0,
      }}
      title={`Азимут ${bearing}°`}
    >
      <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        style={{ transform: `rotate(${bearing}deg)`, transition: 'transform 0.25s ease' }}
      >
        <path
          d="M12 3.2L18.4 19.4L12 15.8L5.6 19.4L12 3.2Z"
          fill={color}
        />
      </svg>
    </span>
  );
}

/**
 * Offline vector mini-diagram showing where each platform sits around the stop cluster
 * and which way the selected direction travels. Zero internet required.
 */
export function StreetPlatformDiagram({
  stop,
  selectedGroup,
}: {
  stop: StopCluster;
  selectedGroup: StopDirectionGroup;
}) {
  const pts = stop.directionGroups;
  const lats = [stop.lat, ...pts.map((d) => d.platformLat)];
  const lons = [stop.lon, ...pts.map((d) => d.platformLon)];
  const minLat = Math.min(...lats);
  const maxLat = Math.max(...lats);
  const minLon = Math.min(...lons);
  const maxLon = Math.max(...lons);

  const cosLat = Math.cos((stop.lat * Math.PI) / 180);
  const spanM = Math.max(
    80,
    (maxLat - minLat) * 111320 * 1.9,
    (maxLon - minLon) * 111320 * cosLat * 1.9
  );

  const toXY = (lat: number, lon: number) => {
    const dxM = (lon - stop.lon) * 111320 * cosLat;
    const dyM = (lat - stop.lat) * 111320;
    return {
      x: 100 + (dxM / (spanM / 2)) * 62,
      y: 70 - (dyM / (spanM / 2)) * 45,
    };
  };

  const selXY = toXY(selectedGroup.platformLat, selectedGroup.platformLon);
  const rad = (selectedGroup.bearing * Math.PI) / 180;
  const vecX = selXY.x + Math.sin(rad) * 34;
  const vecY = selXY.y - Math.cos(rad) * 34;

  const cardinalLabel = (brg: number) => {
    const dirs = ['на север', 'на северо-восток', 'на восток', 'на юго-восток', 'на юг', 'на юго-запад', 'на запад', 'на северо-запад'];
    return dirs[Math.round(brg / 45) % 8];
  };

  return (
    <div
      className="glass-tile"
      style={{
        padding: 12,
        display: 'flex',
        alignItems: 'center',
        gap: 12,
      }}
    >
      <svg
        width="124"
        height="88"
        viewBox="0 0 200 140"
        style={{
          borderRadius: 12,
          background: 'rgba(0, 0, 0, 0.28)',
          border: '0.5px solid var(--glass-rim-soft)',
          flexShrink: 0,
        }}
      >
        <circle cx="100" cy="70" r="28" fill="none" stroke="rgba(255,255,255,0.12)" strokeDasharray="3 3" />
        <circle cx="100" cy="70" r="54" fill="none" stroke="rgba(255,255,255,0.08)" strokeDasharray="3 3" />
        <text x="184" y="18" fill="var(--text-tertiary)" fontSize="11" fontWeight="700" textAnchor="middle">
          С
        </text>
        {pts.map((dg) => {
          if (dg.id === selectedGroup.id) return null;
          const p = toXY(dg.platformLat, dg.platformLon);
          return (
            <g key={dg.id} opacity={0.45}>
              <circle cx={p.x} cy={p.y} r="5" fill="var(--text-secondary)" />
            </g>
          );
        })}
        <line
          x1={selXY.x}
          y1={selXY.y}
          x2={vecX}
          y2={vecY}
          stroke="var(--ios-green)"
          strokeWidth="3.5"
          strokeLinecap="round"
        />
        <circle cx={vecX} cy={vecY} r="3.5" fill="var(--ios-green)" />
        <circle cx={selXY.x} cy={selXY.y} r="10" fill="rgba(56, 226, 117, 0.24)" />
        <circle cx={selXY.x} cy={selXY.y} r="5.5" fill="var(--ios-green)" stroke="#fff" strokeWidth="1.5" />
      </svg>

      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--ios-green)', marginBottom: 3 }}>
          Движение {cardinalLabel(selectedGroup.bearing)} ({selectedGroup.bearing}°)
        </div>
        <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-primary)', lineHeight: 1.3 }}>
          {selectedGroup.nextHint ? (
            <NextStopsInline nextHint={selectedGroup.nextHint} prefix="далее:" maxStops={3} />
          ) : (
            'Следующая остановка уточнена'
          )}
        </div>
        <div style={{ fontSize: 11.5, color: 'var(--text-secondary)', marginTop: 4, lineHeight: 1.35 }}>
          {stop.platforms.length > 1
            ? `У остановки «${stop.name}» ${stop.platforms.length} павильона — зелёная точка показывает нужную сторону.`
            : 'Оба направления проходят через единую площадку — ориентируйтесь по трафарету на автобусе.'}
        </div>
      </div>
    </div>
  );
}
