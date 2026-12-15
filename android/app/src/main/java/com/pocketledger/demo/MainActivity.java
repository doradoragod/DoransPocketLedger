package com.pocketledger.demo;

import android.content.Intent;
import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    private static final int WEB_ASSET_REVISION = 99;
    private static final String WEB_ASSET_PREFS = "pocket_ledger_web_assets";

    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(SoundEffectsPlugin.class);
        registerPlugin(LauncherShortcutPlugin.class);
        registerPlugin(QuickEntryPlugin.class);
        registerPlugin(BackupExportPlugin.class);
        registerPlugin(DesktopPetPlugin.class);
        registerPlugin(ExternalLinkPlugin.class);
        super.onCreate(savedInstanceState);
        refreshWebAssetsAfterUpdate();
    }

    private void refreshWebAssetsAfterUpdate() {
        android.content.SharedPreferences preferences = getSharedPreferences(WEB_ASSET_PREFS, MODE_PRIVATE);
        if (preferences.getInt("revision", 0) >= WEB_ASSET_REVISION) return;
        getBridge().getWebView().postDelayed(() -> {
            String script = "(async()=>{try{const registrations=await navigator.serviceWorker.getRegistrations();await Promise.all(registrations.map(item=>item.unregister()));}catch(error){}location.replace('/?nativeRevision=" + WEB_ASSET_REVISION + "');})()";
            getBridge().getWebView().evaluateJavascript(script, ignored ->
                preferences.edit().putInt("revision", WEB_ASSET_REVISION).apply()
            );
        }, 450);
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
    }
}
