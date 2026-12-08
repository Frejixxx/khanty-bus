package ru.khanty.bus;

import android.content.Context;
import android.content.SharedPreferences;
import android.text.TextUtils;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.lang.ref.WeakReference;
import java.util.ArrayList;
import java.util.List;

@CapacitorPlugin(name = "WidgetBridge")
public class WidgetBridgePlugin extends Plugin {

    private static String pendingStopId = null;
    private static String pendingDirId = null;
    private static WeakReference<WidgetBridgePlugin> activeInstance = new WeakReference<>(null);

    @Override
    public void load() {
        super.load();
        activeInstance = new WeakReference<>(this);
    }

    public static void setPendingLaunch(String stopId, String dirId) {
        if (stopId == null || stopId.isEmpty()) return;
        pendingStopId = stopId;
        pendingDirId = dirId;
    }

    public static void deliverLaunchTarget(String stopId, String dirId) {
        if (stopId == null || stopId.isEmpty()) return;
        WidgetBridgePlugin instance = activeInstance.get();
        if (instance != null) {
            JSObject payload = new JSObject();
            payload.put("stopId", stopId);
            if (dirId != null && !dirId.isEmpty()) {
                payload.put("dirId", dirId);
            }
            instance.notifyListeners("widgetOpen", payload, true);
        } else {
            setPendingLaunch(stopId, dirId);
        }
    }

    @PluginMethod
    public void syncConfig(PluginCall call) {
        Context ctx = getContext();
        SharedPreferences.Editor ed = ctx
                .getSharedPreferences(BusWidgetProvider.PREFS_NAME, Context.MODE_PRIVATE)
                .edit();

        JSArray pinned = call.getArray("pinnedIds");
        if (pinned != null) {
            ed.putString(BusWidgetProvider.KEY_PINNED_IDS, joinJsonArray(pinned));
        }

        JSArray myRoutes = call.getArray("myRouteIds");
        if (myRoutes != null) {
            ed.putString(BusWidgetProvider.KEY_MY_ROUTE_IDS, joinJsonArray(myRoutes));
        }

        String scope = call.getString("routeScope");
        if (scope != null) {
            ed.putString(BusWidgetProvider.KEY_ROUTE_SCOPE, scope);
        }

        String dayMode = call.getString("dayMode");
        if (dayMode != null) {
            ed.putString(BusWidgetProvider.KEY_DAY_MODE, dayMode);
        }

        String nearestStopId = call.getString("nearestStopId");
        if (nearestStopId != null && !nearestStopId.isEmpty()) {
            ed.putString(BusWidgetProvider.KEY_NEAREST_STOP_ID, nearestStopId);
        }

        ed.apply();
        BusWidgetProvider.updateAllWidgets(ctx);
        call.resolve();
    }

    @PluginMethod
    public void getLaunchTarget(PluginCall call) {
        JSObject res = new JSObject();
        if (pendingStopId != null && !pendingStopId.isEmpty()) {
            res.put("stopId", pendingStopId);
            if (pendingDirId != null && !pendingDirId.isEmpty()) {
                res.put("dirId", pendingDirId);
            }
            pendingStopId = null;
            pendingDirId = null;
        }
        call.resolve(res);
    }

    private static String joinJsonArray(JSArray arr) {
        List<String> items = new ArrayList<>();
        for (int i = 0; i < arr.length(); i++) {
            String val = arr.optString(i, "").trim();
            if (!val.isEmpty()) items.add(val);
        }
        return TextUtils.join(",", items);
    }
}
