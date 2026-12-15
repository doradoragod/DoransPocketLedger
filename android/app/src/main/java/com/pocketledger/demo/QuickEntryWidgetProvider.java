package com.pocketledger.demo;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.content.Intent;
import android.content.res.ColorStateList;
import android.graphics.Color;
import android.os.Build;
import android.util.TypedValue;
import android.widget.RemoteViews;

public class QuickEntryWidgetProvider extends AppWidgetProvider {
    @Override
    public void onUpdate(Context context, AppWidgetManager manager, int[] appWidgetIds) {
        for (int appWidgetId : appWidgetIds) {
            RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.quick_entry_widget);
            String content = QuickEntryStore.widgetContent(context);
            Intent intent = new Intent(context, QuickEntryActivity.class)
                .putExtra(QuickEntryActivity.EXTRA_WIDGET_MODE, true)
                .putExtra(QuickEntryActivity.EXTRA_DEFAULT_TYPE, content)
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
            PendingIntent pendingIntent = PendingIntent.getActivity(
                context,
                902 + appWidgetId,
                intent,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
            );
            views.setOnClickPendingIntent(R.id.quick_entry_widget_button, pendingIntent);
            String title = content.equals("income") ? "记收入" : content.equals("expense") ? "记支出" : "记一笔";
            String subtitle = content.equals("income") ? "快速填写一笔收入" : content.equals("expense") ? "快速填写一笔支出" : "快速填写账单";
            int fontSize = QuickEntryStore.widgetFontSize(context);
            views.setTextViewText(R.id.quick_entry_widget_title, title);
            views.setTextViewText(R.id.quick_entry_widget_subtitle, subtitle);
            views.setTextViewTextSize(R.id.quick_entry_widget_title, TypedValue.COMPLEX_UNIT_SP, fontSize);
            views.setTextViewTextSize(R.id.quick_entry_widget_subtitle, TypedValue.COMPLEX_UNIT_SP, Math.max(9, fontSize - 5));
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                int baseColor = QuickEntryStore.color(context, "ledger", "#245BA8");
                int alpha = Math.round(255 * QuickEntryStore.widgetBackgroundOpacity(context));
                views.setColorStateList(
                    R.id.quick_entry_widget_button,
                    "setBackgroundTintList",
                    ColorStateList.valueOf(Color.argb(alpha, Color.red(baseColor), Color.green(baseColor), Color.blue(baseColor)))
                );
            }
            manager.updateAppWidget(appWidgetId, views);
        }
    }

    public static void refreshAll(Context context) {
        AppWidgetManager manager = AppWidgetManager.getInstance(context);
        android.content.ComponentName component = new android.content.ComponentName(context, QuickEntryWidgetProvider.class);
        int[] ids = manager.getAppWidgetIds(component);
        new QuickEntryWidgetProvider().onUpdate(context, manager, ids);
    }
}
