import { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { Bus, CaretRight, MagnifyingGlass, PushPin, X } from '@phosphor-icons/react';
import type { DayMode, RouteScope, StopCluster, StopDirectionGroup } from '../types/transit';
import {
  formatDistance,
  getDirectionGroupsForScope,
  getUpcomingForDirectionGroup,
  haversineMeters,
} from '../utils/scheduleEngine';
import {
  formatShortCountdown,
  getDistinctNextStop,
  shortDirectionTitle,
} from '../utils/formatters';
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
const PAGE_INITIAL = 5;
const PAGE_STEP = 10;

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
  const [visibleCount, setVisibleCount] = useState(PAGE_INITIAL);

  const handleQueryChange = (next: string) => {
    setQuery(next);
    setVisibleCount(PAGE_INITIAL);
  };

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
        if (ap !== bp && !q) return ap - bp;
        if (a.dist !== null && b.dist !== null) return a.dist - b.dist;
        return a.stop.name.localeCompare(b.stop.name, 'ru');
      });
  }, [stops, coords, query, pinnedIds]);

  const hasQuery = query.trim().length > 0;
  const limit = hasQuery ? Math.max(15, visibleCount) : visibleCount;
  const shown = enriched.slice(0, limit);
  const remaining = enriched.length - shown.length;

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
          onChange={(e) => handleQueryChange(e.target.value)}
          placeholder="Поиск остановки или маршрута..."
          style={{
            flex: 1,
            border: 'none',
            background: 'transparent',
            color: 'var(--text-primary)',
            fontSize: 15,
            outline: 'none',
            minWidth: 0,
          }}
        />
        {query && (
          <button
            type="button"
            onClick={() => handleQueryChange('')}
            aria-label="Очистить поиск"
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
              flexShrink: 0,
            }}
          >
            <X size={12} weight="bold" />
          </button>
        )}
      </div>

      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          fontSize: 12,
          color: 'var(--text-secondary)',
          padding: '0 6px',
        }}
      >
        <span>{hasQuery ? `Найдено: ${enriched.length}` : 'Остановки рядом'}</span>
        {enriched.length > 0 && (
          <span className="tabular" style={{ color: 'var(--text-tertiary)' }}>
            {hasQuery
              ? remaining > 0
                ? `показано ${shown.length}`
                : ''
              : `показано ${shown.length} из ${enriched.length}`}
          </span>
        )}
      </div>

      {shown.length === 0 ? (
        <div
          className="ios-card"
          style={{
            padding: '24px 16px',
            textAlign: 'center',
            fontSize: 14,
            color: 'var(--text-secondary)',
          }}
        >
          Ничего не найдено по «{query.trim()}»
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {shown.map(({ stop, dist, routes }) => {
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
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div style={{ display: 'flex', alignItems: 'baseline', gap: 7, flexWrap: 'wrap' }}>
                      <Bus
                        size={15}
                        weight="fill"
                        style={{ color: 'var(--text-secondary)', flexShrink: 0, alignSelf: 'center' }}
                      />
                      <span style={{ fontSize: 16, fontWeight: 700, color: 'var(--text-primary)' }}>
                        {stop.name}
                      </span>
                      {dist !== null && (
                        <span className="tabular" style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-tertiary)' }}>
                          {formatDistance(dist)}
                        </span>
                      )}
                    </div>
                    <div
                      style={{
                        fontSize: 12,
                        fontWeight: 500,
                        color: 'var(--text-secondary)',
                        marginTop: 2,
                        paddingLeft: 22,
                      }}
                    >
                      Маршруты № {displayRoutes.map((r) => r.name).join(', ')}
                    </div>
                  </div>

                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.88 }}
                    transition={SPRING_TAP}
                    onClick={() => onTogglePin(stop.id)}
                    className="glass-pill"
                    aria-label={isPinned ? 'Убрать из закреплённых' : 'Закрепить'}
                    style={{
                      borderRadius: 999,
                      width: 32,
                      height: 32,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      color: isPinned ? 'var(--ios-blue)' : 'var(--text-tertiary)',
                      cursor: 'pointer',
                      flexShrink: 0,
                    }}
                  >
                    <PushPin
                      size={14}
                      weight={isPinned ? 'fill' : 'regular'}
                      style={{ transform: isPinned ? 'rotate(0deg)' : 'rotate(35deg)', transition: 'transform 0.18s ease' }}
                    />
                  </motion.button>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  {dirGroups.map((dg) => {
                    const { upcoming } = getUpcomingForDirectionGroup(dg, nowDate, dayMode, routeScope, 1);
                    const first = upcoming[0];
                    const distinctNext = getDistinctNextStop(stop, dg, first?.nextStops);

                    return (
                      <motion.button
                        key={dg.id}
                        type="button"
                        whileTap={{ scale: 0.97 }}
                        transition={SPRING_TAP}
                        onClick={() => onSelectDirection(stop, dg)}
                        className="glass-tile"
                        style={{
                          padding: '9px 11px',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: 8,
                          cursor: 'pointer',
                          textAlign: 'left',
                        }}
                      >
                        <div style={{ minWidth: 0, flex: 1 }}>
                          <div
                            style={{
                              fontSize: 13.5,
                              fontWeight: 600,
                              color: 'var(--text-primary)',
                              whiteSpace: 'nowrap',
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                            }}
                          >
                            {shortDirectionTitle(dg.label)}
                          </div>
                          {distinctNext && (
                            <div
                              style={{
                                fontSize: 11.5,
                                color: 'var(--text-secondary)',
                                display: 'flex',
                                alignItems: 'center',
                                marginTop: 2,
                              }}
                            >
                              <NextStopsInline stops={[distinctNext]} maxStops={1} showLeadArrow />
                            </div>
                          )}
                        </div>

                        <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
                          {first ? (
                            <>
                              <RouteBadge name={first.routeName} color={first.routeColor} size="sm" />
                              <span
                                className="tabular"
                                style={{
                                  fontSize: 13,
                                  fontWeight: 700,
                                  color:
                                    !first.isTomorrow && first.minutesAway <= 10
                                      ? 'var(--ios-green)'
                                      : 'var(--text-primary)',
                                  minWidth: 46,
                                  textAlign: 'right',
                                }}
                              >
                                {formatShortCountdown(first.minutesAway, first.time, first.isTomorrow)}
                              </span>
                            </>
                          ) : (
                            <span style={{ fontSize: 11.5, color: 'var(--text-tertiary)' }}>Нет рейсов</span>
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
      )}

      {(remaining > 0 || (shown.length > PAGE_INITIAL && !hasQuery)) && (
        <div style={{ display: 'flex', gap: 8 }}>
          {remaining > 0 && (
            <motion.button
              type="button"
              whileTap={{ scale: 0.98 }}
              transition={SPRING_TAP}
              onClick={() => setVisibleCount((c) => c + PAGE_STEP)}
              className="glass-tile"
              style={{
                flex: 1,
                padding: '12px 16px',
                borderRadius: 18,
                fontSize: 14,
                fontWeight: 600,
                color: 'var(--ios-blue)',
                textAlign: 'center',
                cursor: 'pointer',
              }}
            >
              Показать ещё {Math.min(PAGE_STEP, remaining)}
            </motion.button>
          )}

          {shown.length > PAGE_INITIAL && !hasQuery && (
            <motion.button
              type="button"
              whileTap={{ scale: 0.97 }}
              transition={SPRING_TAP}
              onClick={() => setVisibleCount(PAGE_INITIAL)}
              className="glass-tile"
              style={{
                flexShrink: 0,
                padding: '12px 14px',
                borderRadius: 18,
                fontSize: 13.5,
                fontWeight: 600,
                color: 'var(--text-secondary)',
                cursor: 'pointer',
              }}
            >
              Свернуть
            </motion.button>
          )}
        </div>
      )}
    </div>
  );
}
