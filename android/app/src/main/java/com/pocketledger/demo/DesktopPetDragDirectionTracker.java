package com.pocketledger.demo;

final class DesktopPetDragDirectionTracker {
    enum Direction { LEFT, RIGHT, UNCHANGED }

    private final float thresholdPx;
    private float anchorX;

    DesktopPetDragDirectionTracker(float thresholdPx) {
        this.thresholdPx = Math.max(0f, thresholdPx);
    }

    void reset(float rawX) {
        anchorX = rawX;
    }

    Direction update(float rawX) {
        float movement = rawX - anchorX;
        if (Math.abs(movement) < thresholdPx) return Direction.UNCHANGED;
        anchorX = rawX;
        return movement < 0f ? Direction.LEFT : Direction.RIGHT;
    }
}
