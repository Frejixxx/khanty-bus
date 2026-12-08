import { Drawer } from 'vaul';
import { motion } from 'framer-motion';
import { Clock, MapPin, NavigationArrow, X } from '@phosphor-icons/react';
import type { DayMode, TransitRoute } from '../types/transit';
import { resolveDayType } from '../utils/scheduleEngine';

export interface SimSpot {
  id: string;
  label: string;
  subtitle: string;
  lat: number;
  lon: number;
}

export const PRESET_SPOTS: SimSpot[] = [
  { id: 'dorm', label: 'Учхоз', subtitle: 'Северный район', lat: 61.0312, lon: 69.0389 },
  { id: 'trans', label: 'Трансагентство', subtitle: 'Ул. Энгельса · центр', lat: 61.0041, lon: 69.0131 },
  { id: 'polyclinic', label: 'Поликлиника', subtitle: 'Ул. Калинина', lat: 61.0085, lon: 69.0301 },
  { id: 'tennis', label: 'Теннисный центр', subtitle: 'Ул. Студенческая', lat: 61.0147, lon: 69.0441 },
  { id: 'liberty', label: 'Площадь Свободы', subtitle: 'Речпорт · нижний город', lat: 60.9695, lon: 69.0516 },
  { id: 'melior', label: 'Мелиораторов', subtitle: 'Восточный район', lat: 61.0100, lon: 69.0560 },
];

const SPRING_PILL = { type: 'spring' as const, stiffness: 420, damping: 32 };
const DEFAULT_MY_ROUTES = ['1', '1a', '4', '8'];

function formatRuDate(isoDate: string): string {
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  return `${parts[2]}.${parts[1]}.${parts[0]}`;
}

interface SimulatorSheetProps {
  gpsMode: 'real' | 'preset';
  activePresetId: string | null;
  gpsError: string | null;
  customTime: string | null;
  dayMode: DayMode;
  nowDate: Date;
  routes: TransitRoute[];
  myRouteIds: string[];
  generatedAt: string;
  onUseRealGps: () => void;
  onSelectPreset: (spot: SimSpot) => void;
  onChangeDayMode: (mode: DayMode) => void;
  onSetCustomTime: (hhmm: string | null) => void;
  onToggleMyRoute: (routeId: string) => void;
  onResetMyRoutes: () => void;
  onClose: () => void;
}

export function SimulatorSheet({
  gpsMode,
  activePresetId,
  gpsError,
  customTime,
  dayMode,
  nowDate,
  routes,
  myRouteIds,
  generatedAt,
  onUseRealGps,
  onSelectPreset,
  onChangeDayMode,
  onSetCustomTime,
  onToggleMyRoute,
  onResetMyRoutes,
  onClose,
}: SimulatorSheetProps) {
  const autoDayLabel = resolveDayType(nowDate, 'auto') === 'weekday' ? 'будни' : 'вых.';
  const isDefaultMyRoutes =
    myRouteIds.length === DEFAULT_MY_ROUTES.length &&
    DEFAULT_MY_ROUTES.every((id) => myRouteIds.includes(id));

  return (
    <Drawer.Root open={true} onOpenChange={(open) => { if (!open) onClose(); }}>
      <Drawer.Portal>
        <Drawer.Overlay className="vaul-overlay" />
        <Drawer.Content className="vaul-content">
          <div style={{ display: 'flex', justifyContent: 'center', padding: '10px 0 4px', flexShrink: 0 }}>
            <div style={{ width: 38, height: 4.5, borderRadius: 999, background: 'var(--text-tertiary)', opacity: 0.6 }} />
          </div>

          <div
            style={{
              padding: '4px 16px 12px',
              borderBottom: '0.5px solid var(--separator)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexShrink: 0,
            }}
          >
            <Drawer.Title style={{ margin: 0, fontSize: 18, fontWeight: 700, color: 'var(--text-primary)' }}>
              Место и время
            </Drawer.Title>
            <Drawer.Description className="sr-only">
              Выбор местоположения, расписания дня, времени отправления и избранных маршрутов
            </Drawer.Description>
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
              }}
            >
              <X size={15} weight="bold" />
            </button>
          </div>

          <div style={{ padding: '14px 16px calc(24px + env(safe-area-inset-bottom))', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div style={{ flexShrink: 0 }}>
              <div className="ios-section-title">Геолокация</div>
              <button
                type="button"
                onClick={() => {
                  onUseRealGps();
                  onClose();
                }}
                className="glass-tile"
                style={{
                  width: '100%',
                  background: gpsMode === 'real' ? 'rgba(77, 166, 255, 0.14)' : 'var(--glass-bg-tile)',
                  border: gpsMode === 'real' ? '1px solid var(--ios-blue)' : '0.5px solid var(--glass-rim-soft)',
                  borderRadius: 16,
                  padding: 12,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  cursor: 'pointer',
                  textAlign: 'left',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <NavigationArrow size={17} weight="fill" style={{ color: 'var(--ios-blue)', flexShrink: 0 }} />
                  <div>
                    <div style={{ fontSize: 14.5, fontWeight: 700, color: 'var(--text-primary)' }}>
                      Определять по GPS
                    </div>
                    <div style={{ fontSize: 12, color: gpsError ? 'var(--ios-orange)' : 'var(--text-secondary)' }}>
                      {gpsError
                        ? gpsError
                        : gpsMode === 'real'
                          ? 'Геолокация активна'
                          : 'Ближайшая остановка автоматически'}
                    </div>
                  </div>
                </div>
                {gpsMode === 'real' && (
                  <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--ios-blue)', flexShrink: 0 }}>
                    Активно
                  </span>
                )}
              </button>
            </div>

            <div style={{ flexShrink: 0 }}>
              <div className="ios-section-title">Выбрать район вручную</div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                {PRESET_SPOTS.map((spot) => {
                  const active = gpsMode === 'preset' && activePresetId === spot.id;
                  return (
                    <button
                      key={spot.id}
                      type="button"
                      onClick={() => {
                        onSelectPreset(spot);
                        onClose();
                      }}
                      className="glass-tile"
                      style={{
                        background: active ? 'rgba(77, 166, 255, 0.14)' : 'var(--glass-bg-tile)',
                        border: active ? '1px solid var(--ios-blue)' : '0.5px solid var(--glass-rim-soft)',
                        borderRadius: 15,
                        padding: 10,
                        textAlign: 'left',
                        cursor: 'pointer',
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 13.5, fontWeight: 700, color: active ? 'var(--ios-blue)' : 'var(--text-primary)' }}>
                        <MapPin size={13} weight="fill" style={{ flexShrink: 0 }} />
                        <span>{spot.label}</span>
                      </div>
                      <div style={{ fontSize: 11.5, color: 'var(--text-secondary)', marginTop: 3, lineHeight: 1.25 }}>
                        {spot.subtitle}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div style={{ flexShrink: 0 }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
                <div className="ios-section-title" style={{ margin: '0 8px' }}>Мои маршруты</div>
                {!isDefaultMyRoutes && (
                  <button
                    type="button"
                    onClick={onResetMyRoutes}
                    style={{
                      border: 'none',
                      background: 'transparent',
                      color: 'var(--ios-blue)',
                      fontSize: 12,
                      fontWeight: 600,
                      cursor: 'pointer',
                      padding: '0 6px',
                    }}
                  >
                    По умолчанию
                  </button>
                )}
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 7 }}>
                {routes.map((r) => {
                  const selected = myRouteIds.includes(r.id);
                  return (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() => onToggleMyRoute(r.id)}
                      className="tabular"
                      style={{
                        border: selected ? `1px solid ${r.color}` : '0.5px solid var(--glass-rim-soft)',
                        borderRadius: 999,
                        padding: '6px 11px',
                        fontSize: 13,
                        fontWeight: 700,
                        cursor: 'pointer',
                        background: selected ? 'rgba(255, 255, 255, 0.12)' : 'var(--pill-bg)',
                        color: selected ? 'var(--text-primary)' : 'var(--text-secondary)',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 6,
                        opacity: selected ? 1 : 0.72,
                      }}
                    >
                      <span
                        style={{
                          width: 7,
                          height: 7,
                          borderRadius: 999,
                          background: r.color,
                        }}
                      />
                      <span>№{r.name}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div style={{ flexShrink: 0 }}>
              <div className="ios-section-title">Расписание дня</div>
              <div
                className="ios-segmented"
                style={{ width: '100%', display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)' }}
              >
                {(
                  [
                    ['auto', `Авто (${autoDayLabel})`],
                    ['weekday', 'Будни'],
                    ['weekend', 'Выходные'],
                  ] as [DayMode, string][]
                ).map(([val, label]) => {
                  const active = dayMode === val;
                  return (
                    <button
                      key={val}
                      type="button"
                      className={active ? 'active' : ''}
                      onClick={() => onChangeDayMode(val)}
                    >
                      {active && (
                        <motion.span layoutId="sim-day-seg" className="ios-seg-thumb" transition={SPRING_PILL} />
                      )}
                      {label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div style={{ flexShrink: 0 }}>
              <div className="ios-section-title">Посмотреть на другое время</div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 7, alignItems: 'center' }}>
                {[
                  { label: 'Сейчас', val: null },
                  { label: '07:00', val: '07:00' },
                  { label: '13:00', val: '13:00' },
                  { label: '19:00', val: '19:00' },
                  { label: '22:30', val: '22:30' },
                ].map((t) => {
                  const active = customTime === t.val;
                  return (
                    <button
                      key={t.label}
                      type="button"
                      onClick={() => onSetCustomTime(t.val)}
                      style={{
                        border: '0.5px solid var(--glass-rim-soft)',
                        borderRadius: 999,
                        padding: '7px 12px',
                        fontSize: 12.5,
                        fontWeight: 600,
                        cursor: 'pointer',
                        background: active ? 'var(--ios-blue)' : 'var(--pill-bg)',
                        color: active ? '#fff' : 'var(--text-primary)',
                      }}
                    >
                      {t.label}
                    </button>
                  );
                })}

                <label
                  className="glass-tile"
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 6,
                    padding: '5px 10px',
                    borderRadius: 999,
                    fontSize: 12.5,
                  }}
                >
                  <Clock size={14} weight="fill" style={{ color: 'var(--text-secondary)' }} />
                  <input
                    type="time"
                    value={customTime ?? ''}
                    onChange={(e) => onSetCustomTime(e.target.value || null)}
                    style={{
                      border: 'none',
                      background: 'transparent',
                      color: 'var(--text-primary)',
                      fontSize: 13,
                      fontWeight: 600,
                      outline: 'none',
                    }}
                  />
                </label>
              </div>
            </div>

            <div style={{ fontSize: 11.5, color: 'var(--text-tertiary)', textAlign: 'center', paddingTop: 2, flexShrink: 0 }}>
              Офлайн-база от {formatRuDate(generatedAt)} · Ханты-Мансийск
            </div>
          </div>
        </Drawer.Content>
      </Drawer.Portal>
    </Drawer.Root>
  );
}
