package com.pocketledger.demo;

import android.content.Intent;
import android.content.pm.ShortcutInfo;
import android.content.pm.ShortcutManager;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.drawable.Icon;
import android.os.Build;
import android.util.Base64;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.util.Collections;

@CapacitorPlugin(name = "LauncherShortcut")
public class LauncherShortcutPlugin extends Plugin {
    private static final String SHORTCUT_ID = "pocket-ledger-custom";

    @PluginMethod
    public void apply(PluginCall call) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) {
            call.reject("shortcut-not-supported");
            return;
        }

        ShortcutManager manager = getContext().getSystemService(ShortcutManager.class);
        if (manager == null) {
            call.reject("shortcut-manager-unavailable");
            return;
        }

        String requestedName = call.getString("name", "小账本");
        String name = requestedName == null ? "小账本" : requestedName.trim();
        if (name.isEmpty()) name = "小账本";
        if (name.length() > 20) name = name.substring(0, 20);

        Icon icon;
        try {
            icon = shortcutIcon(call.getString("iconDataUrl"));
        } catch (IllegalArgumentException error) {
            call.reject("invalid-shortcut-icon");
            return;
        }

        Intent intent = new Intent(getContext(), MainActivity.class)
            .setAction(Intent.ACTION_VIEW)
            .addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        ShortcutInfo shortcut = new ShortcutInfo.Builder(getContext(), SHORTCUT_ID)
            .setShortLabel(name)
            .setLongLabel(name)
            .setIcon(icon)
            .setIntent(intent)
            .build();

        boolean alreadyPinned = false;
        for (ShortcutInfo item : manager.getPinnedShortcuts()) {
            if (SHORTCUT_ID.equals(item.getId())) { alreadyPinned = true; break; }
        }
        JSObject result = new JSObject();
        if (alreadyPinned) {
            if (!manager.updateShortcuts(Collections.singletonList(shortcut))) {
                call.reject("shortcut-update-failed");
                return;
            }
            result.put("state", "updated");
            call.resolve(result);
            return;
        }

        if (!manager.isRequestPinShortcutSupported() || !manager.requestPinShortcut(shortcut, null)) {
            call.reject("shortcut-pin-not-supported");
            return;
        }
        result.put("state", "requested");
        call.resolve(result);
    }

    private Icon shortcutIcon(String iconDataUrl) {
        if (iconDataUrl == null || iconDataUrl.isEmpty()) {
            return Icon.createWithResource(getContext(), R.mipmap.ic_launcher);
        }
        int separator = iconDataUrl.indexOf(',');
        String encoded = separator >= 0 ? iconDataUrl.substring(separator + 1) : iconDataUrl;
        byte[] bytes = Base64.decode(encoded, Base64.DEFAULT);
        Bitmap bitmap = BitmapFactory.decodeByteArray(bytes, 0, bytes.length);
        if (bitmap == null) throw new IllegalArgumentException("invalid bitmap");
        return Icon.createWithBitmap(bitmap);
    }
}
