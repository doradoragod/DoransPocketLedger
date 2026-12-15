package com.pocketledger.demo;

import java.net.URI;
import java.util.regex.Pattern;

final class PetdexPetSpec {
    static final int COLUMNS = 8;
    static final int FRAME_WIDTH = 192;
    static final int FRAME_HEIGHT = 208;
    static final int MAX_SPRITE_BYTES = 8 * 1024 * 1024;
    private static final Pattern SLUG = Pattern.compile("^[a-z0-9][a-z0-9-]{0,62}$");

    private PetdexPetSpec() { }

    static String parseSlug(String input) {
        if (input == null) return null;
        String value = input.trim().toLowerCase();
        if (SLUG.matcher(value).matches()) return value;
        try {
            URI uri = URI.create(value);
            if (!"https".equals(uri.getScheme()) || !"petdex.dev".equals(uri.getHost())) return null;
            String[] rawSegments = uri.getPath().split("/");
            java.util.ArrayList<String> segments = new java.util.ArrayList<>();
            for (String segment : rawSegments) if (!segment.isEmpty()) segments.add(segment);
            int petsIndex = segments.indexOf("pets");
            if (petsIndex < 0 || petsIndex != segments.size() - 2) return null;
            String slug = segments.get(petsIndex + 1);
            return SLUG.matcher(slug).matches() ? slug : null;
        } catch (IllegalArgumentException error) {
            return null;
        }
    }

    static int rowsForVersion(int version) {
        if (version == 1) return 9;
        if (version == 2) return 11;
        return -1;
    }

    static int cellWidth(int bitmapWidth) {
        return bitmapWidth > 0 && bitmapWidth % COLUMNS == 0 ? bitmapWidth / COLUMNS : -1;
    }

    static int cellHeight(int bitmapHeight, int version) {
        int rows = rowsForVersion(version);
        return rows > 0 && bitmapHeight > 0 && bitmapHeight % rows == 0 ? bitmapHeight / rows : -1;
    }

    static boolean isSupportedGeometry(int width, int height, int version) {
        return cellWidth(width) == FRAME_WIDTH && cellHeight(height, version) == FRAME_HEIGHT;
    }

    static int detectVersion(int width, int height) {
        if (isSupportedGeometry(width, height, 1)) return 1;
        if (isSupportedGeometry(width, height, 2)) return 2;
        return -1;
    }
}
