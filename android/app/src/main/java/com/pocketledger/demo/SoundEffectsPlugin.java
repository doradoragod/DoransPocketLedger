package com.pocketledger.demo;

import android.content.res.AssetFileDescriptor;
import android.media.AudioAttributes;
import android.media.SoundPool;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.PluginMethod;
import java.io.IOException;
import java.util.HashMap;
import java.util.Collections;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;

@CapacitorPlugin(name = "SoundEffects")
public class SoundEffectsPlugin extends Plugin {
    private static final String[] SOUND_NAMES = {
        "open", "close", "success", "delete", "undo", "progress-step", "achievement", "complete", "warning"
    };

    private final Map<String, Integer> soundIds = new HashMap<>();
    private final Set<Integer> loadedSoundIds = Collections.newSetFromMap(new ConcurrentHashMap<Integer, Boolean>());
    private final Map<Integer, Float> pendingVolumes = new ConcurrentHashMap<>();
    private SoundPool soundPool;

    @Override
    public void load() {
        AudioAttributes attributes = new AudioAttributes.Builder()
            .setUsage(AudioAttributes.USAGE_MEDIA)
            .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
            .build();
        soundPool = new SoundPool.Builder()
            .setMaxStreams(4)
            .setAudioAttributes(attributes)
            .build();
        soundPool.setOnLoadCompleteListener((pool, sampleId, status) -> {
            if (status != 0) {
                pendingVolumes.remove(sampleId);
                return;
            }
            loadedSoundIds.add(sampleId);
            Float pendingVolume = pendingVolumes.remove(sampleId);
            if (pendingVolume != null) pool.play(sampleId, pendingVolume, pendingVolume, 1, 0, 1f);
        });
        for (String name : SOUND_NAMES) loadSound(name);
    }

    private void loadSound(String name) {
        try (AssetFileDescriptor descriptor = getContext().getAssets().openFd("public/sounds/soft/" + name + ".mp3")) {
            soundIds.put(name, soundPool.load(descriptor, 1));
        } catch (IOException ignored) {
            // Missing optional sound: keep the rest of the app fully usable.
        }
    }

    @PluginMethod
    public void play(PluginCall call) {
        String name = call.getString("name");
        Double requestedVolume = call.getDouble("volume", 0.3);
        Integer soundId = soundIds.get(name);
        if (soundPool == null || soundId == null) {
            call.reject("sound-unavailable");
            return;
        }
        float volume = (float) Math.max(0, Math.min(1, requestedVolume == null ? 0.3 : requestedVolume));
        if (loadedSoundIds.contains(soundId)) {
            soundPool.play(soundId, volume, volume, 1, 0, 1f);
        } else {
            pendingVolumes.put(soundId, volume);
        }
        call.resolve();
    }

    @Override
    protected void handleOnDestroy() {
        if (soundPool != null) {
            soundPool.release();
            soundPool = null;
        }
        loadedSoundIds.clear();
        pendingVolumes.clear();
        soundIds.clear();
    }
}
