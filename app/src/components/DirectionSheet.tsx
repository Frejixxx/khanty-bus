import { useMemo, useState } from 'react';
import { Drawer } from 'vaul';
import { motion } from 'framer-motion';
import {
  ArrowRight,
  ArrowSquareOut,
  CaretRight,
  Clock,
  ListNumbers,
  X,
} from '@phosphor-icons/react';
import type {
  DayMode,
  RouteScope,
  StopCluster,
  StopDirectionGroup,
  TransitRoute,
} from '../types/transit';
import { filterBranches, getFullDaySchedule } from '../utils/scheduleEngine';
import { shortDirectionTitle } from '../utils/formatters';
import { NextStopsInline } from './NextStopsHint';
import { RouteBadge } from './RouteBadge';

interface DirectionSheetProps {
  stop: StopCluster;
  directionGroup: StopDirectionGroup;
  routes: TransitRoute[];
  nowDate: Date;
  dayMode: DayMode;
  routeScope: RouteScope;
  myRouteIds: string[];
  onClose: () => void;
}

const SPRING_PILL = { type: 'spring' as const, stiffness: 420, damping: 32 };

export function DirectionSheet({
  stop,
  directionGroup,
  routes,
  nowDate,
  dayMode,
  routeScope,
  myRouteIds,
  onClose,
}: DirectionSheetProps) {
  const [tab, setTab] = useState<'schedule' | 'stops'>('schedule');
  const [selectedRouteId, setSelectedRouteId] = useState<string | 'all'>('all');
  const [showPassed, setShowPassed] = useState(false);

  const visibleBranches = useMemo(
    () => filterBranches(directionGroup.branches, routeScope, myRouteIds),
    [directionGroup.branches, routeScope, myRouteIds]
  );

  const routePills = useMemo(() => {
    const map = new Map<string, { id: string; name: string; color: string; viaShort: string }>();
    for (const br of visibleBranches) {
      if (!map.has(br.routeId)) {
        map.set(br.routeId, {
          id: br.routeId,
          name: br.routeName,
          color: br.routeColor,
          viaShort: br.viaShort,
        });
      }
    }
    return [...map.values()];
  }, [visibleBranches]);

  const { entries, dayType } = useMemo(
    () => getFullDaySchedule(directionGroup, nowDate, dayMode, routeScope, selectedRouteId, myRouteIds),
    [directionGroup, nowDate, dayMode, routeScope, selectedRouteId, myRouteIds]
  );

  const groupedByHour = useMemo(() => {
    const map = new Map<string, typeof entries>();
    for (const e of entries) {
      const hour = e.time.split(':')[0];
      const bucket = map.get(hour);
      if (bucket) bucket.push(e);
      else map.set(hour, [e]);
    }
    return [...map.entries()];
  }, [entries]);

  const { passedHours, activeHours } = useMemo(() => {
    const passed: typeof groupedByHour = [];
    const active: typeof groupedByHour = [];
    for (const item of groupedByHour) {
      if (item[1].every((e) => e.passed)) passed.push(item);
      else active.push(item);
    }
    return { passedHours: passed, activeHours: active };
  }, [groupedByHour]);

  const displayedHours =
    showPassed || activeHours.length === 0 ? groupedByHour : activeHours;

  const branchChains = useMemo(() => {
    return visibleBranches.map((br) => {
      const routeObj = routes.find((r) => r.id === br.routeId);
      const dirObj = routeObj?.directions[br.dirIndex];
      let remaining: string[] = [];
      if (dirObj) {
        const idx = dirObj.stops.findIndex(
          (s) => s.name === stop.name && !s.isArrivalOnly
        );
        if (idx !== -1) {
          remaining = dirObj.stops.slice(idx + 1).map((s) => s.name);
        }
      }
      if (remaining.length === 0) remaining = br.nextStops;
      return { branch: br, remaining };
    });
  }, [visibleBranches, routes, stop.name]);

  const yandexPointUrl = `https://yandex.ru/maps/?pt=${directionGroup.platformLon},${directionGroup.platformLat}&z=17&l=map`;

  return (
    <Drawer.Root open={true} onOpenChange={(open) => { if (!open) onClose(); }}>
      <Drawer.Portal>
        <Drawer.Overlay className="vaul-overlay" />
        <Drawer.Content className="vaul-content">
          {/* Grabber Handle */}
          <div style={{ display: 'flex', justifyContent: 'center', padding: '10px 0 4px', flexShrink: 0 }}>
            <div style={{ width: 38, height: 4.5, borderRadius: 999, background: 'var(--text-tertiary)', opacity: 0.6 }} />
          </div>

          {/* Header */}
          <div
            style={{
              padding: '4px 16px 12px',
              borderBottom: '0.5px solid var(--separator)',
              display: 'flex',
              alignItems: 'flex-start',
              justifyContent: 'space-between',
              gap: 10,
              flexShrink: 0,
            }}
          >
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--text-secondary)' }}>
                {stop.name} · {dayType === 'weekday' ? 'Будни' : 'Выходные'}
              </div>
              <Drawer.Title style={{ margin: '2px 0 0', fontSize: 20, fontWeight: 700, letterSpacing: '-0.02em', color: 'var(--text-primary)' }}>
                {shortDirectionTitle(directionGroup.label)}
              </Drawer.Title>
              <Drawer.Description className="sr-only">
                Подробное расписание и остановки направления {shortDirectionTitle(directionGroup.label)}
              </Drawer.Description>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Закрыть"
              className="glass-pill"
              style={{
                width: 30,
                height: 30,
                borderRadius: 999,
                color: 'var(--text-secondary)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
                flexShrink: 0,
              }}
            >
              <X size={15} weight="bold" />
            </button>
          </div>

          {/* Scrollable Body */}
          <div style={{ flex: 1, overflowY: 'auto', padding: '12px 16px calc(24px + env(safe-area-inset-bottom))', display: 'flex', flexDirection: 'column', gap: 12 }}>
            {/* Compact Next Stops + Map Strip */}
            <div
              className="glass-tile"
              style={{
                padding: '10px 12px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 10,
                flexShrink: 0,
              }}
            >
              <div style={{ minWidth: 0, flex: 1 }}>
                <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-primary)', lineHeight: 1.35 }}>
                  {directionGroup.nextHint ? (
                    <NextStopsInline
                      nextHint={directionGroup.nextHint}
                      prefix="Далее:"
                      maxStops={3}
                      wrap
                    />
                  ) : (
                    'Маршрут по направлению'
                  )}
                </div>
                {stop.platforms.length > 1 && (
                  <div style={{ fontSize: 11.5, color: 'var(--text-secondary)', marginTop: 3, lineHeight: 1.3 }}>
                    У остановки несколько павильонов — нужная сторона на карте
                  </div>
                )}
              </div>

              <a
                href={yandexPointUrl}
                target="_blank"
                rel="noreferrer"
                className="glass-pill"
                style={{
                  borderRadius: 999,
                  padding: '6px 10px',
                  fontSize: 12,
                  fontWeight: 600,
                  color: 'var(--ios-blue)',
                  textDecoration: 'none',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 4,
                  flexShrink: 0,
                }}
              >
                <span>На карте</span>
                <ArrowSquareOut size={13} weight="bold" />
              </a>
            </div>

            {/* Sub-tab switcher with Spring Pill */}
            <div style={{ flexShrink: 0 }}>
              <div className="ios-segmented" style={{ width: '100%', display: 'grid', gridTemplateColumns: '1fr 1fr' }}>
                <button
                  type="button"
                  className={tab === 'schedule' ? 'active' : ''}
                  onClick={() => setTab('schedule')}
                  style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 5 }}
                >
                  {tab === 'schedule' && (
                    <motion.span layoutId="sheet-subtab" className="ios-seg-thumb" transition={SPRING_PILL} />
                  )}
                  <Clock size={14} weight={tab === 'schedule' ? 'fill' : 'regular'} />
                  <span>Расписание</span>
                </button>
                <button
                  type="button"
                  className={tab === 'stops' ? 'active' : ''}
                  onClick={() => setTab('stops')}
                  style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 5 }}
                >
                  {tab === 'stops' && (
                    <motion.span layoutId="sheet-subtab" className="ios-seg-thumb" transition={SPRING_PILL} />
                  )}
                  <ListNumbers size={14} weight={tab === 'stops' ? 'fill' : 'regular'} />
                  <span>Остановки</span>
                </button>
              </div>
            </div>

            {tab === 'schedule' ? (
              <>
                {routePills.length > 1 && (
                  <div className="no-scrollbar" style={{ display: 'flex', gap: 6, overflowX: 'auto', paddingBottom: 2, flexShrink: 0 }}>
                    <button
                      type="button"
                      onClick={() => setSelectedRouteId('all')}
                      style={{
                        border: '0.5px solid var(--glass-rim-soft)',
                        borderRadius: 999,
                        padding: '6px 12px',
                        fontSize: 12.5,
                        fontWeight: 600,
                        cursor: 'pointer',
                        background: selectedRouteId === 'all' ? 'var(--ios-blue)' : 'var(--pill-bg)',
                        color: selectedRouteId === 'all' ? '#fff' : 'var(--text-secondary)',
                        flexShrink: 0,
                        minHeight: 30,
                      }}
                    >
                      Все ({routePills.length})
                    </button>
                    {routePills.map((rp) => {
                      const active = selectedRouteId === rp.id;
                      return (
                        <button
                          key={rp.id}
                          type="button"
                          onClick={() => setSelectedRouteId(active ? 'all' : rp.id)}
                          style={{
                            border: active ? `1px solid ${rp.color}` : '0.5px solid var(--glass-rim-soft)',
                            borderRadius: 999,
                            padding: '5px 10px',
                            fontSize: 12.5,
                            fontWeight: 600,
                            cursor: 'pointer',
                            background: active ? 'var(--glass-bg-tile)' : 'var(--pill-bg)',
                            color: 'var(--text-primary)',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 5,
                            flexShrink: 0,
                            minHeight: 30,
                          }}
                        >
                          <span
                            style={{
                              width: 7,
                              height: 7,
                              borderRadius: 999,
                              background: rp.color,
                            }}
                          />
                          <span>№{rp.name}</span>
                          {rp.viaShort && (
                            <span style={{ fontSize: 11, color: 'var(--text-secondary)' }}>
                              · {rp.viaShort === 'через Объездную' ? 'Объездная' : rp.viaShort === 'через Гагарина' ? 'Гагарина' : rp.viaShort}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}

                <div
                  className="glass-tile"
                  style={{
                    borderRadius: 18,
                    overflow: 'hidden',
                    flexShrink: 0,
                  }}
                >
                  {groupedByHour.length === 0 ? (
                    <div style={{ padding: 20, textAlign: 'center', fontSize: 13.5, color: 'var(--text-secondary)' }}>
                      По этому фильтру рейсов нет
                    </div>
                  ) : (
                    <>
                      {passedHours.length > 0 && activeHours.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setShowPassed((v) => !v)}
                          style={{
                            width: '100%',
                            border: 'none',
                            background: 'rgba(255, 255, 255, 0.03)',
                            borderBottom: '0.5px solid var(--separator)',
                            padding: '9px 12px',
                            fontSize: 12.5,
                            fontWeight: 600,
                            color: 'var(--ios-blue)',
                            cursor: 'pointer',
                            textAlign: 'center',
                          }}
                        >
                          {showPassed
                            ? 'Скрыть прошедшие рейсы'
                            : `Показать прошедшие (${passedHours[0][0]}:00 – ${passedHours[passedHours.length - 1][0]}:59)`}
                        </button>
                      )}
                      {displayedHours.map(([hour, list], hIdx) => (
                        <div
                          key={hour}
                          style={{
                            display: 'grid',
                            gridTemplateColumns: '44px 1fr',
                            gap: 10,
                            padding: '10px 12px',
                            borderTop: hIdx > 0 ? '0.5px solid var(--separator)' : 'none',
                            alignItems: 'start',
                          }}
                        >
                          <div
                            className="tabular"
                            style={{
                              fontSize: 15,
                              fontWeight: 700,
                              color: list.every((i) => i.passed) ? 'var(--text-tertiary)' : 'var(--text-secondary)',
                              paddingTop: 4,
                            }}
                          >
                            {hour}:
                          </div>
                          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                            {list.map((e, i) => (
                              <div
                                key={`${e.routeId}-${e.time}-${i}`}
                                className="tabular"
                                style={{
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: 5,
                                  padding: '4px 8px',
                                  borderRadius: 9,
                                  background: e.isNext
                                    ? 'rgba(52, 211, 116, 0.16)'
                                    : e.passed
                                      ? 'transparent'
                                      : 'var(--pill-bg)',
                                  border: e.isNext
                                    ? '1px solid var(--ios-green)'
                                    : e.passed
                                      ? '0.5px solid transparent'
                                      : '0.5px solid var(--glass-rim-soft)',
                                  opacity: e.passed ? 0.36 : 1,
                                }}
                              >
                                <span
                                  style={{
                                    width: 6.5,
                                    height: 6.5,
                                    borderRadius: 999,
                                    background: e.routeColor,
                                    flexShrink: 0,
                                  }}
                                />
                                <span style={{ fontSize: 13.5, fontWeight: e.isNext ? 700 : 600 }}>
                                  {e.time}
                                </span>
                                <span style={{ fontSize: 11, fontWeight: 700, color: e.routeColor }}>
                                  {e.routeName}
                                </span>
                              </div>
                            ))}
                          </div>
                        </div>
                      ))}
                    </>
                  )}
                </div>
              </>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10, flexShrink: 0 }}>
                {branchChains.map(({ branch, remaining }, idx) => (
                  <div
                    key={`${branch.routeId}-${branch.dirIndex}-${idx}`}
                    className="glass-tile"
                    style={{
                      borderRadius: 18,
                      padding: 12,
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
                      <RouteBadge name={branch.routeName} color={branch.routeColor} size="md" />
                      <div>
                        <div style={{ fontSize: 14, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 5 }}>
                          <ArrowRight size={12} weight="bold" style={{ color: 'var(--text-tertiary)' }} />
                          <span>{branch.destination}</span>
                        </div>
                        {branch.viaShort && (
                          <div style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>{branch.viaShort}</div>
                        )}
                      </div>
                    </div>
                    <div style={{ fontSize: 12.5, lineHeight: 1.75, color: 'var(--text-secondary)', display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '2px 4px' }}>
                      <span style={{ color: 'var(--ios-green)', fontWeight: 700 }}>{stop.name}</span>
                      {remaining.map((stName, i) => (
                        <span key={`${stName}-${i}`} style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                          <CaretRight size={10} weight="bold" style={{ color: 'var(--text-tertiary)' }} />
                          <span style={{ color: i === remaining.length - 1 ? 'var(--text-primary)' : undefined, fontWeight: i === remaining.length - 1 ? 600 : 400 }}>
                            {stName}
                          </span>
                        </span>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </Drawer.Content>
      </Drawer.Portal>
    </Drawer.Root>
  );
}
