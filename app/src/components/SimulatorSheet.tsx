import { Drawer } from 'vaul';
import { Clock, MapPin, NavigationArrow, X } from '@phosphor-icons/react';
import type { StopCluster } from '../types/transit';

export interface SimSpot {
  id: string;
  label: string;
  subtitle: string;
  lat: number;
  lon: number;
}

export const PRESET_SPOTS: SimSpot[] = [
  { id: 'dorm', label: 'Учхоз (общага)', subtitle: 'Проверка «В город / На ОМК»', lat: 61.0312, lon: 69.0389 },
  { id: 'trans', label: 'Трансагентство', subtitle: 'Проверка разделения сторон улицы', lat: 61.0041, lon: 69.0131 },
  { id: 'polyclinic', label: 'Поликлиника', subtitle: 'Узел центральных маршрутов', lat: 61.0085, lon: 69.0301 },
  { id: 'tennis', label: 'Теннисный центр', subtitle: 'Развилка 3 направлений', lat: 61.0147, lon: 69.0441 },
  { id: 'liberty', label: 'Площадь Свободы', subtitle: 'Нижний город / Речпорт', lat: 60.9695, lon: 69.0516 },
  { id: 'melior', label: 'Мелиораторов', subtitle: 'Петля 8 и выезд в центр', lat: 61.0100, lon: 69.0560 },
];

interface SimulatorSheetProps {
  gpsMode: 'real' | 'preset';
  activePresetId: string | null;
  realCoords: { lat: number; lon: number } | null;
  gpsError: string | null;
  customTime: string | null;
  stops: StopCluster[];
  onUseRealGps: () => void;
  onSelectPreset: (spot: SimSpot) => void;
  onSelectStopAsLocation: (stop: StopCluster) => void;
  onSetCustomTime: (hhmm: string | null) => void;
  onClose: () => void;
}

export function SimulatorSheet({
  gpsMode,
  activePresetId,
  realCoords,
  gpsError,
  customTime,
  onUseRealGps,
  onSelectPreset,
  onSetCustomTime,
  onClose,
}: SimulatorSheetProps) {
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
              Местоположение и время
            </Drawer.Title>
            <Drawer.Description className="sr-only">
              Выбор GPS-геолокации, тестовой точки в Ханты-Мансийске и времени расписания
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
            <div>
              <div className="ios-section-title">Геолокация телефона</div>
              <button
                type="button"
                onClick={() => {
                  onUseRealGps();
                  onClose();
                }}
                className="glass-tile"
                style={{
                  width: '100%',
                  border: gpsMode === 'real' ? '1.5px solid var(--ios-blue)' : '0.5px solid var(--glass-rim-soft)',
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
                  <NavigationArrow size={18} weight="fill" style={{ color: 'var(--ios-blue)' }} />
                  <div>
                    <div style={{ fontSize: 14.5, fontWeight: 700, color: 'var(--text-primary)' }}>
                      Определить по GPS телефона
                    </div>
                    <div style={{ fontSize: 12, color: gpsError ? 'var(--ios-orange)' : 'var(--text-secondary)' }}>
                      {gpsError
                        ? gpsError
                        : realCoords
                          ? `${realCoords.lat.toFixed(4)}, ${realCoords.lon.toFixed(4)}`
                          : 'Автопоиск ближайшей остановки'}
                    </div>
                  </div>
                </div>
                {gpsMode === 'real' && (
                  <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--ios-blue)' }}>Активно</span>
                )}
              </button>
            </div>

            <div>
              <div className="ios-section-title">Или выбрать точку вручную (для теста / плана)</div>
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
                        border: active ? '1.5px solid var(--ios-blue)' : '0.5px solid var(--glass-rim-soft)',
                        borderRadius: 15,
                        padding: 10,
                        textAlign: 'left',
                        cursor: 'pointer',
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 13.5, fontWeight: 700, color: active ? 'var(--ios-blue)' : 'var(--text-primary)' }}>
                        <MapPin size={13} weight="fill" />
                        <span>{spot.label}</span>
                      </div>
                      <div style={{ fontSize: 11, color: 'var(--text-secondary)', marginTop: 3, lineHeight: 1.25 }}>
                        {spot.subtitle}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <div className="ios-section-title">Время проверки расписания</div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 7, alignItems: 'center' }}>
                {[
                  { label: 'Реальное время', val: null },
                  { label: '06:50', val: '06:50' },
                  { label: '13:15', val: '13:15' },
                  { label: '19:35', val: '19:35' },
                  { label: '23:50', val: '23:50' },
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
          </div>
        </Drawer.Content>
      </Drawer.Portal>
    </Drawer.Root>
  );
}
