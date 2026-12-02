import { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { Bus, CaretRight, MagnifyingGlass, PushPin, X } from '@phosphor-icons/react';
import type { DayMode, RouteScope, StopCluster, StopDirectionGroup } from '../types/transit';
import {
  formatCountdown,
  formatDistance,
  getDirectionGroupsForScope,
  getUpcomingForDirectionGroup,
  haversineMeters,
} from '../utils/scheduleEngine';
import { DirectionArrowIcon } from './DirectionCompass';
import { NextStopsInline } from './NextStopsHint';
import { RouteBadge } from './RouteBadge';

interface StopsTabProps {
  stops: StopCluster[];
  pinnedIds: string[];
  coords: { lat: number; lon: number } | null;
  nowDate: Date;
  dayMode: DayMode;
  routeScope: RouteScope;
  onTogglePin: (stopId: string) => void;
  onSelectDirection: (stop: StopCluster, dg: StopDirectionGroup) => void;
}

const SPRING_TAP = { type: 'spring' as const, stiffness: 460, damping: 30 };

export function StopsTab({
  stops,
  pinnedIds,
  coords,
  nowDate,
  dayMode,
  routeScope,
  onTogglePin,
  onSelectDirection,
}: StopsTabProps) {
  const [query, setQuery] = useState('');

  const enriched = useMemo(() => {
    const q = query.trim().toLowerCase();
    return stops
      .map((s) => {
        const dist = coords ? haversineMeters(coords.lat, coords.lon, s.lat, s.lon) : null;
        const routeSet = new Map<string, { id: string; name: string; color: string; priority: boolean }>();
        for (const dg of s.directionGroups) {
          for (const b of dg.branches) {
            if (!routeSet.has(b.routeId)) {
              routeSet.set(b.routeId, {
                id: b.routeId,
                name: b.routeName,
                color: b.routeColor,
                priority: b.priority,
              });
            }
          }
        }
        const routes = [...routeSet.values()];
        return { stop: s, dist, routes };
      })
      .filter(({ stop, routes }) => {
        if (!q) return true;
        if (stop.name.toLowerCase().includes(q)) return true;
        return routes.some((r) => r.name.toLowerCase() === q || r.name.toLowerCase().includes(q));
      })
      .sort((a, b) => {
        const ap = pinnedIds.includes(a.stop.id) ? 0 : 1;
        const bp = pinnedIds.includes(b.stop.id) ? 0 : 1;
        if (ap !== bp && !query.trim()) return ap - bp;
        if (a.dist !== null && b.dist !== null) return a.dist - b.dist;
        return a.stop.name.localeCompare(b.stop.name, 'ru');
      });
  }, [stops, coords, query, pinnedIds]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      {/* iOS Liquid Glass Search Bar */}
      <div
        className="ios-card"
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 8,
          borderRadius: 18,
          padding: '10px 13px',
        }}
      >
        <MagnifyingGlass size={16} weight="bold" style={{ color: 'var(--text-tertiary)', flexShrink: 0 }} />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Остановка или маршрут (Учхоз, 1А...)"
          style={{
            flex: 1,
            border: 'none',
            background: 'transparent',
            color: 'var(--text-primary)',
            fontSize: 15,
            outline: 'none',
          }}
        />
        {query && (
          <button
            type="button"
            onClick={() => setQuery('')}
            style={{
              border: 'none',
              background: 'var(--pill-bg)',
              color: 'var(--text-secondary)',
              width: 22,
              height: 22,
              borderRadius: 999,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
            }}
          >
            <X size={12} weight="bold" />
          </button>
        )}
      </div>

      <div style={{ fontSize: 12.5, color: 'var(--text-secondary)', padding: '0 6px' }}>
        Найдено остановок: {enriched.length}
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        {enriched.map(({ stop, dist, routes }) => {
          const isPinned = pinnedIds.includes(stop.id);
          const dirGroups = getDirectionGroupsForScope(stop, routeScope);
          const visibleRoutes = routeScope === 'priority' ? routes.filter((r) => r.priority) : routes;
          const displayRoutes = visibleRoutes.length > 0 ? visibleRoutes : routes;

          return (
            <div
              key={stop.id}
              className="ios-card"
              style={{
                padding: '12px 14px',
                display: 'flex',
                flexDirection: 'column',
                gap: 9,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
                <div style={{ minWidth: 0 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 7, flexWrap: 'wrap' }}>
                    <Bus size={16} weight="fill" style={{ color: 'var(--ios-blue)', flexShrink: 0 }} />
                    <span style={{ fontSize: 16, fontWeight: 700 }}>{stop.name}</span>
                    {dist !== null && (
                      <span className="tabular" style={{ fontSize: 12, color: 'var(--text-tertiary)' }}>
                        {formatDistance(dist)}
                      </span>
                    )}
                  </div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginTop: 6 }}>
                    {displayRoutes.map((r) => (
                      <RouteBadge key={r.id} name={r.name} color={r.color} size="sm" />
                    ))}
                  </div>
                </div>

                <motion.button
                  type="button"
                  whileTap={{ scale: 0.88 }}
                  transition={SPRING_TAP}
                  onClick={() => onTogglePin(stop.id)}
                  className="glass-pill"
                  aria-label="Закрепить"
                  style={{
                    borderRadius: 999,
                    width: 34,
                    height: 34,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    color: isPinned ? 'var(--ios-blue)' : 'var(--text-tertiary)',
                    cursor: 'pointer',
                    flexShrink: 0,
                  }}
                >
                  <PushPin
                    size={15}
                    weight={isPinned ? 'fill' : 'regular'}
                    style={{ transform: isPinned ? 'rotate(0deg)' : 'rotate(35deg)' }}
                  />
                </motion.button>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                {dirGroups.map((dg) => {
                  const { upcoming } = getUpcomingForDirectionGroup(dg, nowDate, dayMode, routeScope, 1);
                  const first = upcoming[0];
                  return (
                    <motion.button
                      key={dg.id}
                      type="button"
                      whileTap={{ scale: 0.97 }}
                      transition={SPRING_TAP}
                      onClick={() => onSelectDirection(stop, dg)}
                      className="glass-tile"
                      style={{
                        borderRadius: 14,
                        padding: '8px 10px',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 8,
                        cursor: 'pointer',
                        textAlign: 'left',
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: 7, minWidth: 0 }}>
                        <DirectionArrowIcon bearing={dg.bearing} size={10} color="var(--ios-blue)" />
                        <div style={{ minWidth: 0 }}>
                          <div style={{ fontSize: 13.5, fontWeight: 600, color: 'var(--text-primary)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                            {dg.label}
                          </div>
                          {dg.nextHint && (
                            <div style={{ fontSize: 11, color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', marginTop: 1 }}>
                              <NextStopsInline nextHint={dg.nextHint} maxStops={2} prefix="далее:" />
                            </div>
                          )}
                        </div>
                      </div>

                      <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
                        {first && (
                          <span
                            className="tabular"
                            style={{
                              fontSize: 12.5,
                              fontWeight: 700,
                              color: first.minutesAway <= 10 && !first.isTomorrow ? 'var(--ios-green)' : 'var(--text-primary)',
                            }}
                          >
                            {first.time} · {formatCountdown(first.minutesAway, first.isTomorrow)}
                          </span>
                        )}
                        <CaretRight size={13} weight="bold" style={{ color: 'var(--text-tertiary)' }} />
                      </div>
                    </motion.button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
