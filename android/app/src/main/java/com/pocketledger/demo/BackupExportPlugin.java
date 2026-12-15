package com.pocketledger.demo;

import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import androidx.activity.result.ActivityResult;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;

@CapacitorPlugin(name = "BackupExport")
public class BackupExportPlugin extends Plugin {
    @PluginMethod
    public void saveJson(PluginCall call) {
        String content = call.getString("content");
        if (content == null) {
            call.reject("backup-content-missing");
            return;
        }

        String requestedName = call.getString("filename", "小账本备份.json");
        String filename = requestedName == null ? "小账本备份.json" : requestedName.replaceAll("[\\\\/:*?\"<>|]", "-").trim();
        if (filename.isEmpty()) filename = "小账本备份.json";
        if (!filename.toLowerCase().endsWith(".json")) filename += ".json";

        Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT)
            .addCategory(Intent.CATEGORY_OPENABLE)
            .setType("application/json")
            .putExtra(Intent.EXTRA_TITLE, filename)
            .addFlags(Intent.FLAG_GRANT_WRITE_URI_PERMISSION);
        startActivityForResult(call, intent, "saveJsonResult");
    }

    @ActivityCallback
    private void saveJsonResult(PluginCall call, ActivityResult result) {
        if (call == null) return;
        if (result.getResultCode() != Activity.RESULT_OK || result.getData() == null || result.getData().getData() == null) {
            JSObject cancelled = new JSObject();
            cancelled.put("saved", false);
            cancelled.put("cancelled", true);
            call.resolve(cancelled);
            return;
        }

        Uri destination = result.getData().getData();
        String content = call.getString("content", "");
        try (OutputStream stream = getContext().getContentResolver().openOutputStream(destination, "wt")) {
            if (stream == null) {
                call.reject("backup-destination-unavailable");
                return;
            }
            stream.write(content.getBytes(StandardCharsets.UTF_8));
            stream.flush();
            JSObject saved = new JSObject();
            saved.put("saved", true);
            call.resolve(saved);
        } catch (Exception error) {
            call.reject("backup-write-failed", error);
        }
    }
}
