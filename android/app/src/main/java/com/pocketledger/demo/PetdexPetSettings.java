package com.pocketledger.demo;

import java.util.EnumMap;
import java.util.Map;

final class PetdexPetSettings {
    static final int DEFAULT_SIZE_PERCENT = 80;
    static final int MIN_SIZE_PERCENT = 40;
    static final int MAX_SIZE_PERCENT = 140;
    static final int DEFAULT_IDLE_INTERVAL_SECONDS = 30;
    static final int MIN_IDLE_INTERVAL_SECONDS = 5;
    static final int MAX_IDLE_INTERVAL_SECONDS = 120;

    enum Moment {
        IDLE("idle", PetdexSpriteAnimation.State.IDLE),
        DRAG_LEFT("dragLeft", PetdexSpriteAnimation.State.RUNNING_LEFT),
        DRAG_RIGHT("dragRight", PetdexSpriteAnimation.State.RUNNING_RIGHT),
        ENTRY_OPEN("entryOpen", PetdexSpriteAnimation.State.WAITING),
        SAVED("saved", PetdexSpriteAnimation.State.JUMPING);

        final String key;
        final PetdexSpriteAnimation.State defaultAnimation;

        Moment(String key, PetdexSpriteAnimation.State defaultAnimation) {
            this.key = key;
            this.defaultAnimation = defaultAnimation;
        }
    }

    private final int sizePercent;
    private final int idleIntervalSeconds;
    private final EnumMap<Moment, PetdexSpriteAnimation.State> animations;

    private PetdexPetSettings(int sizePercent, int idleIntervalSeconds, EnumMap<Moment, PetdexSpriteAnimation.State> animations) {
        this.sizePercent = sizePercent;
        this.idleIntervalSeconds = idleIntervalSeconds;
        this.animations = animations;
    }

    static PetdexPetSettings defaults() {
        return create(DEFAULT_SIZE_PERCENT, DEFAULT_IDLE_INTERVAL_SECONDS, new EnumMap<>(Moment.class));
    }

    static PetdexPetSettings create(int sizePercent, Map<Moment, String> selected) {
        return create(sizePercent, DEFAULT_IDLE_INTERVAL_SECONDS, selected);
    }

    static PetdexPetSettings create(int sizePercent, int idleIntervalSeconds, Map<Moment, String> selected) {
        EnumMap<Moment, PetdexSpriteAnimation.State> animations = new EnumMap<>(Moment.class);
        for (Moment moment : Moment.values()) {
            String raw = selected == null ? null : selected.get(moment);
            animations.put(moment, parseAnimation(raw, moment.defaultAnimation));
        }
        int safeSize = Math.max(MIN_SIZE_PERCENT, Math.min(MAX_SIZE_PERCENT, sizePercent));
        int safeIdleInterval = Math.max(MIN_IDLE_INTERVAL_SECONDS, Math.min(MAX_IDLE_INTERVAL_SECONDS, idleIntervalSeconds));
        return new PetdexPetSettings(safeSize, safeIdleInterval, animations);
    }

    int sizePercent() {
        return sizePercent;
    }

    int idleIntervalSeconds() {
        return idleIntervalSeconds;
    }

    PetdexSpriteAnimation.State animation(Moment moment) {
        PetdexSpriteAnimation.State selected = animations.get(moment);
        return selected == null ? moment.defaultAnimation : selected;
    }

    String animationName(Moment moment) {
        return animation(moment).name();
    }

    private static PetdexSpriteAnimation.State parseAnimation(String raw, PetdexSpriteAnimation.State fallback) {
        if (raw == null || raw.trim().isEmpty()) return fallback;
        try {
            return PetdexSpriteAnimation.State.valueOf(raw.trim());
        } catch (IllegalArgumentException error) {
            return fallback;
        }
    }
}
