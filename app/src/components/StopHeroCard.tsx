import { motion } from 'framer-motion';
import { Bus, CaretRight, PushPin } from '@phosphor-icons/react';
import type { DayMode, RouteScope, StopCluster, StopDirectionGroup } from '../types/transit';
import {
  formatCountdown,
  formatDistance,
  getDirectionGroupsForScope,
  getUpcomingForDirectionGroup,
} from '../utils/scheduleEngine';
import { DirectionArrowIcon } from './DirectionCompass';
import { NextStopsInline } from './NextStopsHint';
import { RouteBadge } from './RouteBadge';

interface StopHeroCardProps {
  stop: StopCluster;
  distanceMeters: number | null;
  isPinned: boolean;
  onTogglePin: (stopId: string) => void;
  onSelectDirection: (stop: StopCluster, dg: StopDirectionGroup) => void;
  nowDate: Date;
  dayMode: DayMode;
  routeScope: RouteScope;
  contextLabel?: string;
}

const SPRING_TAP = { type: 'spring' as const, stiffness: 460, damping: 30 };

function shortDirectionTitle(label: string): string {
  return label
    .replace('В сторону Учхоза · ОМК', 'На Учхоз · ОМК')
    .replace('К Вокзалу · ул. Гагарина', 'К Вокзалу · Гагарина');
}

export function StopHeroCard({
  stop,
  distanceMeters,
  isPinned,
  onTogglePin,
  onSelectDirection,
  nowDate,
  dayMode,
  routeScope,
  contextLabel,
}: StopHeroCardProps) {
  const dirGroups = getDirectionGroupsForScope(stop, routeScope);
  const useTwoCol = dirGroups.length === 2;

  return (
    <section className="ios-card" style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
          <div
            style={{
              width: 36,
              height: 36,
              borderRadius: 11,
              background: 'linear-gradient(145deg, rgba(70, 166, 255, 0.34), rgba(70, 166, 255, 0.1))',
              border: '0.5px solid rgba(70, 166, 255, 0.4)',
              boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.32)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: 'var(--ios-blue)',
              flexShrink: 0,
            }}
          >
            <Bus size={18} weight="fill" />
          </div>
          <div style={{ minWidth: 0 }}>
            <div style={{ display: 'flex', alignItems: 'baseline', gap: 6, flexWrap: 'wrap' }}>
              <h2
                style={{
                  margin: 0,
                  fontSize: 19,
                  fontWeight: 700,
                  letterSpacing: '-0.02em',
                  lineHeight: 1.15,
                  color: 'var(--text-primary)',
                }}
              >
                {stop.name}
              </h2>
              {distanceMeters !== null && (
                <span className="tabular" style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-tertiary)' }}>
                  {formatDistance(distanceMeters)}
                </span>
              )}
            </div>
            {contextLabel && (
              <div style={{ fontSize: 11.5, color: 'var(--ios-blue)', fontWeight: 600, marginTop: 1 }}>
                {contextLabel}
              </div>
            )}
          </div>
        </div>

        <motion.button
          type="button"
          whileTap={{ scale: 0.9 }}
          transition={SPRING_TAP}
          onClick={() => onTogglePin(stop.id)}
          aria-label={isPinned ? 'Убрать из закреплённых' : 'Закрепить остановку'}
          className="glass-pill"
          style={{
            borderRadius: 999,
            width: 32,
            height: 32,
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            cursor: 'pointer',
            color: isPinned ? 'var(--ios-blue)' : 'var(--text-tertiary)',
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

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: useTwoCol ? 'repeat(2, minmax(0, 1fr))' : '1fr',
          gap: 9,
        }}
      >
        {dirGroups.map((dg) => {
          const { upcoming, serviceEndedToday } = getUpcomingForDirectionGroup(dg, nowDate, dayMode, routeScope, 3);
          const first = upcoming[0];
          const nextOne = upcoming[1];
          const nextTwo = upcoming[2];

          const countdownColor =
            !first || first.isTomorrow
              ? 'var(--text-secondary)'
              : first.minutesAway <= 8
                ? 'var(--ios-green)'
                : first.minutesAway <= 18
                  ? 'var(--ios-orange)'
                  : 'var(--text-primary)';

          return (
            <motion.button
              key={dg.id}
              type="button"
              whileTap={{ scale: 0.965 }}
              transition={SPRING_TAP}
              onClick={() => onSelectDirection(stop, dg)}
              className="glass-tile"
              style={{
                textAlign: 'left',
                padding: '11px 11px 10px',
                cursor: 'pointer',
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
                gap: 10,
                minWidth: 0,
              }}
            >
              <div>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 4 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 5, minWidth: 0 }}>
                    <DirectionArrowIcon bearing={dg.bearing} size={11} color="var(--ios-blue)" />
                    <span
                      style={{
                        fontSize: useTwoCol ? 13 : 14.5,
                        fontWeight: 700,
                        color: 'var(--text-primary)',
                        lineHeight: 1.2,
                        whiteSpace: 'nowrap',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                      }}
                    >
                      {shortDirectionTitle(dg.label)}
                    </span>
                  </div>
                  <CaretRight size={13} weight="bold" style={{ color: 'var(--text-tertiary)', flexShrink: 0 }} />
                </div>

                {(first?.nextStops?.[0] || dg.nextHint) && (
                  <div
                    style={{
                      fontSize: 11.5,
                      color: 'var(--text-secondary)',
                      marginTop: 4,
                      display: 'flex',
                      alignItems: 'center',
                      minWidth: 0,
                    }}
                  >
                    <NextStopsInline
                      nextHint={dg.nextHint}
                      stops={first?.nextStops ? [first.nextStops[0]] : undefined}
                      maxStops={1}
                      showLeadArrow
                    />
                  </div>
                )}
              </div>

              {first ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
                  <div>
                    <div
                      className="tabular"
                      style={{
                        fontSize: useTwoCol ? 17 : 19,
                        fontWeight: 800,
                        color: countdownColor,
                        lineHeight: 1.1,
                        letterSpacing: '-0.02em',
                      }}
                    >
                      {first.isTomorrow
                        ? `завтра ${first.time}`
                        : first.minutesAway === 0
                          ? 'Сейчас'
                          : `${first.minutesAway} мин`}
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 5 }}>
                      <RouteBadge name={first.routeName} color={first.routeColor} size="sm" />
                      <span className="tabular" style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--text-secondary)' }}>
                        {first.isTomorrow ? (serviceEndedToday ? 'рейсы ушли' : '') : first.time}
                        {!first.isTomorrow && first.viaShort
                          ? ` · ${first.viaShort === 'через Объездную' ? 'Объездная' : first.viaShort === 'через Гагарина' ? 'Гагарина' : ''}`
                          : ''}
                      </span>
                    </div>
                  </div>

                  {(nextOne || nextTwo) && (
                    <div
                      style={{
                        borderTop: '0.5px solid var(--separator)',
                        paddingTop: 6,
                        display: 'flex',
                        alignItems: 'center',
                        gap: 8,
                        overflow: 'hidden',
                      }}
                    >
                      {[nextOne, nextTwo].filter(Boolean).map((item, idx) => (
                        <div
                          key={`${item!.routeId}-${item!.time}-${idx}`}
                          className="tabular"
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 4,
                            fontSize: 11.5,
                            color: 'var(--text-secondary)',
                            flexShrink: 0,
                          }}
                        >
                          <span style={{ fontWeight: 700, color: item!.routeColor }}>{item!.routeName}</span>
                          <span>{item!.time}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ) : (
                <div style={{ fontSize: 12, color: 'var(--text-tertiary)' }}>Нет рейсов</div>
              )}
            </motion.button>
          );
        })}
      </div>
    </section>
  );
}

export function CompactStopCard({
  stop,
  distanceMeters,
  isPinned,
  onTogglePin,
  onSelectDirection,
  nowDate,
  dayMode,
  routeScope,
}: Omit<StopHeroCardProps, 'contextLabel'>) {
  const dirGroups = getDirectionGroupsForScope(stop, routeScope);

  return (
    <section className="ios-card" style={{ padding: '11px 13px', display: 'flex', flexDirection: 'column', gap: 8 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
          <Bus size={15} weight="fill" style={{ color: 'var(--ios-blue)', flexShrink: 0 }} />
          <span style={{ fontSize: 15, fontWeight: 700, color: 'var(--text-primary)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
            {stop.name}
          </span>
          {distanceMeters !== null && (
            <span className="tabular" style={{ fontSize: 11.5, color: 'var(--text-tertiary)', flexShrink: 0 }}>
              {formatDistance(distanceMeters)}
            </span>
          )}
        </div>

        <motion.button
          type="button"
          whileTap={{ scale: 0.88 }}
          transition={SPRING_TAP}
          onClick={() => onTogglePin(stop.id)}
          aria-label={isPinned ? 'Убрать из закреплённых' : 'Закрепить'}
          style={{
            border: 'none',
            background: 'transparent',
            padding: 4,
            color: isPinned ? 'var(--ios-blue)' : 'var(--text-tertiary)',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
          }}
        >
          <PushPin
            size={13}
            weight={isPinned ? 'fill' : 'regular'}
            style={{ transform: isPinned ? 'rotate(0deg)' : 'rotate(35deg)' }}
          />
        </motion.button>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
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
                padding: '8px 10px',
                borderRadius: 13,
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
                  <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-primary)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {shortDirectionTitle(dg.label)}
                  </div>
                  {(first?.nextStops?.[0] || dg.nextHint) && (
                    <div style={{ fontSize: 11, color: 'var(--text-tertiary)', display: 'flex', alignItems: 'center', marginTop: 1 }}>
                      <NextStopsInline
                        nextHint={dg.nextHint}
                        stops={first?.nextStops ? [first.nextStops[0]] : undefined}
                        maxStops={1}
                        showLeadArrow
                      />
                    </div>
                  )}
                </div>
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
                          first.isTomorrow
                            ? 'var(--text-secondary)'
                            : first.minutesAway <= 8
                              ? 'var(--ios-green)'
                              : 'var(--text-primary)',
                      }}
                    >
                      {first.isTomorrow
                        ? `завтра ${first.time}`
                        : first.minutesAway === 0
                          ? 'Сейчас'
                          : `${first.minutesAway} мин`}
                    </span>
                  </>
                ) : (
                  <span style={{ fontSize: 11.5, color: 'var(--text-tertiary)' }}>
                    {formatCountdown(0, true)}
                  </span>
                )}
                <CaretRight size={13} weight="bold" style={{ color: 'var(--text-tertiary)' }} />
              </div>
            </motion.button>
          );
        })}
      </div>
    </section>
  );
}
