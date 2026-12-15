package com.pocketledger.demo;

final class DesktopPetLayout {
    private static final int ORIGINAL_STANDING_SIZE_DP = 170;

    static int expandedSizeDp(boolean petdex, int petdexSizePercent) {
        if (!petdex) return ORIGINAL_STANDING_SIZE_DP;
        return Math.round(ORIGINAL_STANDING_SIZE_DP * petdexSizePercent / 100f);
    }

    private DesktopPetLayout() { }
}
