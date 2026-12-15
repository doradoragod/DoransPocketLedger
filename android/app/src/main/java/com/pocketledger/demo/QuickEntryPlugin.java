package com.pocketledger.demo;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "QuickEntry")
public class QuickEntryPlugin extends Plugin {
    @PluginMethod
    public void pendingRecords(PluginCall call) {
        JSObject result = new JSObject();
        result.put("records", QuickEntryStore.pendingRecords(getContext()));
        call.resolve(result);
    }

    @PluginMethod
    public void acknowledgeRecords(PluginCall call) {
        JSArray ids = call.getArray("ids", new JSArray());
        QuickEntryStore.acknowledgeRecords(getContext(), ids);
        call.resolve();
    }

    @PluginMethod
    public void syncConfig(PluginCall call) {
        JSObject palette = call.getObject("palette", new JSObject());
        JSObject widget = call.getObject("widget", new JSObject());
        QuickEntryStore.savePalette(getContext(), palette);
        QuickEntryStore.saveWidgetConfig(getContext(), widget);
        QuickEntryWidgetProvider.refreshAll(getContext());
        call.resolve();
    }
}
