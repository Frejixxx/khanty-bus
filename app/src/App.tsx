import { useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { Capacitor } from '@capacitor/core';
import { Geolocation } from '@capacitor/geolocation';
import { StatusBar, Style } from '@capacitor/status-bar';
import { Bus, Compass, MapPin, Moon, NavigationArrow, Path, Sun } from '@phosphor-icons/react';
import rawDb from './data/khanty_transit.json';
import type {
  DayMode,
  RouteScope,
  StopCluster,
  StopDirectionGroup,
  TransitDatabase,
} from './types/transit';
import { haversineMeters, resolveDayType } from './utils/scheduleEngine';
import { CompactStopCard, StopHeroCard } from './components/StopHeroCard';
import { DirectionSheet } from './components/DirectionSheet';
import { StopsTab } from './components/StopsTab';
import { RoutesTab } from './components/RoutesTab';
import { PRESET_SPOTS, SimulatorSheet, type SimSpot } from './components/SimulatorSheet';
import { AmbientBackdrop, LiquidGlassDefs } from './components/LiquidGlass';

const DB = rawDb as TransitDatabase;
const HM_CENTER = { lat: 61.0032, lon: 69.0189 };
const SPRING_PILL = { type: 'spring' as const, stiffness: 420, damping: 32 };

function loadStorage<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

export function App() {
  const [activeTab, setActiveTab] = useState<'nearby' | 'stops' | 'routes'>('nearby');
  const [theme, setTheme] = useState<'dark' | 'light'>(() => loadStorage('hm_theme_v2', 'dark'));
  const [dayMode, setDayMode] = useState<DayMode>(() => loadStorage('hm_day_mode', 'auto'));
  const [routeScope, setRouteScope] = useState<RouteScope>(() => loadStorage('hm_route_scope', 'priority'));

  const [pinnedIds, setPinnedIds] = useState<string[]>(() => {
    const saved = loadStorage<string[] | null>('hm_pinned_ids', null);
    if (saved) return saved;
    return ['Учхоз', 'Трансагентство']
      .map((name) => DB.stops.find((s) => s.name === name)?.id)
      .filter((id): id is string => Boolean(id));
  });

  const [gpsMode, setGpsMode] = useState<'real' | 'preset'>('preset');
  const [activePreset, setActivePreset] = useState<SimSpot>(PRESET_SPOTS[0]);
  const [realCoords, setRealCoords] = useState<{ lat: number; lon: number } | null>(null);
  const [gpsError, setGpsError] = useState<string | null>(null);

  const [nowTick, setNowTick] = useState<Date>(() => new Date());
  const [customTime, setCustomTime] = useState<string | null>(null);

  const [sheetSelection, setSheetSelection] = useState<{
    stop: StopCluster;
    dg: StopDirectionGroup;
  } | null>(null);
  const [simOpen, setSimOpen] = useState(false);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', theme === 'dark' ? '#050811' : '#e7eef9');
    localStorage.setItem('hm_theme_v2', JSON.stringify(theme));

    if (Capacitor.isNativePlatform()) {
      StatusBar.setStyle({ style: theme === 'dark' ? Style.Dark : Style.Light }).catch(() => {});
      StatusBar.setBackgroundColor({
        color: theme === 'dark' ? '#050811' : '#e7eef9',
      }).catch(() => {});
    }
  }, [theme]);

  useEffect(() => {
    localStorage.setItem('hm_day_mode', JSON.stringify(dayMode));
  }, [dayMode]);

  useEffect(() => {
    localStorage.setItem('hm_route_scope', JSON.stringify(routeScope));
  }, [routeScope]);

  useEffect(() => {
    localStorage.setItem('hm_pinned_ids', JSON.stringify(pinnedIds));
  }, [pinnedIds]);

  useEffect(() => {
    const id = setInterval(() => setNowTick(new Date()), 20000);
    return () => clearInterval(id);
  }, []);

  const applyGpsCoords = (lat: number, lon: number, switchIfInside: boolean) => {
    const coords = { lat, lon };
    setRealCoords(coords);
    const distToCity = haversineMeters(coords.lat, coords.lon, HM_CENTER.lat, HM_CENTER.lon);
    if (distToCity > 35000) {
      setGpsError('Вы не в Ханты-Мансийске — выберите район вручную');
      if (switchIfInside) setGpsMode('preset');
    } else {
      setGpsError(null);
      setGpsMode('real');
    }
  };

  const requestRealGps = async (switchIfInside = false) => {
    if (Capacitor.isNativePlatform()) {
      try {
        let perms = await Geolocation.checkPermissions();
        if (perms.location !== 'granted' && perms.coarseLocation !== 'granted') {
          perms = await Geolocation.requestPermissions({
            permissions: ['location', 'coarseLocation'],
          });
        }
        if (perms.location !== 'granted' && perms.coarseLocation !== 'granted') {
          setGpsError('Нет доступа к GPS — выберите район вручную');
          return;
        }
        const pos = await Geolocation.getCurrentPosition({
          enableHighAccuracy: true,
          timeout: 8000,
          maximumAge: 30000,
        });
        applyGpsCoords(pos.coords.latitude, pos.coords.longitude, switchIfInside);
      } catch {
        setGpsError('Не удалось определить GPS — выберите район вручную');
      }
      return;
    }

    if (!('geolocation' in navigator)) {
      setGpsError('Геолокация недоступна в браузере');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => applyGpsCoords(pos.coords.latitude, pos.coords.longitude, switchIfInside),
      (err) => {
        setGpsError(
          err.code === 1
            ? 'Нет доступа к GPS — выберите район вручную'
            : 'Не удалось определить GPS — выберите район вручную'
        );
      },
      { enableHighAccuracy: true, timeout: 7000, maximumAge: 30000 }
    );
  };

  useEffect(() => {
    void requestRealGps(true);
  }, []);

  const effectiveNow = useMemo(() => {
    if (!customTime) return nowTick;
    const [hh, mm] = customTime.split(':').map(Number);
    const d = new Date(nowTick);
    d.setHours(hh, mm, 0, 0);
    return d;
  }, [nowTick, customTime]);

  const activeCoords = useMemo(() => {
    if (gpsMode === 'real' && realCoords) return realCoords;
    return { lat: activePreset.lat, lon: activePreset.lon };
  }, [gpsMode, realCoords, activePreset]);

  const stopsByDistance = useMemo(() => {
    return DB.stops
      .map((stop) => ({
        stop,
        dist: haversineMeters(activeCoords.lat, activeCoords.lon, stop.lat, stop.lon),
      }))
      .sort((a, b) => a.dist - b.dist);
  }, [activeCoords]);

  const nearestItem = stopsByDistance[0];

  const pinnedStops = useMemo(() => {
    return pinnedIds
      .map((id) => stopsByDistance.find((item) => item.stop.id === id))
      .filter((item): item is { stop: StopCluster; dist: number } => Boolean(item))
      .filter((item) => item.stop.id !== nearestItem?.stop.id);
  }, [pinnedIds, stopsByDistance, nearestItem]);

  const nearbySecondary = useMemo(() => {
    const exclude = new Set([nearestItem?.stop.id, ...pinnedIds]);
    return stopsByDistance.filter((item) => !exclude.has(item.stop.id)).slice(0, 3);
  }, [stopsByDistance, nearestItem, pinnedIds]);

  const togglePin = (stopId: string) => {
    setPinnedIds((prev) =>
      prev.includes(stopId) ? prev.filter((id) => id !== stopId) : [...prev, stopId]
    );
  };

  const activeDayType = resolveDayType(effectiveNow, dayMode);
  const formattedClock = `${String(effectiveNow.getHours()).padStart(2, '0')}:${String(
    effectiveNow.getMinutes()
  ).padStart(2, '0')}`;

  return (
    <div className="app-shell">
      <LiquidGlassDefs />
      <AmbientBackdrop />

      {/* Frosted Liquid Glass Header */}
      <header className="ios-header">
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 9, minWidth: 0, flex: 1 }}>
            <div
              style={{
                width: 34,
                height: 34,
                borderRadius: 11,
                background: 'var(--pill-bg)',
                border: '0.5px solid var(--glass-rim)',
                boxShadow: 'var(--glass-tile-specular)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: 'var(--text-primary)',
                flexShrink: 0,
              }}
            >
              <Bus size={18} weight="fill" />
            </div>
            <div style={{ minWidth: 0 }}>
              <h1 style={{ margin: 0, fontSize: 19, fontWeight: 800, letterSpacing: '-0.025em', lineHeight: 1.15, whiteSpace: 'nowrap' }}>
                {activeTab === 'nearby' ? 'Автобусы ХМ' : activeTab === 'stops' ? 'Остановки' : 'Маршруты'}
              </h1>
              <div
                style={{
                  fontSize: 11.5,
                  fontWeight: 600,
                  color: 'var(--text-secondary)',
                  marginTop: 1,
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                }}
              >
                {activeDayType === 'weekday' ? 'Будни' : 'Выходные'}
                {dayMode !== 'auto' ? ' (вручную)' : ' · офлайн'}
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
            <motion.button
              type="button"
              whileTap={{ scale: 0.94 }}
              onClick={() => setSimOpen(true)}
              className="glass-pill"
              style={{
                borderRadius: 999,
                padding: '6px 10px',
                color: 'var(--text-primary)',
                display: 'inline-flex',
                alignItems: 'center',
                gap: 5,
                fontSize: 12,
                fontWeight: 600,
                cursor: 'pointer',
                maxWidth: 168,
              }}
            >
              {gpsMode === 'real' ? (
                <NavigationArrow size={12} weight="fill" style={{ color: 'var(--ios-green)', flexShrink: 0 }} />
              ) : (
                <MapPin size={12} weight="fill" style={{ color: 'var(--ios-blue)', flexShrink: 0 }} />
              )}
              <span style={{ maxWidth: 92, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {gpsMode === 'real' ? 'GPS' : activePreset.label}
              </span>
              <span className="tabular" style={{ color: customTime ? 'var(--ios-orange)' : 'var(--text-secondary)', flexShrink: 0 }}>
                {formattedClock}
              </span>
            </motion.button>

            <motion.button
              type="button"
              whileTap={{ scale: 0.9 }}
              onClick={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
              aria-label="Переключить тему"
              className="glass-pill"
              style={{
                width: 32,
                height: 32,
                borderRadius: 999,
                color: 'var(--text-primary)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
                flexShrink: 0,
              }}
            >
              {theme === 'dark' ? <Sun size={15} weight="fill" /> : <Moon size={15} weight="fill" />}
            </motion.button>
          </div>
        </div>

        {/* Single Clean Route Filter Control (Nearby & Stops tabs) */}
        {activeTab !== 'routes' && (
          <div style={{ marginTop: 9 }}>
            <div
              className="ios-segmented"
              style={{ width: '100%', display: 'grid', gridTemplateColumns: '1fr 1fr' }}
            >
              {(
                [
                  ['priority', '1 · 1А · 4 · 8'],
                  ['all', 'Все маршруты'],
                ] as [RouteScope, string][]
              ).map(([val, label]) => {
                const active = routeScope === val;
                return (
                  <button
                    key={val}
                    type="button"
                    className={active ? 'active' : ''}
                    onClick={() => setRouteScope(val)}
                  >
                    {active && (
                      <motion.span layoutId="scope-seg" className="ios-seg-thumb" transition={SPRING_PILL} />
                    )}
                    {label}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </header>

      {/* Main Content */}
      <main className="ios-main">
        {activeTab === 'nearby' && (
          <>
            {nearestItem && (
              <StopHeroCard
                stop={nearestItem.stop}
                distanceMeters={nearestItem.dist}
                isPinned={pinnedIds.includes(nearestItem.stop.id)}
                onTogglePin={togglePin}
                onSelectDirection={(stop, dg) => setSheetSelection({ stop, dg })}
                nowDate={effectiveNow}
                dayMode={dayMode}
                routeScope={routeScope}
                contextLabel={gpsMode === 'real' ? 'Ближайшая по GPS' : `Рядом · ${activePreset.label}`}
              />
            )}

            {pinnedStops.length > 0 && (
              <div>
                <div className="ios-section-title">Закреплённые</div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  {pinnedStops.map(({ stop, dist }) => (
                    <CompactStopCard
                      key={stop.id}
                      stop={stop}
                      distanceMeters={dist}
                      isPinned={true}
                      onTogglePin={togglePin}
                      onSelectDirection={(s, dg) => setSheetSelection({ stop: s, dg })}
                      nowDate={effectiveNow}
                      dayMode={dayMode}
                      routeScope={routeScope}
                    />
                  ))}
                </div>
              </div>
            )}

            {nearbySecondary.length > 0 && (
              <div>
                <div className="ios-section-title">Рядом</div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  {nearbySecondary.map(({ stop, dist }) => (
                    <CompactStopCard
                      key={stop.id}
                      stop={stop}
                      distanceMeters={dist}
                      isPinned={pinnedIds.includes(stop.id)}
                      onTogglePin={togglePin}
                      onSelectDirection={(s, dg) => setSheetSelection({ stop: s, dg })}
                      nowDate={effectiveNow}
                      dayMode={dayMode}
                      routeScope={routeScope}
                    />
                  ))}
                </div>
              </div>
            )}
          </>
        )}

        {activeTab === 'stops' && (
          <StopsTab
            stops={DB.stops}
            pinnedIds={pinnedIds}
            coords={activeCoords}
            nowDate={effectiveNow}
            dayMode={dayMode}
            routeScope={routeScope}
            onTogglePin={togglePin}
            onSelectDirection={(stop, dg) => setSheetSelection({ stop, dg })}
          />
        )}

        {activeTab === 'routes' && (
          <RoutesTab routes={DB.routes} nowDate={effectiveNow} dayMode={dayMode} />
        )}
      </main>

      {/* iOS 26 Floating Liquid Glass Capsule Tab Bar */}
      <div className="ios-tabbar-wrap">
        <nav className="ios-tabbar" aria-label="Навигация">
          {(
            [
              ['nearby', 'Рядом', Compass],
              ['stops', 'Остановки', Bus],
              ['routes', 'Маршруты', Path],
            ] as const
          ).map(([id, label, Icon]) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                className={`ios-tab-btn ${active ? 'active' : ''}`}
                onClick={() => setActiveTab(id)}
              >
                {active && (
                  <motion.span
                    layoutId="tab-pill"
                    className="ios-tab-pill-bg"
                    transition={SPRING_PILL}
                  />
                )}
                <Icon size={20} weight={active ? 'fill' : 'regular'} />
                <span>{label}</span>
              </button>
            );
          })}
        </nav>
      </div>

      {/* Direction Detail Drawer */}
      {sheetSelection && (
        <DirectionSheet
          stop={sheetSelection.stop}
          directionGroup={sheetSelection.dg}
          routes={DB.routes}
          nowDate={effectiveNow}
          dayMode={dayMode}
          routeScope={routeScope}
          onClose={() => setSheetSelection(null)}
        />
      )}

      {/* Location & Time Drawer */}
      {simOpen && (
        <SimulatorSheet
          gpsMode={gpsMode}
          activePresetId={activePreset.id}
          gpsError={gpsError}
          customTime={customTime}
          dayMode={dayMode}
          nowDate={effectiveNow}
          onUseRealGps={() => requestRealGps(false)}
          onSelectPreset={(spot) => {
            setActivePreset(spot);
            setGpsMode('preset');
          }}
          onChangeDayMode={setDayMode}
          onSetCustomTime={setCustomTime}
          onClose={() => setSimOpen(false)}
        />
      )}
    </div>
  );
}

export default App;
