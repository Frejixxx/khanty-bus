export interface RouteStopEntry {
  seq: number;
  name: string;
  rawName: string;
  lat: number;
  lon: number;
  geoSrc: string;
  isArrivalOnly: boolean;
  weekday: string[];
  weekend: string[];
}

export interface RouteDirection {
  dirIndex: number;
  name: string;
  origin: string;
  destination: string;
  stops: RouteStopEntry[];
}

export interface TransitRoute {
  id: string;
  name: string;
  color: string;
  priority: boolean;
  notes: string[];
  directions: RouteDirection[];
}

export interface StopPlatform {
  id: string;
  lat: number;
  lon: number;
  nextHint: string;
}

export interface DirectionBranch {
  routeId: string;
  routeName: string;
  routeColor: string;
  priority: boolean;
  dirIndex: number;
  destination: string;
  viaShort: string;
  nextStops: string[];
  weekday: string[];
  weekend: string[];
}

export interface StopDirectionGroup {
  id: string;
  label: string;
  nextHint: string;
  destinations: string[];
  bearing: number;
  platformLat: number;
  platformLon: number;
  branches: DirectionBranch[];
}

export interface StopCluster {
  id: string;
  name: string;
  lat: number;
  lon: number;
  platforms: StopPlatform[];
  directionGroups: StopDirectionGroup[];
}

export interface TransitDatabase {
  city: string;
  source: string;
  generatedAt: string;
  routes: TransitRoute[];
  stops: StopCluster[];
}

export type DayMode = 'auto' | 'weekday' | 'weekend';
export type RouteScope = 'priority' | 'all';

export interface UpcomingDeparture {
  time: string;
  minutesAway: number;
  isTomorrow: boolean;
  routeId: string;
  routeName: string;
  routeColor: string;
  priority: boolean;
  destination: string;
  viaShort: string;
  nextStops: string[];
}
