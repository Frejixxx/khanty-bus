import type { StopCluster, StopDirectionGroup, TransitRoute } from '../types/transit';
import { parseNextStops } from '../components/NextStopsHint';

export function shortDirectionTitle(label: string): string {
  return label
    .replace('В сторону Учхоза · ОМК', 'На Учхоз · ОМК')
    .replace('К Вокзалу · ул. Гагарина', 'К Вокзалу · Гагарина')
    .replace('К Авторечвокзалу / Бер. зоне', 'К Вокзалу · Бер. зона')
    .replace('Авторечвокзал / Мелиораторов', 'Вокзал · Мелиораторов');
}

function getCandidateNextStops(dg: StopDirectionGroup, preferredStops?: string[]): string[] {
  if (preferredStops && preferredStops.length > 0) return preferredStops;
  if (dg.branches[0]?.nextStops?.length) return dg.branches[0].nextStops;
  return parseNextStops(dg.nextHint);
}

/**
 * Picks the clearest next-stop hint for a direction group.
 * If opposite directions at the same stop pass the same immediate next stop first
 * (e.g. Учхоз -> Уральская in both ways), skips to the 2nd distinguishing stop.
 */
export function getDistinctNextStop(
  stop: StopCluster,
  dg: StopDirectionGroup,
  preferredStops?: string[]
): string | null {
  const candidates = getCandidateNextStops(dg, preferredStops);
  if (candidates.length === 0) return null;

  const first = candidates[0];
  const otherFirstStops = stop.directionGroups
    .filter((other) => other.id !== dg.id)
    .map((other) => getCandidateNextStops(other)[0])
    .filter((name): name is string => Boolean(name));

  if (otherFirstStops.includes(first) && candidates[1]) {
    return candidates[1];
  }
  return first;
}

export function pluralizeStops(count: number): string {
  const mod100 = count % 100;
  const mod10 = count % 10;
  if (mod100 >= 11 && mod100 <= 14) return `${count} остановок`;
  if (mod10 === 1) return `${count} остановка`;
  if (mod10 >= 2 && mod10 <= 4) return `${count} остановки`;
  return `${count} остановок`;
}

export function formatRouteSubtitle(route: TransitRoute): string {
  const stopText = pluralizeStops(route.directions[0]?.stops.length ?? 0);
  if (route.id === '1') return `через ул. Гагарина · ${stopText}`;
  if (route.id === '1a') return `через Объездную · ${stopText}`;
  if (route.id === '4') return `через Бер. зону · ${stopText}`;
  if (route.id === '9') return `п. Рыбников · ${stopText}`;
  return `${stopText}${route.directions.length > 1 ? ' · туда и обратно' : ''}`;
}

export function formatShortCountdown(
  minutesAway: number,
  time: string,
  isTomorrow: boolean
): string {
  if (isTomorrow) return `завтра ${time}`;
  if (minutesAway <= 0) return 'Сейчас';
  if (minutesAway <= 45) return `${minutesAway} мин`;
  return time;
}
