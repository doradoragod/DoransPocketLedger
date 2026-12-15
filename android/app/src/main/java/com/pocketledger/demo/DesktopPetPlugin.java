package com.pocketledger.demo;

import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import androidx.activity.result.ActivityResult;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.util.EnumMap;

@CapacitorPlugin(name = "DesktopPet")
public class DesktopPetPlugin extends Plugin {
    @PluginMethod
    public void enable(PluginCall call) {
        if (canDrawOverlays()) {
            DesktopPetService.setEnabled(getContext(), true);
            DesktopPetService.start(getContext());
            call.resolve(currentState(false));
            return;
        }

        Intent intent = new Intent(
            Settings.ACTION_MANAGE_OVERLAY_PERMISSION,
            Uri.parse("package:" + getContext().getPackageName())
        );
        startActivityForResult(call, intent, "overlayPermissionResult");
    }

    @ActivityCallback
    private void overlayPermissionResult(PluginCall call, ActivityResult result) {
        boolean granted = canDrawOverlays();
        if (granted) {
            DesktopPetService.setEnabled(getContext(), true);
            DesktopPetService.start(getContext());
        }
        call.resolve(currentState(!granted));
    }

    @PluginMethod
    public void disable(PluginCall call) {
        DesktopPetService.setEnabled(getContext(), false);
        DesktopPetService.stop(getContext());
        call.resolve(currentState(false));
    }

    @PluginMethod
    public void status(PluginCall call) {
        call.resolve(currentState(false));
    }

    @PluginMethod
    public void importPetdex(PluginCall call) {
        String url = call.getString("url", "");
        try {
            PetdexPetStore.importFromPetdex(getContext(), url);
            DesktopPetService.reload(getContext());
            call.resolve(currentState(false));
        } catch (Exception error) {
            String message = error.getMessage();
            call.reject(message == null || message.trim().isEmpty() ? "PetDex 桌宠导入失败，请重试" : message);
        }
    }

    @PluginMethod
    public void useOriginal(PluginCall call) {
        PetdexPetStore.useOriginal(getContext());
        DesktopPetService.reload(getContext());
        call.resolve(currentState(false));
    }

    @PluginMethod
    public void useImported(PluginCall call) {
        if (!PetdexPetStore.useImported(getContext())) {
            call.reject("还没有可使用的 PetDex 桌宠");
            return;
        }
        DesktopPetService.reload(getContext());
        call.resolve(currentState(false));
    }

    @PluginMethod
    public void configurePetdex(PluginCall call) {
        if (!PetdexPetStore.hasImportedPetdex(getContext())) {
            call.reject("还没有可设置的 PetDex 桌宠");
            return;
        }
        Integer requestedSize = call.getInt("sizePercent");
        Integer requestedIdleInterval = call.getInt("idleIntervalSeconds");
        EnumMap<PetdexPetSettings.Moment, String> selected = new EnumMap<>(PetdexPetSettings.Moment.class);
        for (PetdexPetSettings.Moment moment : PetdexPetSettings.Moment.values()) {
            selected.put(moment, call.getString(moment.key + "Animation", moment.defaultAnimation.name()));
        }
        PetdexPetStore.saveSettings(
            getContext(),
            requestedSize == null ? PetdexPetSettings.DEFAULT_SIZE_PERCENT : requestedSize,
            requestedIdleInterval == null ? PetdexPetSettings.DEFAULT_IDLE_INTERVAL_SECONDS : requestedIdleInterval,
            selected
        );
        DesktopPetService.reload(getContext());
        call.resolve(currentState(false));
    }

    @PluginMethod
    public void resetPetdexSettings(PluginCall call) {
        if (!PetdexPetStore.hasImportedPetdex(getContext())) {
            call.reject("还没有可设置的 PetDex 桌宠");
            return;
        }
        PetdexPetStore.resetSettings(getContext());
        DesktopPetService.reload(getContext());
        call.resolve(currentState(false));
    }

    private boolean canDrawOverlays() {
        return Build.VERSION.SDK_INT < Build.VERSION_CODES.M || Settings.canDrawOverlays(getContext());
    }

    private JSObject currentState(boolean permissionRequired) {
        JSObject state = new JSObject();
        state.put("supported", Build.VERSION.SDK_INT >= Build.VERSION_CODES.M);
        state.put("hasPermission", canDrawOverlays());
        state.put("enabled", DesktopPetService.isEnabled(getContext()));
        state.put("running", DesktopPetService.isRunning());
        state.put("permissionRequired", permissionRequired);
        boolean activePetdex = PetdexPetStore.hasActivePetdex(getContext());
        PetdexPetStore.Metadata petdex = PetdexPetStore.current(getContext());
        state.put("petType", activePetdex ? "petdex" : "original");
        state.put("petName", activePetdex && petdex != null ? petdex.displayName : "原桌宠");
        state.put("petSourceUrl", activePetdex && petdex != null ? petdex.sourceUrl : "");
        state.put("petdexSlug", activePetdex && petdex != null ? petdex.slug : "");
        state.put("hasImportedPetdex", PetdexPetStore.hasImportedPetdex(getContext()));
        state.put("previewDataUrl", activePetdex ? PetdexPetStore.previewDataUrl(getContext()) : "");
        PetdexPetSettings petdexSettings = PetdexPetStore.settings(getContext());
        state.put("petdexSizePercent", petdexSettings.sizePercent());
        state.put("petdexIdleIntervalSeconds", petdexSettings.idleIntervalSeconds());
        for (PetdexPetSettings.Moment moment : PetdexPetSettings.Moment.values()) {
            state.put(moment.key + "Animation", petdexSettings.animationName(moment));
        }
        return state;
    }
}
