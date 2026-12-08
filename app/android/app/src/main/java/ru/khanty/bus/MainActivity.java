package ru.khanty.bus;

import android.content.Intent;
import android.os.Bundle;
import androidx.activity.EdgeToEdge;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(WidgetBridgePlugin.class);
        handleWidgetIntent(getIntent(), false);
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        handleWidgetIntent(intent, true);
    }

    private void handleWidgetIntent(Intent intent, boolean deliverLive) {
        if (intent == null) return;
        String stopId = intent.getStringExtra(BusWidgetProvider.EXTRA_STOP_ID);
        String dirId = intent.getStringExtra(BusWidgetProvider.EXTRA_DIR_ID);
        if (stopId != null && !stopId.isEmpty()) {
            if (deliverLive) {
                WidgetBridgePlugin.deliverLaunchTarget(stopId, dirId);
            } else {
                WidgetBridgePlugin.setPendingLaunch(stopId, dirId);
            }
            intent.removeExtra(BusWidgetProvider.EXTRA_STOP_ID);
            intent.removeExtra(BusWidgetProvider.EXTRA_DIR_ID);
        }
    }
}
