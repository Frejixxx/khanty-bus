package ru.khanty.bus;

import android.Manifest;
import android.app.AlarmManager;
import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.location.Location;
import android.location.LocationManager;
import android.os.SystemClock;
import android.view.View;
import android.widget.RemoteViews;

import androidx.core.content.ContextCompat;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Calendar;
import java.util.Collections;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;

public class BusWidgetProvider extends AppWidgetProvider {

    public static final String PREFS_NAME = "khanty_bus_widget";
    public static final String KEY_PINNED_IDS = "pinned_ids";
    public static final String KEY_MY_ROUTE_IDS = "my_route_ids";
    public static final String KEY_ROUTE_SCOPE = "route_scope";
    public static final String KEY_DAY_MODE = "day_mode";
    public static final String KEY_NEAREST_STOP_ID = "nearest_stop_id";
    private static final String KEY_STOP_IDX_PREFIX = "widget_stop_idx_";

    public static final String ACTION_PREV = "ru.khanty.bus.WIDGET_PREV";
    public static final String ACTION_NEXT = "ru.khanty.bus.WIDGET_NEXT";
    public static final String ACTION_REFRESH = "ru.khanty.bus.WIDGET_REFRESH";
    public static final String ACTION_ALARM = "ru.khanty.bus.WIDGET_ALARM";

    public static final String EXTRA_WIDGET_ID = "extra_widget_id";
    public static final String EXTRA_STOP_ID = "extra_widget_stop_id";
    public static final String EXTRA_DIR_ID = "extra_widget_dir_id";

    private static final double HM_LAT = 61.0032;
    private static final double HM_LON = 69.0189;

    private static final Set<String> RU_FIXED_HOLIDAYS = new HashSet<>(Arrays.asList(
            "1-1", "1-2", "1-3", "1-4", "1-5", "1-6", "1-7", "1-8",
            "2-23", "3-8", "5-1", "5-9", "6-12", "11-4"
    ));

    private static volatile List<StopItem> cachedStops;
    private static volatile Map<String, StopItem> cachedStopsById;

    static class BranchItem {
        String routeId;
        String routeName;
        int routeColor;
        boolean priority;
        List<String> nextStops;
        List<String> weekday;
        List<String> weekend;
    }

    static class DirGroupItem {
        String id;
        String label;
        String nextHint;
        List<BranchItem> branches;
    }

    static class StopItem {
        String id;
        String name;
        double lat;
        double lon;
        List<DirGroupItem> directionGroups;
    }

    static class UpcomingItem {
        String time;
        int minutesAway;
        long depEpochMs;
        boolean isTomorrow;
        String routeName;
        int routeColor;
        List<String> nextStops;
    }

    @Override
    public void onUpdate(Context context, AppWidgetManager appWidgetManager, int[] appWidgetIds) {
        long earliestWakeupMs = Long.MAX_VALUE;
        for (int widgetId : appWidgetIds) {
            long wake = renderWidget(context, appWidgetManager, widgetId);
            if (wake > 0 && wake < earliestWakeupMs) {
                earliestWakeupMs = wake;
            }
        }
        if (earliestWakeupMs < Long.MAX_VALUE) {
            scheduleNextAlarm(context, earliestWakeupMs);
        }
    }

    @Override
    public void onReceive(Context context, Intent intent) {
        super.onReceive(context, intent);
        if (intent == null || intent.getAction() == null) return;

        String action = intent.getAction();
        AppWidgetManager mgr = AppWidgetManager.getInstance(context);
        int widgetId = intent.getIntExtra(EXTRA_WIDGET_ID, AppWidgetManager.INVALID_APPWIDGET_ID);

        if (ACTION_PREV.equals(action) || ACTION_NEXT.equals(action)) {
            if (widgetId != AppWidgetManager.INVALID_APPWIDGET_ID) {
                List<StopItem> cycle = getStopCycle(context);
                if (!cycle.isEmpty()) {
                    SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
                    int cur = prefs.getInt(KEY_STOP_IDX_PREFIX + widgetId, 0);
                    int delta = ACTION_NEXT.equals(action) ? 1 : -1;
                    int next = ((cur + delta) % cycle.size() + cycle.size()) % cycle.size();
                    prefs.edit().putInt(KEY_STOP_IDX_PREFIX + widgetId, next).apply();
                }
                long wake = renderWidget(context, mgr, widgetId);
                if (wake > 0) scheduleNextAlarm(context, wake);
            }
        } else if (ACTION_REFRESH.equals(action)) {
            tryUpdateNearestFromLastKnownLocation(context);
            updateAllWidgets(context);
        } else if (ACTION_ALARM.equals(action)) {
            updateAllWidgets(context);
        }
    }

    @Override
    public void onDeleted(Context context, int[] appWidgetIds) {
        SharedPreferences.Editor ed = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE).edit();
        for (int id : appWidgetIds) {
            ed.remove(KEY_STOP_IDX_PREFIX + id);
        }
        ed.apply();
    }

    @Override
    public void onDisabled(Context context) {
        cancelAlarm(context);
    }

    public static void updateAllWidgets(Context context) {
        AppWidgetManager mgr = AppWidgetManager.getInstance(context);
        ComponentName cn = new ComponentName(context, BusWidgetProvider.class);
        int[] ids = mgr.getAppWidgetIds(cn);
        if (ids == null || ids.length == 0) return;

        long earliestWakeupMs = Long.MAX_VALUE;
        for (int widgetId : ids) {
            long wake = renderWidget(context, mgr, widgetId);
            if (wake > 0 && wake < earliestWakeupMs) {
                earliestWakeupMs = wake;
            }
        }
        if (earliestWakeupMs < Long.MAX_VALUE) {
            scheduleNextAlarm(context, earliestWakeupMs);
        }
    }

    private static long renderWidget(Context context, AppWidgetManager mgr, int appWidgetId) {
        RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.widget_bus);
        List<StopItem> stops = ensureStopsLoaded(context);
        if (stops.isEmpty()) {
            views.setTextViewText(R.id.widget_stop_name, "Автобусы ХМ");
            views.setTextViewText(R.id.widget_subtitle, "Откройте приложение");
            mgr.updateAppWidget(appWidgetId, views);
            return -1;
        }

        SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        String routeScope = prefs.getString(KEY_ROUTE_SCOPE, "priority");
        String dayMode = prefs.getString(KEY_DAY_MODE, "auto");
        Set<String> myRouteIds = parseCsvSet(prefs.getString(KEY_MY_ROUTE_IDS, "1,1a,4,8"));
        if (myRouteIds.isEmpty()) {
            myRouteIds.addAll(Arrays.asList("1", "1a", "4", "8"));
        }

        List<StopItem> cycle = getStopCycle(context);
        if (cycle.isEmpty()) {
            cycle.add(stops.get(0));
        }

        int idx = prefs.getInt(KEY_STOP_IDX_PREFIX + appWidgetId, 0);
        if (idx < 0 || idx >= cycle.size()) idx = 0;
        StopItem stop = cycle.get(idx);

        Calendar now = Calendar.getInstance();
        long nowMs = now.getTimeInMillis();
        Calendar serviceCal = (Calendar) now.clone();
        if (now.get(Calendar.HOUR_OF_DAY) < 4) {
            serviceCal.add(Calendar.DAY_OF_YEAR, -1);
        }
        boolean isWeekday = resolveIsWeekday(serviceCal, dayMode);
        String dayLabel = isWeekday ? "Будни" : "Выходные";
        String clockNow = String.format(
                Locale.US,
                "%02d:%02d",
                now.get(Calendar.HOUR_OF_DAY),
                now.get(Calendar.MINUTE)
        );
        String posLabel = cycle.size() > 1 ? " · " + (idx + 1) + "/" + cycle.size() : "";

        views.setTextViewText(R.id.widget_stop_name, stop.name);
        views.setTextViewText(R.id.widget_subtitle, dayLabel + posLabel + " · " + clockNow);

        boolean showCycleBtns = cycle.size() > 1;
        views.setViewVisibility(R.id.widget_btn_prev, showCycleBtns ? View.VISIBLE : View.GONE);
        views.setViewVisibility(R.id.widget_btn_next, showCycleBtns ? View.VISIBLE : View.GONE);

        // Button actions
        views.setOnClickPendingIntent(
                R.id.widget_btn_prev,
                buildActionIntent(context, ACTION_PREV, appWidgetId, appWidgetId * 10 + 1)
        );
        views.setOnClickPendingIntent(
                R.id.widget_btn_next,
                buildActionIntent(context, ACTION_NEXT, appWidgetId, appWidgetId * 10 + 2)
        );
        views.setOnClickPendingIntent(
                R.id.widget_btn_refresh,
                buildActionIntent(context, ACTION_REFRESH, appWidgetId, appWidgetId * 10 + 3)
        );
        views.setOnClickPendingIntent(
                R.id.widget_title_wrap,
                buildLaunchIntent(context, stop.id, null, appWidgetId * 10 + 4)
        );

        List<DirGroupItem> dirGroups = filterDirGroupsForScope(stop, routeScope, myRouteIds);
        long earliestWakeupMs = Long.MAX_VALUE;

        if (!dirGroups.isEmpty()) {
            views.setViewVisibility(R.id.widget_dir_0, View.VISIBLE);
            long w0 = bindDirectionTile(
                    context,
                    views,
                    stop,
                    dirGroups.get(0),
                    now,
                    nowMs,
                    dayMode,
                    routeScope,
                    myRouteIds,
                    R.id.widget_dir_0,
                    R.id.widget_dir_0_title,
                    R.id.widget_dir_0_hint,
                    R.id.widget_dir_0_badge,
                    R.id.widget_dir_0_badge_bg,
                    R.id.widget_dir_0_badge_text,
                    R.id.widget_dir_0_chrono,
                    R.id.widget_dir_0_countdown,
                    R.id.widget_dir_0_times,
                    appWidgetId * 10 + 5
            );
            if (w0 > 0 && w0 < earliestWakeupMs) earliestWakeupMs = w0;
        } else {
            views.setViewVisibility(R.id.widget_dir_0, View.GONE);
        }

        if (dirGroups.size() >= 2) {
            views.setViewVisibility(R.id.widget_dir_spacer, View.VISIBLE);
            views.setViewVisibility(R.id.widget_dir_1, View.VISIBLE);
            long w1 = bindDirectionTile(
                    context,
                    views,
                    stop,
                    dirGroups.get(1),
                    now,
                    nowMs,
                    dayMode,
                    routeScope,
                    myRouteIds,
                    R.id.widget_dir_1,
                    R.id.widget_dir_1_title,
                    R.id.widget_dir_1_hint,
                    R.id.widget_dir_1_badge,
                    R.id.widget_dir_1_badge_bg,
                    R.id.widget_dir_1_badge_text,
                    R.id.widget_dir_1_chrono,
                    R.id.widget_dir_1_countdown,
                    R.id.widget_dir_1_times,
                    appWidgetId * 10 + 6
            );
            if (w1 > 0 && w1 < earliestWakeupMs) earliestWakeupMs = w1;
        } else {
            views.setViewVisibility(R.id.widget_dir_spacer, View.GONE);
            views.setViewVisibility(R.id.widget_dir_1, View.GONE);
        }

        mgr.updateAppWidget(appWidgetId, views);

        if (earliestWakeupMs == Long.MAX_VALUE) {
            return nowMs + 15 * 60_000L;
        }
        return Math.max(nowMs + 25_000L, earliestWakeupMs + 25_000L);
    }

    private static long bindDirectionTile(
            Context context,
            RemoteViews views,
            StopItem stop,
            DirGroupItem dg,
            Calendar now,
            long nowMs,
            String dayMode,
            String routeScope,
            Set<String> myRouteIds,
            int containerId,
            int titleId,
            int hintId,
            int badgeWrapId,
            int badgeBgId,
            int badgeTextId,
            int chronoId,
            int countdownId,
            int timesId,
            int reqCode
    ) {
        views.setTextViewText(titleId, shortDirectionTitle(dg.label));
        views.setOnClickPendingIntent(containerId, buildLaunchIntent(context, stop.id, dg.id, reqCode));

        List<UpcomingItem> upcoming = getUpcoming(dg, now, dayMode, routeScope, myRouteIds, 2);
        UpcomingItem first = upcoming.isEmpty() ? null : upcoming.get(0);
        UpcomingItem second = upcoming.size() > 1 ? upcoming.get(1) : null;

        String distinct = getDistinctNextStop(stop, dg, first != null ? first.nextStops : null);
        if (distinct != null && !distinct.isEmpty()) {
            views.setViewVisibility(hintId, View.VISIBLE);
            views.setTextViewText(hintId, distinct);
        } else {
            views.setViewVisibility(hintId, View.GONE);
        }

        if (first == null) {
            views.setViewVisibility(badgeWrapId, View.GONE);
            views.setViewVisibility(chronoId, View.GONE);
            views.setViewVisibility(countdownId, View.VISIBLE);
            views.setTextColor(countdownId, Color.parseColor("#8D9EBC"));
            views.setTextViewText(countdownId, "Нет рейсов");
            views.setTextViewText(timesId, "");
            return -1;
        }

        views.setViewVisibility(badgeWrapId, View.VISIBLE);
        views.setInt(badgeBgId, "setColorFilter", first.routeColor);
        views.setTextViewText(badgeTextId, first.routeName);

        int green = Color.parseColor("#34D374");
        int white = Color.parseColor("#F6F9FF");
        int muted = Color.parseColor("#9EB0CE");

        long diffMs = first.depEpochMs - nowMs;
        if (!first.isTomorrow && diffMs > 10_000L && first.minutesAway <= 59) {
            long baseElapsed = SystemClock.elapsedRealtime() + diffMs;
            views.setViewVisibility(countdownId, View.GONE);
            views.setViewVisibility(chronoId, View.VISIBLE);
            views.setChronometerCountDown(chronoId, true);
            views.setChronometer(chronoId, baseElapsed, null, true);
            views.setTextColor(chronoId, first.minutesAway <= 10 ? green : white);
        } else {
            views.setViewVisibility(chronoId, View.GONE);
            views.setViewVisibility(countdownId, View.VISIBLE);
            if (first.isTomorrow) {
                views.setTextColor(countdownId, muted);
                views.setTextViewText(countdownId, "завтра " + first.time);
            } else if (diffMs <= 60_000L) {
                views.setTextColor(countdownId, green);
                views.setTextViewText(countdownId, "Сейчас");
            } else {
                views.setTextColor(countdownId, white);
                views.setTextViewText(countdownId, first.time);
            }
        }

        StringBuilder sub = new StringBuilder();
        if (!first.isTomorrow) {
            sub.append(first.time);
            if (second != null && !second.isTomorrow) {
                sub.append(" · ").append(second.routeName).append(" ").append(second.time);
            }
        } else {
            sub.append("рейсы на сегодня ушли");
        }
        views.setTextViewText(timesId, sub.toString());

        return first.depEpochMs;
    }

    private static PendingIntent buildActionIntent(Context context, String action, int widgetId, int reqCode) {
        Intent intent = new Intent(context, BusWidgetProvider.class);
        intent.setAction(action);
        intent.putExtra(EXTRA_WIDGET_ID, widgetId);
        return PendingIntent.getBroadcast(
                context,
                reqCode,
                intent,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );
    }

    private static PendingIntent buildLaunchIntent(Context context, String stopId, String dirId, int reqCode) {
        Intent intent = new Intent(context, MainActivity.class);
        intent.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        if (stopId != null) intent.putExtra(EXTRA_STOP_ID, stopId);
        if (dirId != null) intent.putExtra(EXTRA_DIR_ID, dirId);
        return PendingIntent.getActivity(
                context,
                reqCode,
                intent,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );
    }

    private static void scheduleNextAlarm(Context context, long triggerAtMs) {
        try {
            AlarmManager am = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
            if (am == null) return;
            Intent intent = new Intent(context, BusWidgetProvider.class);
            intent.setAction(ACTION_ALARM);
            PendingIntent pi = PendingIntent.getBroadcast(
                    context,
                    7771,
                    intent,
                    PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
            );
            am.setAndAllowWhileIdle(AlarmManager.RTC, triggerAtMs, pi);
        } catch (Exception ignored) {
        }
    }

    private static void cancelAlarm(Context context) {
        try {
            AlarmManager am = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
            if (am == null) return;
            Intent intent = new Intent(context, BusWidgetProvider.class);
            intent.setAction(ACTION_ALARM);
            PendingIntent pi = PendingIntent.getBroadcast(
                    context,
                    7771,
                    intent,
                    PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
            );
            am.cancel(pi);
        } catch (Exception ignored) {
        }
    }

    private static void tryUpdateNearestFromLastKnownLocation(Context context) {
        boolean hasFine = ContextCompat.checkSelfPermission(context, Manifest.permission.ACCESS_FINE_LOCATION)
                == PackageManager.PERMISSION_GRANTED;
        boolean hasCoarse = ContextCompat.checkSelfPermission(context, Manifest.permission.ACCESS_COARSE_LOCATION)
                == PackageManager.PERMISSION_GRANTED;
        if (!hasFine && !hasCoarse) return;

        try {
            LocationManager lm = (LocationManager) context.getSystemService(Context.LOCATION_SERVICE);
            if (lm == null) return;
            Location best = null;
            for (String provider : lm.getProviders(true)) {
                Location loc = lm.getLastKnownLocation(provider);
                if (loc != null && (best == null || loc.getTime() > best.getTime())) {
                    best = loc;
                }
            }
            if (best == null) return;
            double distToCity = haversineMeters(best.getLatitude(), best.getLongitude(), HM_LAT, HM_LON);
            if (distToCity > 35000.0) return;

            List<StopItem> stops = ensureStopsLoaded(context);
            StopItem nearest = null;
            double minD = Double.MAX_VALUE;
            for (StopItem s : stops) {
                double d = haversineMeters(best.getLatitude(), best.getLongitude(), s.lat, s.lon);
                if (d < minD) {
                    minD = d;
                    nearest = s;
                }
            }
            if (nearest != null) {
                context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
                        .edit()
                        .putString(KEY_NEAREST_STOP_ID, nearest.id)
                        .apply();
            }
        } catch (RuntimeException ignored) {
        }
    }

    private static List<StopItem> getStopCycle(Context context) {
        List<StopItem> all = ensureStopsLoaded(context);
        Map<String, StopItem> byId = cachedStopsById;
        if (all.isEmpty() || byId == null) return Collections.emptyList();

        SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        LinkedHashSet<String> ids = new LinkedHashSet<>();

        String nearestId = prefs.getString(KEY_NEAREST_STOP_ID, "");
        if (nearestId != null && !nearestId.isEmpty() && byId.containsKey(nearestId)) {
            ids.add(nearestId);
        }

        String pinnedCsv = prefs.getString(KEY_PINNED_IDS, null);
        if (pinnedCsv != null && !pinnedCsv.isEmpty()) {
            for (String p : pinnedCsv.split(",")) {
                String trimmed = p.trim();
                if (!trimmed.isEmpty() && byId.containsKey(trimmed)) {
                    ids.add(trimmed);
                }
            }
        } else {
            // Sensible defaults before app has ever synced
            for (String defaultName : Arrays.asList("Учхоз", "Трансагентство")) {
                for (StopItem s : all) {
                    if (defaultName.equals(s.name)) {
                        ids.add(s.id);
                        break;
                    }
                }
            }
        }

        List<StopItem> result = new ArrayList<>();
        for (String id : ids) {
            StopItem s = byId.get(id);
            if (s != null) result.add(s);
        }
        return result;
    }

    private static List<StopItem> ensureStopsLoaded(Context context) {
        if (cachedStops != null) return cachedStops;
        synchronized (BusWidgetProvider.class) {
            if (cachedStops != null) return cachedStops;
            List<StopItem> list = new ArrayList<>();
            Map<String, StopItem> byId = new HashMap<>();
            try (InputStream is = context.getAssets().open("widget_stops.json")) {
                ByteArrayOutputStream baos = new ByteArrayOutputStream();
                byte[] buf = new byte[8192];
                int n;
                while ((n = is.read(buf)) != -1) {
                    baos.write(buf, 0, n);
                }
                JSONObject root = new JSONObject(baos.toString(StandardCharsets.UTF_8.name()));
                JSONArray stopsArr = root.getJSONArray("stops");
                for (int i = 0; i < stopsArr.length(); i++) {
                    JSONObject sj = stopsArr.getJSONObject(i);
                    StopItem st = new StopItem();
                    st.id = sj.getString("id");
                    st.name = sj.getString("name");
                    st.lat = sj.optDouble("lat", HM_LAT);
                    st.lon = sj.optDouble("lon", HM_LON);
                    st.directionGroups = new ArrayList<>();

                    JSONArray dgs = sj.getJSONArray("directionGroups");
                    for (int j = 0; j < dgs.length(); j++) {
                        JSONObject dgj = dgs.getJSONObject(j);
                        DirGroupItem dg = new DirGroupItem();
                        dg.id = dgj.getString("id");
                        dg.label = dgj.getString("label");
                        dg.nextHint = dgj.optString("nextHint", "");
                        dg.branches = new ArrayList<>();

                        JSONArray brs = dgj.getJSONArray("branches");
                        for (int k = 0; k < brs.length(); k++) {
                            JSONObject bj = brs.getJSONObject(k);
                            BranchItem br = new BranchItem();
                            br.routeId = bj.getString("routeId");
                            br.routeName = bj.getString("routeName");
                            br.routeColor = parseColorSafe(bj.optString("routeColor", "#4DA6FF"));
                            br.priority = bj.optBoolean("priority", false);
                            br.nextStops = jsonStringList(bj.optJSONArray("nextStops"));
                            br.weekday = jsonStringList(bj.optJSONArray("weekday"));
                            br.weekend = jsonStringList(bj.optJSONArray("weekend"));
                            dg.branches.add(br);
                        }
                        st.directionGroups.add(dg);
                    }
                    list.add(st);
                    byId.put(st.id, st);
                }
            } catch (Exception ignored) {
            }
            cachedStopsById = byId;
            cachedStops = list;
            return list;
        }
    }

    private static List<String> jsonStringList(JSONArray arr) {
        if (arr == null) return Collections.emptyList();
        List<String> out = new ArrayList<>(arr.length());
        for (int i = 0; i < arr.length(); i++) {
            out.add(arr.optString(i, ""));
        }
        return out;
    }

    private static int parseColorSafe(String hex) {
        try {
            return Color.parseColor(hex);
        } catch (Exception e) {
            return Color.parseColor("#4DA6FF");
        }
    }

    private static Set<String> parseCsvSet(String csv) {
        Set<String> set = new HashSet<>();
        if (csv == null || csv.isEmpty()) return set;
        for (String s : csv.split(",")) {
            String t = s.trim();
            if (!t.isEmpty()) set.add(t);
        }
        return set;
    }

    private static boolean resolveIsWeekday(Calendar cal, String dayMode) {
        if ("weekday".equals(dayMode)) return true;
        if ("weekend".equals(dayMode)) return false;
        int dow = cal.get(Calendar.DAY_OF_WEEK);
        if (dow == Calendar.SATURDAY || dow == Calendar.SUNDAY) return false;
        String key = (cal.get(Calendar.MONTH) + 1) + "-" + cal.get(Calendar.DAY_OF_MONTH);
        return !RU_FIXED_HOLIDAYS.contains(key);
    }

    private static int toServiceMinutes(String hhmm) {
        int colon = hhmm.indexOf(':');
        if (colon <= 0) return 0;
        int h = Integer.parseInt(hhmm.substring(0, colon));
        int m = Integer.parseInt(hhmm.substring(colon + 1));
        if (h < 4) h += 24;
        return h * 60 + m;
    }

    private static List<BranchItem> filterBranches(List<BranchItem> branches, String scope, Set<String> myRouteIds) {
        if ("all".equals(scope)) return branches;
        List<BranchItem> fav = new ArrayList<>();
        for (BranchItem b : branches) {
            if (myRouteIds.contains(b.routeId)) fav.add(b);
        }
        return fav.isEmpty() ? branches : fav;
    }

    private static List<DirGroupItem> filterDirGroupsForScope(StopItem stop, String scope, Set<String> myRouteIds) {
        if ("all".equals(scope)) return stop.directionGroups;
        List<DirGroupItem> matched = new ArrayList<>();
        for (DirGroupItem dg : stop.directionGroups) {
            for (BranchItem b : dg.branches) {
                if (myRouteIds.contains(b.routeId)) {
                    matched.add(dg);
                    break;
                }
            }
        }
        return matched.isEmpty() ? stop.directionGroups : matched;
    }

    private static List<UpcomingItem> getUpcoming(
            DirGroupItem dg,
            Calendar now,
            String dayMode,
            String scope,
            Set<String> myRouteIds,
            int limit
    ) {
        List<BranchItem> branches = filterBranches(dg.branches, scope, myRouteIds);
        int nowH = now.get(Calendar.HOUR_OF_DAY);
        int nowM = now.get(Calendar.MINUTE);
        int nowSvc = (nowH < 4 ? nowH + 24 : nowH) * 60 + nowM;

        Calendar serviceDay = (Calendar) now.clone();
        if (nowH < 4) serviceDay.add(Calendar.DAY_OF_YEAR, -1);
        serviceDay.set(Calendar.HOUR_OF_DAY, 0);
        serviceDay.set(Calendar.MINUTE, 0);
        serviceDay.set(Calendar.SECOND, 0);
        serviceDay.set(Calendar.MILLISECOND, 0);
        long serviceDayStartMs = serviceDay.getTimeInMillis();

        long nowMs = now.getTimeInMillis();
        boolean isWeekday = resolveIsWeekday(serviceDay, dayMode);
        List<UpcomingItem> today = new ArrayList<>();

        for (BranchItem br : branches) {
            List<String> times = isWeekday ? br.weekday : br.weekend;
            for (String t : times) {
                int svcM = toServiceMinutes(t);
                long depMs = serviceDayStartMs + svcM * 60_000L;
                if (depMs >= nowMs - 20_000L) {
                    UpcomingItem u = new UpcomingItem();
                    u.time = t;
                    u.minutesAway = Math.max(0, svcM - nowSvc);
                    u.depEpochMs = depMs;
                    u.isTomorrow = false;
                    u.routeName = br.routeName;
                    u.routeColor = br.routeColor;
                    u.nextStops = br.nextStops;
                    today.add(u);
                }
            }
        }

        if (nowH < 4) {
            Calendar morningDay = (Calendar) now.clone();
            morningDay.set(Calendar.HOUR_OF_DAY, 0);
            morningDay.set(Calendar.MINUTE, 0);
            morningDay.set(Calendar.SECOND, 0);
            morningDay.set(Calendar.MILLISECOND, 0);
            long morningStartMs = morningDay.getTimeInMillis();
            boolean morningWeekday = resolveIsWeekday(morningDay, dayMode);
            int nowMinsToday = nowH * 60 + nowM;

            for (BranchItem br : branches) {
                List<String> times = morningWeekday ? br.weekday : br.weekend;
                for (String t : times) {
                    int colon = t.indexOf(':');
                    if (colon <= 0) continue;
                    int h = Integer.parseInt(t.substring(0, colon));
                    int m = Integer.parseInt(t.substring(colon + 1));
                    if (h >= 4) {
                        int minsAway = h * 60 + m - nowMinsToday;
                        if (minsAway >= 0) {
                            UpcomingItem u = new UpcomingItem();
                            u.time = t;
                            u.minutesAway = minsAway;
                            u.depEpochMs = morningStartMs + (h * 60L + m) * 60_000L;
                            u.isTomorrow = false;
                            u.routeName = br.routeName;
                            u.routeColor = br.routeColor;
                            u.nextStops = br.nextStops;
                            today.add(u);
                        }
                    }
                }
            }
        }

        Comparator<UpcomingItem> cmp = (a, b) -> {
            int c = Integer.compare(a.minutesAway, b.minutesAway);
            return c != 0 ? c : a.routeName.compareTo(b.routeName);
        };
        Collections.sort(today, cmp);
        if (!today.isEmpty()) {
            return today.subList(0, Math.min(limit, today.size()));
        }

        Calendar tomorrow = (Calendar) serviceDay.clone();
        tomorrow.add(Calendar.DAY_OF_YEAR, 1);
        long tomorrowStartMs = tomorrow.getTimeInMillis();
        boolean tomorrowWeekday = resolveIsWeekday(tomorrow, dayMode);

        List<UpcomingItem> tomorrowList = new ArrayList<>();
        for (BranchItem br : branches) {
            List<String> times = tomorrowWeekday ? br.weekday : br.weekend;
            for (String t : times) {
                int svcM = toServiceMinutes(t);
                UpcomingItem u = new UpcomingItem();
                u.time = t;
                u.minutesAway = (svcM + 24 * 60) - nowSvc;
                u.depEpochMs = tomorrowStartMs + svcM * 60_000L;
                u.isTomorrow = true;
                u.routeName = br.routeName;
                u.routeColor = br.routeColor;
                u.nextStops = br.nextStops;
                tomorrowList.add(u);
            }
        }
        Collections.sort(tomorrowList, cmp);
        return tomorrowList.subList(0, Math.min(limit, tomorrowList.size()));
    }

    private static String shortDirectionTitle(String label) {
        if (label == null) return "";
        return label
                .replace("В сторону Учхоза · ОМК", "На Учхоз · ОМК")
                .replace("К Вокзалу · ул. Гагарина", "К Вокзалу · Гагарина")
                .replace("К Авторечвокзалу / Бер. зоне", "К Вокзалу · Бер. зона")
                .replace("Авторечвокзал / Мелиораторов", "Вокзал · Мелиораторов");
    }

    private static List<String> getCandidateNextStops(DirGroupItem dg, List<String> preferred) {
        if (preferred != null && !preferred.isEmpty()) return preferred;
        if (!dg.branches.isEmpty() && !dg.branches.get(0).nextStops.isEmpty()) {
            return dg.branches.get(0).nextStops;
        }
        if (dg.nextHint == null || dg.nextHint.isEmpty()) return Collections.emptyList();
        String clean = dg.nextHint.replaceFirst("(?i)^далее:\\s*", "").trim();
        if (clean.isEmpty()) return Collections.emptyList();
        String[] parts = clean.split("\\s*(?:\u2192|\u2190|\u2194|или)\\s*");
        List<String> out = new ArrayList<>();
        for (String p : parts) {
            String t = p.trim();
            if (!t.isEmpty()) out.add(t);
        }
        return out;
    }

    private static String getDistinctNextStop(StopItem stop, DirGroupItem dg, List<String> preferred) {
        List<String> cands = getCandidateNextStops(dg, preferred);
        if (cands.isEmpty()) return null;
        String first = cands.get(0);
        for (DirGroupItem other : stop.directionGroups) {
            if (other.id.equals(dg.id)) continue;
            List<String> oc = getCandidateNextStops(other, null);
            if (!oc.isEmpty() && first.equals(oc.get(0)) && cands.size() > 1) {
                return cands.get(1);
            }
        }
        return first;
    }

    private static double haversineMeters(double lat1, double lon1, double lat2, double lon2) {
        double r = 6371000.0;
        double p1 = Math.toRadians(lat1);
        double p2 = Math.toRadians(lat2);
        double dp = Math.toRadians(lat2 - lat1);
        double dl = Math.toRadians(lon2 - lon1);
        double a = Math.sin(dp / 2) * Math.sin(dp / 2)
                + Math.cos(p1) * Math.cos(p2) * Math.sin(dl / 2) * Math.sin(dl / 2);
        return 2 * r * Math.asin(Math.sqrt(a));
    }
}
