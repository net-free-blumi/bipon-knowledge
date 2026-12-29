package com.bipon.knowledge;

import android.content.Context;
import android.content.SharedPreferences;
import android.net.Uri;
import android.util.Log;
import android.webkit.WebResourceResponse;

import org.json.JSONObject;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.URL;
import java.security.MessageDigest;
import java.util.HashMap;
import java.util.Locale;
import java.util.Map;
import java.util.zip.ZipEntry;
import java.util.zip.ZipInputStream;

import javax.net.ssl.HttpsURLConnection;

/**
 * קבצי האתר שבתוך המכשיר. מתחילים מהגרסה הארוזה באפליקציה, וכשהאתר מתעדכן מורידים ברקע את הגרסה החדשה
 * ועוברים אליה בפתיחה הבאה. גרסה שהורדה ולא הצליחה לעלות נפסלת, וחוזרים לגרסה הארוזה.
 */
final class WebFiles {
    static final String HOST = "bipon-1.vercel.app";
    private static final String UPDATE_URL = "https://" + HOST + "/app/latest.json";
    private static final String TAG = "Bipon";
    private static final long MAX_BYTES = 60L * 1024 * 1024;

    private final Context ctx;
    private final SharedPreferences prefs;
    private final File root;
    /** התיקייה הפעילה, או null כשמשתמשים בקבצים הארוזים */
    private File active;
    private String version;

    private static WebFiles instance;

    /** אחד לכל הרצה של האפליקציה, גם אם המסך נבנה מחדש */
    static WebFiles start(Context context) {
        if (instance == null) {
            instance = new WebFiles(context);
            new Thread(instance::update, "web-update").start();
        }
        return instance;
    }

    private WebFiles(Context context) {
        ctx = context.getApplicationContext();
        prefs = ctx.getSharedPreferences("web", Context.MODE_PRIVATE);
        root = new File(ctx.getFilesDir(), "web");
        choose();
    }

    String version() { return version; }

    private void choose() {
        // אחרי עדכון של האפליקציה עצמה מתחילים מהקבצים הארוזים שלה
        if (prefs.getInt("native", 0) != BuildConfig.VERSION_CODE) {
            prefs.edit().clear().putInt("native", BuildConfig.VERSION_CODE).commit();
            delete(root);
        }
        String v = prefs.getString("version", null);
        // הגרסה שהורדה נפתחה בפעם הקודמת ולא הגיעה למצב תקין
        if (v != null && prefs.getInt("tries", 0) >= 3) {
            Log.w(TAG, "web version " + v + " failed to start, back to the bundled one");
            prefs.edit().putString("bad", v).remove("version").remove("tries").commit();
            v = null;
        }
        File dir = v == null ? null : new File(root, v);
        if (dir != null && new File(dir, "index.html").isFile()) {
            prefs.edit().putInt("tries", prefs.getInt("tries", 0) + 1).commit();
            active = dir;
            version = v;
        } else {
            active = null;
            version = bundledVersion();
        }
        File[] old = root.listFiles();
        if (old != null) for (File f : old) if (!f.equals(active)) delete(f);
    }

    /** האתר עלה בהצלחה */
    void markHealthy() { prefs.edit().putInt("tries", 0).apply(); }

    private String bundledVersion() {
        try (InputStream in = ctx.getAssets().open("web/version.json")) {
            return new JSONObject(new String(readAll(in, 4096), "UTF-8")).getString("version");
        } catch (Exception e) {
            return "";
        }
    }

    /** מגיש כל בקשה לכתובת האתר מתוך המכשיר */
    WebResourceResponse serve(Uri url, boolean page) {
        String path = url.getPath() == null ? "/" : url.getPath();
        InputStream in = path.endsWith("/") ? null : open(path.substring(1));
        // כתובת של מסך באתר, כמו /n/abc
        if (in == null && page) { path = "/index.html"; in = open("index.html"); }
        Map<String, String> headers = new HashMap<>();
        headers.put("X-Content-Type-Options", "nosniff");
        headers.put("Cache-Control", path.startsWith("/assets/") ? "max-age=31536000, immutable" : "no-store");
        if (in == null) return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found", headers, new ByteArrayInputStream(new byte[0]));
        String type = mime(path);
        return new WebResourceResponse(type, type.startsWith("image/") || type.startsWith("font/") ? null : "utf-8", 200, "OK", headers, in);
    }

    private InputStream open(String path) {
        try {
            if (active == null) {
                if (path.contains("..")) return null;
                return ctx.getAssets().open("web/" + path);
            }
            File f = inside(active, path);
            return f.isFile() ? new FileInputStream(f) : null;
        } catch (IOException e) {
            return null;
        }
    }

    private static String mime(String path) {
        String ext = path.substring(path.lastIndexOf('.') + 1).toLowerCase(Locale.ROOT);
        switch (ext) {
            case "html": return "text/html";
            case "js": case "mjs": return "text/javascript";
            case "css": return "text/css";
            case "json": case "webmanifest": return "application/json";
            case "svg": return "image/svg+xml";
            case "png": return "image/png";
            case "jpg": case "jpeg": return "image/jpeg";
            case "webp": return "image/webp";
            case "woff2": return "font/woff2";
            case "woff": return "font/woff";
            default: return "application/octet-stream";
        }
    }

    /** רץ ברקע. מחזיר true אם ירדה גרסה חדשה */
    private boolean update() {
        try {
            JSONObject latest = new JSONObject(new String(fetch(new URL(UPDATE_URL), 64 * 1024), "UTF-8"));
            String v = latest.getString("version");
            if (!v.matches("[0-9a-f]{8,64}") || v.equals(version) || v.equals(prefs.getString("version", null)) || v.equals(prefs.getString("bad", null))) return false;
            if (latest.optInt("minNative", 1) > BuildConfig.VERSION_CODE) return false;
            URL zipUrl = new URL(new URL(UPDATE_URL), latest.getString("file"));
            if (!"https".equals(zipUrl.getProtocol()) || !HOST.equals(zipUrl.getHost())) return false;
            byte[] zip = fetch(zipUrl, MAX_BYTES);
            if (!hex(MessageDigest.getInstance("SHA-256").digest(zip)).equals(latest.getString("sha256"))) throw new IOException("checksum");
            File dir = new File(root, v);
            delete(dir);
            unzip(zip, dir);
            if (!new File(dir, "index.html").isFile()) { delete(dir); return false; }
            prefs.edit().putString("version", v).putInt("tries", 0).commit();
            Log.i(TAG, "downloaded web version " + v);
            return true;
        } catch (Exception e) {
            Log.w(TAG, "web update skipped: " + e);
            return false;
        }
    }

    private static byte[] fetch(URL url, long max) throws IOException {
        HttpsURLConnection c = (HttpsURLConnection) url.openConnection();
        try {
            c.setConnectTimeout(15000);
            c.setReadTimeout(30000);
            c.setUseCaches(false);
            c.setInstanceFollowRedirects(false);
            if (c.getResponseCode() != 200) throw new IOException("http " + c.getResponseCode());
            try (InputStream in = c.getInputStream()) { return readAll(in, max); }
        } finally {
            c.disconnect();
        }
    }

    private static void unzip(byte[] zip, File dir) throws IOException {
        long total = 0;
        try (ZipInputStream z = new ZipInputStream(new ByteArrayInputStream(zip))) {
            for (ZipEntry e; (e = z.getNextEntry()) != null; ) {
                File out = inside(dir, e.getName());
                if (e.isDirectory()) { out.mkdirs(); continue; }
                File parent = out.getParentFile();
                if (parent != null) parent.mkdirs();
                byte[] b = readAll(z, MAX_BYTES - total);
                total += b.length;
                try (OutputStream o = new FileOutputStream(out)) { o.write(b); }
            }
        }
    }

    /** מוודא שהנתיב לא יוצא מהתיקייה */
    private static File inside(File dir, String path) throws IOException {
        File f = new File(dir, path);
        if (!f.getCanonicalPath().startsWith(dir.getCanonicalPath() + File.separator)) throw new IOException("path");
        return f;
    }

    private static byte[] readAll(InputStream in, long max) throws IOException {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        byte[] buf = new byte[16384];
        for (int n; (n = in.read(buf)) > 0; ) {
            if (out.size() + (long) n > max) throw new IOException("too large");
            out.write(buf, 0, n);
        }
        return out.toByteArray();
    }

    private static String hex(byte[] b) {
        StringBuilder s = new StringBuilder();
        for (byte x : b) s.append(String.format(Locale.ROOT, "%02x", x));
        return s.toString();
    }

    private static void delete(File f) {
        File[] kids = f.listFiles();
        if (kids != null) for (File k : kids) delete(k);
        f.delete();
    }
}
