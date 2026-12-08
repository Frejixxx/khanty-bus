import { Capacitor, registerPlugin } from '@capacitor/core';
import type { DayMode, RouteScope } from '../types/transit';

export interface WidgetLaunchTarget {
  stopId?: string;
  dirId?: string;
}

export interface WidgetConfigPayload {
  pinnedIds: string[];
  myRouteIds: string[];
  routeScope: RouteScope;
  dayMode: DayMode;
  nearestStopId: string;
}

interface WidgetBridgePlugin {
  syncConfig(payload: WidgetConfigPayload): Promise<void>;
  getLaunchTarget(): Promise<WidgetLaunchTarget>;
  addListener(
    eventName: 'widgetOpen',
    listenerFunc: (target: WidgetLaunchTarget) => void
  ): Promise<{ remove: () => Promise<void> }>;
}

const WidgetBridge = registerPlugin<WidgetBridgePlugin>('WidgetBridge');

export function syncWidgetConfig(payload: WidgetConfigPayload): void {
  if (!Capacitor.isNativePlatform()) return;
  WidgetBridge.syncConfig(payload).catch(() => {});
}

export async function consumeWidgetLaunchTarget(): Promise<WidgetLaunchTarget | null> {
  if (!Capacitor.isNativePlatform()) return null;
  try {
    const res = await WidgetBridge.getLaunchTarget();
    if (res && res.stopId) return res;
    return null;
  } catch {
    return null;
  }
}

export function listenWidgetOpen(
  handler: (target: WidgetLaunchTarget) => void
): () => void {
  if (!Capacitor.isNativePlatform()) return () => {};
  let removed = false;
  let handle: { remove: () => Promise<void> } | null = null;
  WidgetBridge.addListener('widgetOpen', handler)
    .then((h) => {
      if (removed) {
        h.remove().catch(() => {});
      } else {
        handle = h;
      }
    })
    .catch(() => {});
  return () => {
    removed = true;
    handle?.remove().catch(() => {});
  };
}
