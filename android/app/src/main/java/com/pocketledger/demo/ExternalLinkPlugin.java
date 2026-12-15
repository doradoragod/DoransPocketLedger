package com.pocketledger.demo;

import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.net.Uri;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "ExternalLink")
public class ExternalLinkPlugin extends Plugin {
    @PluginMethod
    public void open(PluginCall call) {
        String rawUrl = call.getString("url", "");
        Uri uri = Uri.parse(rawUrl == null ? "" : rawUrl.trim());
        if (!"https".equalsIgnoreCase(uri.getScheme()) || !"petdex.dev".equalsIgnoreCase(uri.getHost())) {
            call.reject("只允许打开 PetDex 官方网站");
            return;
        }

        try {
            Intent intent = new Intent(Intent.ACTION_VIEW, uri);
            getActivity().startActivity(intent);
            call.resolve();
        } catch (ActivityNotFoundException error) {
            call.reject("手机上没有可打开网页的浏览器");
        }
    }
}
