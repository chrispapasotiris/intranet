package app.intranet.mobile;

import android.content.ContentProvider;
import android.content.ContentValues;
import android.content.Intent;
import android.content.UriMatcher;
import android.database.Cursor;
import android.database.MatrixCursor;
import android.net.Uri;
import android.os.Binder;
import android.os.Bundle;
import android.os.ParcelFileDescriptor;
import java.io.File;
import java.io.FileNotFoundException;
import java.io.FileOutputStream;
import java.io.RandomAccessFile;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import org.json.JSONArray;
import org.json.JSONObject;

/** Read-only γέφυρα προς ρυθμό. Αρχεία και βάση μένουν εδώ. */
public class BridgeProvider extends ContentProvider {
    public static final String AUTHORITY = "app.intranet.mobile.bridge";
    public static final String PERMISSION = "app.intranet.mobile.permission.BRIDGE";
    private static final int STREAM = 1, ART = 2, ITEMS = 3;
    private static final int MAX_LIMIT = 200;
    private static final long TTL = 43200000L;
    private final UriMatcher matcher = new UriMatcher(UriMatcher.NO_MATCH);
    private final Map<String, Long> seen = new HashMap<>();
    private final Map<String, List<Uri>> granted = new HashMap<>();

    @Override public boolean onCreate() {
        matcher.addURI(AUTHORITY, "stream/*", STREAM);
        matcher.addURI(AUTHORITY, "art/*", ART);
        matcher.addURI(AUTHORITY, "items", ITEMS);
        return true;
    }

    private File snapFile() { return new File(getContext().getFilesDir(), "bridge/snapshot.json"); }
    private File reportFile() { return new File(getContext().getFilesDir(), "bridge/reports.jsonl"); }

    private JSONObject snapshot() throws Exception {
        File f = snapFile();
        if (f.exists() == false) return null;
        RandomAccessFile r = new RandomAccessFile(f, "r");
        try {
            byte[] b = new byte[(int) r.length()];
            r.readFully(b);
            return new JSONObject(new String(b, StandardCharsets.UTF_8));
        } finally { r.close(); }
    }

    private String caller() {
        String[] p = getContext().getPackageManager().getPackagesForUid(Binder.getCallingUid());
        return (p == null || p.length == 0) ? "unknown" : p[0];
    }

    private void revoke(String pkg) {
        seen.remove(pkg);
        List<Uri> us = granted.remove(pkg);
        if (us == null) return;
        for (Uri u : us) {
            try { getContext().revokeUriPermission(u, Intent.FLAG_GRANT_READ_URI_PERMISSION); }
            catch (Exception ignored) {}
        }
    }

    private void guard() {
        getContext().enforceCallingPermission(PERMISSION, "intranet bridge permission required");
        long now = System.currentTimeMillis();
        for (Map.Entry<String, Long> e : new HashMap<>(seen).entrySet())
            if (now - e.getValue() > TTL) revoke(e.getKey());
        seen.put(caller(), now);
    }

    private void grant(String pkg, Uri u) {
        try {
            getContext().grantUriPermission(pkg, u, Intent.FLAG_GRANT_READ_URI_PERMISSION);
            List<Uri> us = granted.get(pkg);
            if (us == null) { us = new ArrayList<>(); granted.put(pkg, us); }
            us.add(u);
        } catch (Exception ignored) {}
    }

    private JSONObject pub(JSONObject it) throws Exception {
        JSONObject o = new JSONObject();
        String[] k = {"id","kind","title","artist","artistId","category","categoryId",
                      "durationMs","sizeBytes","seen","starred","mime"};
        for (String s : k) if (it.has(s)) o.put(s, it.get(s));
        o.put("collections", it.optJSONArray("collections") == null ? new JSONArray() : it.getJSONArray("collections"));
        o.put("streamUri", "content://" + AUTHORITY + "/stream/" + it.getString("id"));
        o.put("artUri", "content://" + AUTHORITY + "/art/" + it.getString("id"));
        return o;
    }

    private JSONObject find(JSONObject s, String id) throws Exception {
        JSONArray a = s.getJSONArray("items");
        for (int i = 0; i < a.length(); i++)
            if (id.equals(a.getJSONObject(i).optString("id"))) return a.getJSONObject(i);
        return null;
    }

    private JSONArray filter(JSONArray a, String kind, JSONObject q) throws Exception {
        JSONArray out = new JSONArray();
        int lim = Math.min(q.optInt("limit", 50), MAX_LIMIT);
        String src = q.optString("source", ""), id = q.optString("id", ""), art = q.optString("artistId", "");
        boolean fav = q.optBoolean("favorites", false), un = q.optBoolean("unseenOnly", false);
        for (int i = 0; i < a.length() && out.length() < lim; i++) {
            JSONObject it = a.getJSONObject(i);
            if (kind.equals(it.optString("kind")) == false) continue;
            if (fav && it.optBoolean("starred", false) == false) continue;
            if (un && it.optBoolean("seen", false)) continue;
            if ("favorites".equals(src) && it.optBoolean("starred", false) == false) continue;
            if ("category".equals(src) && id.equals(it.optString("categoryId")) == false) continue;
            if ("collection".equals(src)) {
                JSONArray cs = it.optJSONArray("collections");
                boolean in = false;
                if (cs != null) for (int j = 0; j < cs.length(); j++) if (id.equals(cs.optString(j))) in = true;
                if (in == false) continue;
            }
            if (art.length() > 0 && art.equals(it.optString("artistId")) == false) continue;
            out.put(pub(it));
        }
        return out;
    }

    private Bundle json(String s) {
        Bundle b = new Bundle();
        b.putString("json", s);
        return b;
    }

    @Override public Bundle call(String method, String arg, Bundle extras) {
        try {
            guard();
            JSONObject s = snapshot();
            if (s == null) return json("{\"error\":\"forbidden\"}");
            JSONObject q = (extras != null && extras.getString("json") != null)
                    ? new JSONObject(extras.getString("json")) : new JSONObject();
            String pkg = caller();
            JSONObject res = new JSONObject();
            if ("handshake".equals(method)) {
                res.put("bridge", s.optInt("bridge", 2));
                res.put("app", "intranet");
                res.put("version", s.optString("version", ""));
                res.put("capabilities", new JSONArray(java.util.Arrays.asList(
                        "categories","artists","videos","audio","item","report","endSession","stream","art")));
            } else if ("categories".equals(method)) {
                res.put("categories", s.getJSONArray("categories"));
            } else if ("artists".equals(method)) {
                res.put("artists", s.getJSONArray("artists"));
            } else if ("videos".equals(method) || "audio".equals(method)) {
                JSONArray r = filter(s.getJSONArray("items"), "videos".equals(method) ? "video" : "audio", q);
                for (int i = 0; i < r.length(); i++) {
                    String id = r.getJSONObject(i).getString("id");
                    grant(pkg, Uri.parse("content://" + AUTHORITY + "/stream/" + id));
                    grant(pkg, Uri.parse("content://" + AUTHORITY + "/art/" + id));
                }
                res.put("items", r);
            } else if ("item".equals(method)) {
                JSONObject it = find(s, q.optString("id", ""));
                if (it == null) return json("{\"error\":\"not_found\"}");
                grant(pkg, Uri.parse("content://" + AUTHORITY + "/stream/" + it.getString("id")));
                res.put("item", pub(it));
            } else if ("report".equals(method)) {
                File f = reportFile();
                f.getParentFile().mkdirs();
                FileOutputStream o = new FileOutputStream(f, true);
                try { o.write((q.toString() + "\n").getBytes(StandardCharsets.UTF_8)); } finally { o.close(); }
                res.put("ok", true);
            } else if ("endSession".equals(method)) {
                revoke(pkg);
                res.put("ok", true);
            } else {
                return json("{\"error\":\"bad_request\"}");
            }
            return json(res.toString());
        } catch (SecurityException se) {
            throw se;
        } catch (Exception e) {
            return json("{\"error\":\"internal\"}");
        }
    }

    @Override public ParcelFileDescriptor openFile(Uri uri, String mode) throws FileNotFoundException {
        guard();
        if ("r".equals(mode) == false) throw new SecurityException("read-only bridge");
        int m = matcher.match(uri);
        if (m != STREAM && m != ART) throw new FileNotFoundException("unknown uri");
        try {
            JSONObject s = snapshot();
            if (s == null) throw new FileNotFoundException("bridge disabled");
            JSONObject it = find(s, uri.getLastPathSegment());
            if (it == null) throw new FileNotFoundException("no item");
            String p = (m == STREAM) ? it.optString("path", "") : it.optString("artPath", "");
            if (p.length() == 0) throw new FileNotFoundException("no path");
            File f = new File(p);
            if (f.exists() == false) throw new FileNotFoundException("missing file");
            grant(caller(), uri);
            return ParcelFileDescriptor.open(f, ParcelFileDescriptor.MODE_READ_ONLY);
        } catch (FileNotFoundException fe) {
            throw fe;
        } catch (Exception e) {
            throw new FileNotFoundException("bridge error");
        }
    }

    @Override public Cursor query(Uri u, String[] pr, String sel, String[] sa, String so) {
        MatrixCursor c = new MatrixCursor(new String[]{"id","kind","title","artist","durationMs","streamUri"});
        try {
            guard();
            JSONObject s = snapshot();
            if (s == null || matcher.match(u) != ITEMS) return c;
            JSONArray a = s.getJSONArray("items");
            for (int i = 0; i < a.length(); i++) {
                JSONObject it = a.getJSONObject(i);
                c.addRow(new Object[]{it.optString("id"), it.optString("kind"), it.optString("title"),
                        it.optString("artist"), it.optLong("durationMs"),
                        "content://" + AUTHORITY + "/stream/" + it.optString("id")});
            }
        } catch (Exception ignored) {}
        return c;
    }

    @Override public String getType(Uri u) {
        int m = matcher.match(u);
        if (m == STREAM) return "application/octet-stream";
        if (m == ART) return "image/jpeg";
        return "vnd.android.cursor.dir/vnd.intranet.item";
    }

    @Override public Uri insert(Uri u, ContentValues v) { throw new UnsupportedOperationException("read-only"); }
    @Override public int delete(Uri u, String s, String[] a) { throw new UnsupportedOperationException("read-only"); }
    @Override public int update(Uri u, ContentValues v, String s, String[] a) { throw new UnsupportedOperationException("read-only"); }
}
