import type {
  DayMode,
  DirectionBranch,
  RouteScope,
  StopCluster,
  StopDirectionGroup,
  UpcomingDeparture,
} from '../types/transit';

// Fixed Russian public holidays (month 1-12, day 1-31) + typical New Year holidays
const RU_FIXED_HOLIDAYS = new Set([
  '1-1', '1-2', '1-3', '1-4', '1-5', '1-6', '1-7', '1-8',
  '2-23',
  '3-8',
  '5-1', '5-9',
  '6-12',
  '11-4',
]);

export function isWeekendOrHoliday(date: Date): boolean {
  const day = date.getDay(); // 0 = Sun, 6 = Sat
  if (day === 0 || day === 6) return true;
  const key = `${date.getMonth() + 1}-${date.getDate()}`;
  return RU_FIXED_HOLIDAYS.has(key);
}

export function resolveDayType(date: Date, mode: DayMode): 'weekday' | 'weekend' {
  if (mode === 'weekday') return 'weekday';
  if (mode === 'weekend') return 'weekend';
  return isWeekendOrHoliday(date) ? 'weekend' : 'weekday';
}

const svcMinutesCache = new Map<string, number>();

/**
 * Convert "HH:MM" into service-day minutes (00:00..03:59 belong to end of service day: 24:00..27:59).
 */
export function toServiceMinutes(hhmm: string): number {
  const cached = svcMinutesCache.get(hhmm);
  if (cached !== undefined) return cached;
  const colon = hhmm.indexOf(':');
  let h = Number(hhmm.slice(0, colon));
  const m = Number(hhmm.slice(colon + 1));
  if (h < 4) h += 24;
  const res = h * 60 + m;
  svcMinutesCache.set(hhmm, res);
  return res;
}

export function getNowServiceMinutes(date: Date): number {
  let h = date.getHours();
  const m = date.getMinutes();
  if (h < 4) h += 24;
  return h * 60 + m;
}

export function formatCountdown(minutesAway: number, isTomorrow = false): string {
  if (isTomorrow) {
    if (minutesAway <= 60) return `завтра · ${minutesAway} мин`;
    return 'завтра';
  }
  if (minutesAway <= 0) return 'Сейчас';
  if (minutesAway < 60) return `через ${minutesAway} мин`;
  const h = Math.floor(minutesAway / 60);
  const m = minutesAway % 60;
  return m === 0 ? `через ${h} ч` : `через ${h} ч ${m} мин`;
}

function matchesFavorite(branch: DirectionBranch, myRouteIds?: string[]): boolean {
  if (myRouteIds && myRouteIds.length > 0) {
    return myRouteIds.includes(branch.routeId);
  }
  return branch.priority;
}

export function filterBranches(
  branches: DirectionBranch[],
  scope: RouteScope,
  myRouteIds?: string[]
): DirectionBranch[] {
  if (scope === 'all') return branches;
  const prio = branches.filter((b) => matchesFavorite(b, myRouteIds));
  return prio.length > 0 ? prio : branches;
}

export function hasPriorityBranches(dg: StopDirectionGroup, myRouteIds?: string[]): boolean {
  return dg.branches.some((b) => matchesFavorite(b, myRouteIds));
}

export function getDirectionGroupsForScope(
  stop: StopCluster,
  scope: RouteScope,
  myRouteIds?: string[]
): StopDirectionGroup[] {
  if (scope === 'all') return stop.directionGroups;
  const withPrio = stop.directionGroups.filter((dg) => hasPriorityBranches(dg, myRouteIds));
  return withPrio.length > 0 ? withPrio : stop.directionGroups;
}

/**
 * Compute sorted upcoming departures for a direction group, handling:
 * - Current service day remaining trips (including post-midnight 00:05..03:59)
 * - Fallback to tomorrow's first departures when service for today has ended
 */
export function getUpcomingForDirectionGroup(
  dg: StopDirectionGroup,
  nowDate: Date,
  dayMode: DayMode,
  scope: RouteScope,
  limit = 6,
  myRouteIds?: string[]
): { upcoming: UpcomingDeparture[]; serviceEndedToday: boolean; activeDayType: 'weekday' | 'weekend' } {
  const branches = filterBranches(dg.branches, scope, myRouteIds);
  const nowHours = nowDate.getHours();
  const nowMinsToday = nowDate.getHours() * 60 + nowDate.getMinutes();

  // If 00:00..03:59, "service day" started yesterday
  const serviceDate = new Date(nowDate);
  if (nowHours < 4) {
    serviceDate.setDate(serviceDate.getDate() - 1);
  }
  const activeDayType = resolveDayType(serviceDate, dayMode);
  const nowSvcMins = getNowServiceMinutes(nowDate);

  const todayUpcoming: UpcomingDeparture[] = [];

  for (const br of branches) {
    const times = activeDayType === 'weekday' ? br.weekday : br.weekend;
    for (const t of times) {
      const svcM = toServiceMinutes(t);
      if (svcM >= nowSvcMins) {
        todayUpcoming.push({
          time: t,
          minutesAway: svcM - nowSvcMins,
          isTomorrow: false,
          routeId: br.routeId,
          routeName: br.routeName,
          routeColor: br.routeColor,
          priority: br.priority,
          destination: br.destination,
          viaShort: br.viaShort,
          nextStops: br.nextStops,
        });
      }
    }
  }

  // If currently 00:00..03:59, also look ahead into today's morning schedule (05:00+)
  if (nowHours < 4) {
    const morningDayType = resolveDayType(nowDate, dayMode);
    for (const br of branches) {
      const times = morningDayType === 'weekday' ? br.weekday : br.weekend;
      for (const t of times) {
        const [hh, mm] = t.split(':').map(Number);
        if (hh >= 4) {
          const minsAway = hh * 60 + mm - nowMinsToday;
          if (minsAway >= 0) {
            todayUpcoming.push({
              time: t,
              minutesAway: minsAway,
              isTomorrow: false,
              routeId: br.routeId,
              routeName: br.routeName,
              routeColor: br.routeColor,
              priority: br.priority,
              destination: br.destination,
              viaShort: br.viaShort,
              nextStops: br.nextStops,
            });
          }
        }
      }
    }
  }

  todayUpcoming.sort((a, b) => a.minutesAway - b.minutesAway || a.routeName.localeCompare(b.routeName, 'ru'));

  if (todayUpcoming.length > 0) {
    return {
      upcoming: todayUpcoming.slice(0, limit),
      serviceEndedToday: false,
      activeDayType,
    };
  }

  // Today's service ended -> compute tomorrow's first departures
  const tomorrowDate = new Date(serviceDate);
  tomorrowDate.setDate(tomorrowDate.getDate() + 1);
  const tomorrowDayType = resolveDayType(tomorrowDate, dayMode);

  const tomorrowList: UpcomingDeparture[] = [];
  for (const br of branches) {
    const times = tomorrowDayType === 'weekday' ? br.weekday : br.weekend;
    for (const t of times) {
      const svcM = toServiceMinutes(t) + 24 * 60;
      const minsAway = svcM - nowSvcMins;
      tomorrowList.push({
        time: t,
        minutesAway: minsAway,
        isTomorrow: true,
        routeId: br.routeId,
        routeName: br.routeName,
        routeColor: br.routeColor,
        priority: br.priority,
        destination: br.destination,
        viaShort: br.viaShort,
        nextStops: br.nextStops,
      });
    }
  }

  tomorrowList.sort((a, b) => a.minutesAway - b.minutesAway);

  return {
    upcoming: tomorrowList.slice(0, limit),
    serviceEndedToday: true,
    activeDayType,
  };
}

export interface FullDayEntry {
  time: string;
  svcMinutes: number;
  passed: boolean;
  isNext: boolean;
  routeId: string;
  routeName: string;
  routeColor: string;
  viaShort: string;
  destination: string;
}

export function getFullDaySchedule(
  dg: StopDirectionGroup,
  nowDate: Date,
  dayMode: DayMode,
  scope: RouteScope,
  selectedRouteId: string | 'all' = 'all',
  myRouteIds?: string[]
): { entries: FullDayEntry[]; dayType: 'weekday' | 'weekend' } {
  const serviceDate = new Date(nowDate);
  if (nowDate.getHours() < 4) serviceDate.setDate(serviceDate.getDate() - 1);
  const dayType = resolveDayType(serviceDate, dayMode);
  const nowSvc = getNowServiceMinutes(nowDate);

  let branches = filterBranches(dg.branches, scope, myRouteIds);
  if (selectedRouteId !== 'all') {
    branches = branches.filter((b) => b.routeId === selectedRouteId);
  }

  const list: FullDayEntry[] = [];
  for (const br of branches) {
    const times = dayType === 'weekday' ? br.weekday : br.weekend;
    for (const t of times) {
      const svcMinutes = toServiceMinutes(t);
      list.push({
        time: t,
        svcMinutes,
        passed: svcMinutes < nowSvc,
        isNext: false,
        routeId: br.routeId,
        routeName: br.routeName,
        routeColor: br.routeColor,
        viaShort: br.viaShort,
        destination: br.destination,
      });
    }
  }

  list.sort((a, b) => a.svcMinutes - b.svcMinutes || a.routeName.localeCompare(b.routeName, 'ru'));
  const firstFuture = list.find((e) => !e.passed);
  if (firstFuture) firstFuture.isNext = true;

  return { entries: list, dayType };
}

export function haversineMeters(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371000;
  const p1 = (lat1 * Math.PI) / 180;
  const p2 = (lat2 * Math.PI) / 180;
  const dp = ((lat2 - lat1) * Math.PI) / 180;
  const dl = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dp / 2) * Math.sin(dp / 2) +
    Math.cos(p1) * Math.cos(p2) * Math.sin(dl / 2) * Math.sin(dl / 2);
  return 2 * R * Math.asin(Math.sqrt(a));
}

export function formatDistance(meters: number): string {
  if (meters < 1000) {
    const rounded = Math.max(10, Math.round(meters / 10) * 10);
    return `${rounded} м`;
  }
  return `${(meters / 1000).toFixed(1).replace('.', ',')} км`;
}
