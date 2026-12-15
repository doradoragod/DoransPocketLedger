package com.pocketledger.demo;

import android.content.Context;
import android.content.SharedPreferences;
import android.graphics.Color;
import org.json.JSONArray;
import org.json.JSONObject;
import java.util.HashSet;
import java.util.Set;

public final class QuickEntryStore {
    private static final String PREFS = "pocket_ledger_native";
    private static final String PENDING = "pending_quick_entries";

    private QuickEntryStore() {}

    private static SharedPreferences prefs(Context context) {
        return context.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    public static synchronized void enqueueRecord(Context context, JSONObject record) throws Exception {
        JSONArray pending = pendingRecords(context);
        pending.put(record);
        prefs(context).edit().putString(PENDING, pending.toString()).apply();
    }

    public static synchronized JSONArray pendingRecords(Context context) {
        try { return new JSONArray(prefs(context).getString(PENDING, "[]")); }
        catch (Exception ignored) { return new JSONArray(); }
    }

    public static synchronized void acknowledgeRecords(Context context, JSONArray ids) {
        Set<String> acknowledged = new HashSet<>();
        for (int index = 0; index < ids.length(); index++) acknowledged.add(ids.optString(index));
        JSONArray kept = new JSONArray();
        JSONArray pending = pendingRecords(context);
        for (int index = 0; index < pending.length(); index++) {
            JSONObject record = pending.optJSONObject(index);
            if (record != null && !acknowledged.contains(record.optString("id"))) kept.put(record);
        }
        prefs(context).edit().putString(PENDING, kept.toString()).apply();
    }

    public static void savePalette(Context context, JSONObject palette) {
        SharedPreferences.Editor editor = prefs(context).edit();
        for (String key : new String[] { "page", "ledger", "surface", "accent", "income", "expense" }) {
            String value = palette.optString(key, "");
            if (value.matches("#[0-9A-Fa-f]{6}")) editor.putString("palette_" + key, value);
        }
        editor.apply();
    }

    public static void saveWidgetConfig(Context context, JSONObject widget) {
        String content = widget.optString("content", "quick");
        if (!content.equals("expense") && !content.equals("income")) content = "quick";
        int fontSize = Math.max(12, Math.min(20, widget.optInt("fontSize", 16)));
        float opacity = (float) Math.max(0.4d, Math.min(1d, widget.optDouble("backgroundOpacity", 0.9d)));
        prefs(context).edit()
            .putString("widget_content", content)
            .putInt("widget_font_size", fontSize)
            .putFloat("widget_background_opacity", opacity)
            .apply();
    }

    public static String widgetContent(Context context) {
        return prefs(context).getString("widget_content", "quick");
    }

    public static int widgetFontSize(Context context) {
        return Math.max(12, Math.min(20, prefs(context).getInt("widget_font_size", 16)));
    }

    public static float widgetBackgroundOpacity(Context context) {
        return Math.max(0.4f, Math.min(1f, prefs(context).getFloat("widget_background_opacity", 0.9f)));
    }

    public static int color(Context context, String key, String fallback) {
        try { return Color.parseColor(prefs(context).getString("palette_" + key, fallback)); }
        catch (Exception ignored) { return Color.parseColor(fallback); }
    }
}
