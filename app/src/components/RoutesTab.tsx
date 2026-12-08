import { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { ArrowRight, Bus, CaretLeft, CaretRight, Info } from '@phosphor-icons/react';
import type { DayMode, RouteStopEntry, TransitRoute } from '../types/transit';
import { formatCountdown, getNowServiceMinutes, resolveDayType, toServiceMinutes } from '../utils/scheduleEngine';
import { formatRouteSubtitle, pluralizeStops } from '../utils/formatters';
import { RouteBadge } from './RouteBadge';

interface RoutesTabProps {
  routes: TransitRoute[];
  nowDate: Date;
  dayMode: DayMode;
  myRouteIds: string[];
  selectedRouteId: string | null;
  onSelectRouteId: (routeId: string | null) => void;
}

const SPRING_PILL = { type: 'spring' as const, stiffness: 420, damping: 32 };

export function RoutesTab({
  routes,
  nowDate,
  dayMode,
  myRouteIds,
  selectedRouteId,
  onSelectRouteId,
}: RoutesTabProps) {
  const [dirIdx, setDirIdx] = useState(0);
  const [expandedStopKey, setExpandedStopKey] = useState<string | null>(null);

  const selectedRoute = useMemo(
    () => (selectedRouteId ? routes.find((r) => r.id === selectedRouteId) ?? null : null),
    [routes, selectedRouteId]
  );

  const primaryRoutes = useMemo(() => routes.filter((r) => myRouteIds.includes(r.id)), [routes, myRouteIds]);
  const otherRoutes = useMemo(() => routes.filter((r) => !myRouteIds.includes(r.id)), [routes, myRouteIds]);

  const serviceDate = useMemo(() => {
    const d = new Date(nowDate);
    if (d.getHours() < 4) d.setDate(d.getDate() - 1);
    return d;
  }, [nowDate]);

  const activeDayType = resolveDayType(serviceDate, dayMode);
  const nowSvc = getNowServiceMinutes(nowDate);

  const getNextForStop = (st: RouteStopEntry) => {
    const times = activeDayType === 'weekday' ? st.weekday : st.weekend;
    for (const t of times) {
      const m = toServiceMinutes(t);
      if (m >= nowSvc) return { time: t, mins: m - nowSvc };
    }
    return null;
  };

  if (selectedRoute) {
    const activeDir = selectedRoute.directions[dirIdx] ?? selectedRoute.directions[0];
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <motion.button
          type="button"
          whileTap={{ scale: 0.96 }}
          onClick={() => {
            onSelectRouteId(null);
            setDirIdx(0);
            setExpandedStopKey(null);
          }}
          style={{
            border: 'none',
            background: 'transparent',
            color: 'var(--ios-blue)',
            display: 'inline-flex',
            alignItems: 'center',
            gap: 4,
            fontSize: 15,
            fontWeight: 600,
            padding: 0,
            cursor: 'pointer',
            alignSelf: 'flex-start',
          }}
        >
          <CaretLeft size={18} weight="bold" />
          <span>Все маршруты</span>
        </motion.button>

        <div className="ios-card" style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <RouteBadge name={selectedRoute.name} color={selectedRoute.color} size="lg" />
            <div>
              <div style={{ fontSize: 18, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 6 }}>
                <Bus size={16} weight="fill" style={{ color: 'var(--text-secondary)' }} />
                <span>Маршрут №{selectedRoute.name}</span>
              </div>
              <div style={{ fontSize: 12.5, color: 'var(--text-secondary)', marginTop: 1 }}>
                {activeDayType === 'weekday' ? 'Будни' : 'Выходные'} · {pluralizeStops(activeDir?.stops.length ?? 0)}
              </div>
            </div>
          </div>

          {selectedRoute.notes.length > 0 && (
            <div
              style={{
                background: 'rgba(245, 166, 35, 0.12)',
                border: '0.5px solid rgba(245, 166, 35, 0.28)',
                borderRadius: 12,
                padding: '8px 10px',
                fontSize: 12,
                color: 'var(--ios-orange)',
                display: 'flex',
                gap: 7,
                alignItems: 'flex-start',
              }}
            >
              <Info size={15} weight="fill" style={{ flexShrink: 0, marginTop: 1 }} />
              <div>{selectedRoute.notes.join(' · ')}</div>
            </div>
          )}

          {selectedRoute.directions.length > 1 && (
            <div className="ios-segmented" style={{ width: '100%', display: 'grid', gridTemplateColumns: '1fr 1fr' }}>
              {selectedRoute.directions.map((d, i) => {
                const isAct = dirIdx === i;
                return (
                  <button
                    key={d.dirIndex}
                    type="button"
                    className={isAct ? 'active' : ''}
                    onClick={() => {
                      setDirIdx(i);
                      setExpandedStopKey(null);
                    }}
                    style={{
                      padding: '6px 8px',
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: 5,
                      minWidth: 0,
                    }}
                  >
                    {isAct && (
                      <motion.span
                        layoutId="route-dir-seg"
                        className="ios-seg-thumb"
                        transition={SPRING_PILL}
                      />
                    )}
                    <ArrowRight size={12} weight="bold" style={{ flexShrink: 0 }} />
                    <span
                      style={{
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                        minWidth: 0,
                      }}
                    >
                      {d.destination}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div className="ios-card" style={{ overflow: 'hidden' }}>
          {activeDir?.stops.map((st, idx) => {
            const key = `${dirIdx}-${st.seq}-${idx}`;
            const expanded = expandedStopKey === key;
            const times = activeDayType === 'weekday' ? st.weekday : st.weekend;
            const nextTrip = st.isArrivalOnly ? null : getNextForStop(st);
            const isSoon = Boolean(nextTrip && nextTrip.mins <= 10);

            return (
              <div key={key} style={{ borderTop: idx > 0 ? '0.5px solid var(--separator)' : 'none' }}>
                <button
                  type="button"
                  onClick={() => setExpandedStopKey(expanded ? null : key)}
                  style={{
                    width: '100%',
                    border: 'none',
                    background: 'transparent',
                    padding: '11px 14px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 10,
                    cursor: 'pointer',
                    textAlign: 'left',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                    <span
                      className="tabular"
                      style={{
                        width: 22,
                        height: 22,
                        borderRadius: 999,
                        background: isSoon ? 'rgba(52, 211, 116, 0.16)' : 'var(--pill-bg)',
                        border: isSoon
                          ? '1px solid var(--ios-green)'
                          : '0.5px solid var(--glass-rim-soft)',
                        color: isSoon ? 'var(--ios-green)' : 'var(--text-secondary)',
                        fontSize: 11,
                        fontWeight: 700,
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        flexShrink: 0,
                      }}
                    >
                      {idx + 1}
                    </span>
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontSize: 14.5, fontWeight: 600, color: 'var(--text-primary)' }}>
                        {st.name}
                      </div>
                      {st.isArrivalOnly && (
                        <div style={{ fontSize: 11, color: 'var(--text-tertiary)' }}>Конечная</div>
                      )}
                    </div>
                  </div>

                  <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
                    {nextTrip ? (
                      <span
                        className="tabular"
                        style={{
                          fontSize: 13,
                          fontWeight: 700,
                          color: isSoon ? 'var(--ios-green)' : 'var(--text-primary)',
                        }}
                      >
                        {nextTrip.time} · {formatCountdown(nextTrip.mins)}
                      </span>
                    ) : (
                      <span className="tabular" style={{ fontSize: 12, color: 'var(--text-tertiary)' }}>
                        {times.length} рейсов
                      </span>
                    )}
                    <CaretRight
                      size={14}
                      weight="bold"
                      style={{
                        color: 'var(--text-tertiary)',
                        transform: expanded ? 'rotate(90deg)' : 'none',
                        transition: 'transform 0.15s ease',
                      }}
                    />
                  </div>
                </button>

                {expanded && (
                  <div
                    style={{
                      padding: '0 14px 12px 46px',
                      display: 'flex',
                      flexWrap: 'wrap',
                      gap: 5,
                    }}
                  >
                    {times.map((t) => {
                      const passed = toServiceMinutes(t) < nowSvc;
                      return (
                        <span
                          key={t}
                          className="tabular"
                          style={{
                            fontSize: 12.5,
                            fontWeight: 600,
                            padding: '3px 7px',
                            borderRadius: 7,
                            background: 'var(--glass-bg-tile)',
                            border: '0.5px solid var(--glass-rim-soft)',
                            color: passed ? 'var(--text-tertiary)' : 'var(--text-primary)',
                            opacity: passed ? 0.45 : 1,
                          }}
                        >
                          {t}
                        </span>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  const renderGroup = (title: string, list: TransitRoute[]) => (
    <div>
      <div className="ios-section-title">{title}</div>
      <div className="ios-card" style={{ overflow: 'hidden' }}>
        {list.map((r, idx) => (
          <button
            key={r.id}
            type="button"
            onClick={() => {
              onSelectRouteId(r.id);
              setDirIdx(0);
              setExpandedStopKey(null);
            }}
            style={{
              width: '100%',
              border: 'none',
              background: 'transparent',
              padding: '12px 14px',
              borderTop: idx > 0 ? '0.5px solid var(--separator)' : 'none',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 10,
              cursor: 'pointer',
              textAlign: 'left',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 11, minWidth: 0 }}>
              <RouteBadge name={r.name} color={r.color} size="lg" />
              <div style={{ minWidth: 0 }}>
                <div
                  style={{
                    fontSize: 15,
                    fontWeight: 700,
                    color: 'var(--text-primary)',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 5,
                    flexWrap: 'wrap',
                  }}
                >
                  <span>{r.directions[0]?.origin}</span>
                  <ArrowRight size={12} weight="bold" style={{ color: 'var(--text-tertiary)', flexShrink: 0 }} />
                  <span>{r.directions[0]?.destination}</span>
                </div>
                <div
                  style={{
                    fontSize: 12,
                    color: 'var(--text-secondary)',
                    marginTop: 2,
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {formatRouteSubtitle(r)}
                </div>
              </div>
            </div>
            <CaretRight size={16} weight="bold" style={{ color: 'var(--text-tertiary)', flexShrink: 0 }} />
          </button>
        ))}
      </div>
    </div>
  );

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      {primaryRoutes.length > 0 && renderGroup('Мои маршруты', primaryRoutes)}
      {otherRoutes.length > 0 && renderGroup('Остальные городские', otherRoutes)}
    </div>
  );
}
