package com.pocketledger.demo;

import android.content.Context;
import android.content.SharedPreferences;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.util.Base64;
import java.io.BufferedInputStream;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.EnumMap;
import java.util.Locale;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.json.JSONArray;
import org.json.JSONObject;

final class PetdexPetStore {
    private static final String PREFS = "pocket_ledger_petdex";
    private static final String ACTIVE_TYPE = "active_type";
    private static final String ACTIVE_PETDEX = "petdex";
    private static final String KEY_SLUG = "slug";
    private static final String KEY_NAME = "name";
    private static final String KEY_SOURCE = "source";
    private static final String KEY_SPRITE = "sprite";
    private static final String KEY_PREVIEW = "preview";
    private static final String KEY_VERSION = "version";
    private static final String CONFIG_PREFIX = "config.";
    private static final String MANIFEST_URL = "https://assets.petdex.dev/manifests/petdex-v1.json";
    private static final int JSON_LIMIT_BYTES = 512 * 1024;
    private static final int MANIFEST_LIMIT_BYTES = 2 * 1024 * 1024;
    private static final int MAX_REDIRECTS = 3;
    private static final int CONNECT_TIMEOUT_MS = 12000;
    private static final int READ_TIMEOUT_MS = 20000;

    static final class Metadata {
        final String slug;
        final String displayName;
        final String sourceUrl;
        final File spriteFile;
        final File previewFile;
        final int spriteVersion;

        Metadata(String slug, String displayName, String sourceUrl, File spriteFile, File previewFile, int spriteVersion) {
            this.slug = slug;
            this.displayName = displayName;
            this.sourceUrl = sourceUrl;
            this.spriteFile = spriteFile;
            this.previewFile = previewFile;
            this.spriteVersion = spriteVersion;
        }
    }

    private PetdexPetStore() { }

    static Metadata importFromPetdex(Context context, String input) throws Exception {
        String slug = PetdexPetSpec.parseSlug(input);
        if (slug == null) throw new IOException("请输入正确的 PetDex 桌宠页面链接");

        JSONObject pet = resolvePet(slug);

        String responseSlug = pet.optString("slug", "");
        if (!slug.equals(responseSlug)) throw new IOException("PetDex 返回的桌宠编号不匹配");
        String displayName = pet.optString("displayName", slug).trim();
        if (displayName.isEmpty()) displayName = slug;
        if (displayName.length() > 60) displayName = displayName.substring(0, 60);

        URL spriteUrl = checkedAssetUrl(pet.optString("spritesheetUrl", ""));
        int declaredVersion = pet.optInt("spriteVersionNumber", -1);

        File directory = new File(context.getFilesDir(), "petdex-pets");
        if (!directory.exists() && !directory.mkdirs()) throw new IOException("无法建立桌宠素材目录");
        File temporary = File.createTempFile("petdex-", ".webp", directory);
        try {
            downloadSprite(spriteUrl, temporary);
            BitmapFactory.Options bounds = new BitmapFactory.Options();
            bounds.inJustDecodeBounds = true;
            BitmapFactory.decodeFile(temporary.getAbsolutePath(), bounds);
            int version = PetdexPetSpec.detectVersion(bounds.outWidth, bounds.outHeight);
            if (version < 0) throw new IOException("PetDex 精灵图尺寸不符合 Classic v1 或 Hatch v2 格式");
            if (declaredVersion > 0 && declaredVersion != version) throw new IOException("PetDex 精灵图版本与尺寸不一致");

            String revision = Long.toString(System.currentTimeMillis());
            File spriteFile = new File(directory, slug + "-" + revision + ".webp");
            File previewFile = new File(directory, slug + "-" + revision + "-preview.png");
            if (!temporary.renameTo(spriteFile)) throw new IOException("无法保存桌宠精灵图");
            createPreview(spriteFile, previewFile);

            SharedPreferences preferences = preferences(context);
            String oldSprite = preferences.getString(KEY_SPRITE, "");
            String oldPreview = preferences.getString(KEY_PREVIEW, "");
            String sourceUrl = "https://petdex.dev/pets/" + slug;
            preferences.edit()
                .putString(ACTIVE_TYPE, ACTIVE_PETDEX)
                .putString(KEY_SLUG, slug)
                .putString(KEY_NAME, displayName)
                .putString(KEY_SOURCE, sourceUrl)
                .putString(KEY_SPRITE, spriteFile.getAbsolutePath())
                .putString(KEY_PREVIEW, previewFile.getAbsolutePath())
                .putInt(KEY_VERSION, version)
                .apply();
            deleteReplacedFile(oldSprite, spriteFile);
            deleteReplacedFile(oldPreview, previewFile);
            return new Metadata(slug, displayName, sourceUrl, spriteFile, previewFile, version);
        } finally {
            if (temporary.exists()) temporary.delete();
        }
    }

    static void useOriginal(Context context) {
        preferences(context).edit().putString(ACTIVE_TYPE, "original").apply();
    }

    static boolean useImported(Context context) {
        Metadata metadata = current(context);
        if (metadata == null || !metadata.spriteFile.isFile()) return false;
        preferences(context).edit().putString(ACTIVE_TYPE, ACTIVE_PETDEX).apply();
        return true;
    }

    static boolean hasActivePetdex(Context context) {
        if (!ACTIVE_PETDEX.equals(preferences(context).getString(ACTIVE_TYPE, "original"))) return false;
        Metadata metadata = current(context);
        return metadata != null && metadata.spriteFile.isFile();
    }

    static boolean hasImportedPetdex(Context context) {
        Metadata metadata = current(context);
        return metadata != null && metadata.spriteFile.isFile();
    }

    static Metadata current(Context context) {
        SharedPreferences preferences = preferences(context);
        String slug = preferences.getString(KEY_SLUG, "");
        String spritePath = preferences.getString(KEY_SPRITE, "");
        if (slug.isEmpty() || spritePath.isEmpty()) return null;
        return new Metadata(
            slug,
            preferences.getString(KEY_NAME, slug),
            preferences.getString(KEY_SOURCE, "https://petdex.dev/pets/" + slug),
            new File(spritePath),
            new File(preferences.getString(KEY_PREVIEW, "")),
            preferences.getInt(KEY_VERSION, 1)
        );
    }

    static String previewDataUrl(Context context) {
        Metadata metadata = current(context);
        if (metadata == null || !metadata.previewFile.isFile()) return "";
        try (InputStream input = new FileInputStream(metadata.previewFile); ByteArrayOutputStream output = new ByteArrayOutputStream()) {
            byte[] buffer = new byte[8192];
            int count;
            while ((count = input.read(buffer)) != -1) output.write(buffer, 0, count);
            return "data:image/png;base64," + Base64.encodeToString(output.toByteArray(), Base64.NO_WRAP);
        } catch (IOException error) {
            return "";
        }
    }

    static PetdexPetSettings settings(Context context) {
        Metadata metadata = current(context);
        if (metadata == null) return PetdexPetSettings.defaults();
        SharedPreferences preferences = preferences(context);
        String prefix = configPrefix(metadata.slug);
        EnumMap<PetdexPetSettings.Moment, String> selected = new EnumMap<>(PetdexPetSettings.Moment.class);
        for (PetdexPetSettings.Moment moment : PetdexPetSettings.Moment.values()) {
            selected.put(moment, preferences.getString(prefix + moment.key, moment.defaultAnimation.name()));
        }
        return PetdexPetSettings.create(
            preferences.getInt(prefix + "sizePercent", PetdexPetSettings.DEFAULT_SIZE_PERCENT),
            preferences.getInt(prefix + "idleIntervalSeconds", PetdexPetSettings.DEFAULT_IDLE_INTERVAL_SECONDS),
            selected
        );
    }

    static PetdexPetSettings saveSettings(Context context, int sizePercent, int idleIntervalSeconds, Map<PetdexPetSettings.Moment, String> selected) {
        Metadata metadata = current(context);
        if (metadata == null) return PetdexPetSettings.defaults();
        PetdexPetSettings settings = PetdexPetSettings.create(sizePercent, idleIntervalSeconds, selected);
        String prefix = configPrefix(metadata.slug);
        SharedPreferences.Editor editor = preferences(context).edit()
            .putInt(prefix + "sizePercent", settings.sizePercent())
            .putInt(prefix + "idleIntervalSeconds", settings.idleIntervalSeconds());
        for (PetdexPetSettings.Moment moment : PetdexPetSettings.Moment.values()) {
            editor.putString(prefix + moment.key, settings.animationName(moment));
        }
        editor.apply();
        return settings;
    }

    static PetdexPetSettings resetSettings(Context context) {
        return saveSettings(
            context,
            PetdexPetSettings.DEFAULT_SIZE_PERCENT,
            PetdexPetSettings.DEFAULT_IDLE_INTERVAL_SECONDS,
            new EnumMap<>(PetdexPetSettings.Moment.class)
        );
    }

    private static String configPrefix(String slug) {
        return CONFIG_PREFIX + slug + ".";
    }

    private static SharedPreferences preferences(Context context) {
        return context.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    private static URL checkedAssetUrl(String raw) throws Exception {
        URL url = new URL(raw);
        if (!"https".equals(url.getProtocol()) || !"assets.petdex.dev".equals(url.getHost())) {
            throw new IOException("PetDex 素材地址不安全");
        }
        return url;
    }

    private static JSONObject resolvePet(String slug) throws Exception {
        try {
            return findPetInManifest(slug);
        } catch (IOException manifestError) {
            return fetchPetPage(slug);
        }
    }

    private static JSONObject findPetInManifest(String slug) throws Exception {
        JSONObject manifest = fetchJsonFollowingSafeRedirects(
            new URL(MANIFEST_URL),
            "PetDex 官方清单",
            MANIFEST_LIMIT_BYTES,
            "petdex.dev",
            "assets.petdex.dev"
        );
        JSONArray pets = manifest.optJSONArray("pets");
        if (pets == null) throw new IOException("PetDex 官方清单格式不完整");
        for (int index = 0; index < pets.length(); index += 1) {
            JSONObject pet = pets.optJSONObject(index);
            if (pet != null && slug.equals(pet.optString("slug", ""))) return pet;
        }
        throw new IOException("PetDex 没有找到这个桌宠");
    }

    private static JSONObject fetchPetPage(String slug) throws Exception {
        String html = fetchTextFollowingSafeRedirects(
            new URL("https://petdex.dev/pets/" + slug),
            "PetDex 桌宠页面",
            JSON_LIMIT_BYTES,
            "petdex.dev"
        );
        Pattern spritePattern = Pattern.compile(
            "https://assets\\.petdex\\.dev/(?:pets|curated|community)/[^\\\"'\\\\<\\s]+?\\.(?:webp|png)"
        );
        Matcher matcher = spritePattern.matcher(html);
        String spriteUrl = matcher.find() ? matcher.group() : "";
        if (spriteUrl.isEmpty()) throw new IOException("PetDex 桌宠页面没有提供可用精灵图");

        String displayName = extractEscapedJsonString(html, "displayName");
        if (displayName.isEmpty()) displayName = slug;
        JSONObject pet = new JSONObject();
        pet.put("slug", slug);
        pet.put("displayName", displayName);
        pet.put("spritesheetUrl", spriteUrl);
        return pet;
    }

    private static String extractEscapedJsonString(String html, String key) {
        String marker = "\\\"" + key + "\\\":\\\"";
        int start = html.indexOf(marker);
        if (start < 0) return "";
        start += marker.length();
        int end = html.indexOf("\\\"", start);
        if (end < 0) return "";
        return html.substring(start, end).trim();
    }

    private static JSONObject fetchJson(URL url, String allowedHost, String stage) throws Exception {
        HttpURLConnection connection = open(url);
        try {
            int status = connection.getResponseCode();
            if (status < 200 || status >= 300) throw new IOException(stage + "暂时不可用（" + status + "）");
            if (!allowedHost.equals(connection.getURL().getHost()) || !"https".equals(connection.getURL().getProtocol())) {
                throw new IOException("PetDex 返回了不安全的跳转地址");
            }
            byte[] bytes = readLimited(connection.getInputStream(), JSON_LIMIT_BYTES);
            return new JSONObject(new String(bytes, StandardCharsets.UTF_8));
        } finally {
            connection.disconnect();
        }
    }

    private static JSONObject fetchJsonFollowingSafeRedirects(
        URL initialUrl,
        String stage,
        int limit,
        String... allowedHosts
    ) throws Exception {
        URL currentUrl = initialUrl;
        for (int redirectCount = 0; redirectCount <= MAX_REDIRECTS; redirectCount += 1) {
            requireAllowedHttpsUrl(currentUrl, allowedHosts);
            HttpURLConnection connection = open(currentUrl);
            try {
                int status = connection.getResponseCode();
                if (status >= 300 && status < 400) {
                    if (redirectCount == MAX_REDIRECTS) throw new IOException(stage + "跳转次数过多");
                    String location = connection.getHeaderField("Location");
                    if (location == null || location.trim().isEmpty()) throw new IOException(stage + "返回了无效跳转");
                    currentUrl = new URL(currentUrl, location);
                    continue;
                }
                if (status < 200 || status >= 300) throw new IOException(stage + "暂时不可用（" + status + "）");
                byte[] bytes = readLimited(connection.getInputStream(), limit);
                return new JSONObject(new String(bytes, StandardCharsets.UTF_8));
            } finally {
                connection.disconnect();
            }
        }
        throw new IOException(stage + "跳转次数过多");
    }

    private static String fetchTextFollowingSafeRedirects(
        URL initialUrl,
        String stage,
        int limit,
        String... allowedHosts
    ) throws Exception {
        URL currentUrl = initialUrl;
        for (int redirectCount = 0; redirectCount <= MAX_REDIRECTS; redirectCount += 1) {
            requireAllowedHttpsUrl(currentUrl, allowedHosts);
            HttpURLConnection connection = open(currentUrl);
            try {
                int status = connection.getResponseCode();
                if (status >= 300 && status < 400) {
                    if (redirectCount == MAX_REDIRECTS) throw new IOException(stage + "跳转次数过多");
                    String location = connection.getHeaderField("Location");
                    if (location == null || location.trim().isEmpty()) throw new IOException(stage + "返回了无效跳转");
                    currentUrl = new URL(currentUrl, location);
                    continue;
                }
                if (status < 200 || status >= 300) throw new IOException(stage + "暂时不可用（" + status + "）");
                byte[] bytes = readLimited(connection.getInputStream(), limit);
                return new String(bytes, StandardCharsets.UTF_8);
            } finally {
                connection.disconnect();
            }
        }
        throw new IOException(stage + "跳转次数过多");
    }

    private static void requireAllowedHttpsUrl(URL url, String... allowedHosts) throws IOException {
        if (!"https".equals(url.getProtocol())) throw new IOException("PetDex 返回了不安全的跳转地址");
        for (String allowedHost : allowedHosts) {
            if (allowedHost.equals(url.getHost())) return;
        }
        throw new IOException("PetDex 返回了不安全的跳转地址");
    }

    private static void downloadSprite(URL url, File destination) throws Exception {
        HttpURLConnection connection = open(url);
        try {
            int status = connection.getResponseCode();
            if (status < 200 || status >= 300) throw new IOException("桌宠素材下载失败（" + status + "）");
            if (!"assets.petdex.dev".equals(connection.getURL().getHost()) || !"https".equals(connection.getURL().getProtocol())) {
                throw new IOException("桌宠素材跳转到了不安全的地址");
            }
            String contentType = connection.getContentType();
            String normalizedContentType = contentType == null ? "" : contentType.toLowerCase(Locale.ROOT);
            if (!normalizedContentType.startsWith("image/webp") && !normalizedContentType.startsWith("image/png")) {
                throw new IOException("PetDex 返回的不是受支持的精灵图");
            }
            long declaredLength = connection.getContentLength();
            if (declaredLength > PetdexPetSpec.MAX_SPRITE_BYTES) throw new IOException("桌宠素材超过 8 MB");
            try (InputStream input = new BufferedInputStream(connection.getInputStream()); FileOutputStream output = new FileOutputStream(destination)) {
                byte[] buffer = new byte[16384];
                int total = 0;
                int count;
                while ((count = input.read(buffer)) != -1) {
                    total += count;
                    if (total > PetdexPetSpec.MAX_SPRITE_BYTES) throw new IOException("桌宠素材超过 8 MB");
                    output.write(buffer, 0, count);
                }
                output.getFD().sync();
            }
        } finally {
            connection.disconnect();
        }
    }

    private static HttpURLConnection open(URL url) throws IOException {
        HttpURLConnection connection = (HttpURLConnection) url.openConnection();
        connection.setConnectTimeout(CONNECT_TIMEOUT_MS);
        connection.setReadTimeout(READ_TIMEOUT_MS);
        connection.setInstanceFollowRedirects(false);
        connection.setUseCaches(false);
        connection.setRequestProperty(
            "Accept",
            "text/html,application/xhtml+xml,application/json,image/webp,image/png,*/*;q=0.8"
        );
        connection.setRequestProperty("Cache-Control", "no-cache, no-store");
        connection.setRequestProperty("Pragma", "no-cache");
        connection.setRequestProperty(
            "User-Agent",
            "Mozilla/5.0 (Linux; Android 15; PocketLedger) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36"
        );
        return connection;
    }

    private static byte[] readLimited(InputStream raw, int limit) throws IOException {
        try (InputStream input = new BufferedInputStream(raw); ByteArrayOutputStream output = new ByteArrayOutputStream()) {
            byte[] buffer = new byte[8192];
            int total = 0;
            int count;
            while ((count = input.read(buffer)) != -1) {
                total += count;
                if (total > limit) throw new IOException("PetDex 返回的数据过大");
                output.write(buffer, 0, count);
            }
            return output.toByteArray();
        }
    }

    private static void createPreview(File spriteFile, File previewFile) throws IOException {
        Bitmap sheet = BitmapFactory.decodeFile(spriteFile.getAbsolutePath());
        if (sheet == null) throw new IOException("无法读取桌宠精灵图");
        Bitmap preview = null;
        try {
            preview = Bitmap.createBitmap(sheet, 0, 0, PetdexPetSpec.FRAME_WIDTH, PetdexPetSpec.FRAME_HEIGHT);
            try (FileOutputStream output = new FileOutputStream(previewFile)) {
                if (!preview.compress(Bitmap.CompressFormat.PNG, 100, output)) throw new IOException("无法生成桌宠预览");
            }
        } finally {
            if (preview != null) preview.recycle();
            sheet.recycle();
        }
    }

    private static void deleteReplacedFile(String oldPath, File replacement) {
        if (oldPath == null || oldPath.isEmpty()) return;
        File old = new File(oldPath);
        if (!old.equals(replacement) && old.isFile()) old.delete();
    }
}
