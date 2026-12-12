package app.intranet.mobile;

import android.app.Activity;
import android.content.Intent;
import android.database.Cursor;
import android.media.MediaMetadataRetriever;
import android.net.Uri;
import android.provider.DocumentsContract;
import android.provider.OpenableColumns;
import androidx.activity.result.ActivityResult;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.security.MessageDigest;
import org.json.JSONObject;

@CapacitorPlugin(name = "Importer")
public class ImporterPlugin extends Plugin {
  private boolean folderMode = false;

  @PluginMethod
  public void libraryBase(PluginCall call) {
    JSObject o = new JSObject();
    o.put("base", getContext().getExternalFilesDir(null).getAbsolutePath());
    call.resolve(o);
  }

  @PluginMethod
  public void pickVideos(PluginCall call) {
    folderMode = false;
    Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT);
    i.addCategory(Intent.CATEGORY_OPENABLE);
    i.setType("*/*");
    i.putExtra(Intent.EXTRA_MIME_TYPES, new String[]{"video/*", "image/*", "audio/*"});
    i.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true);
    i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_WRITE_URI_PERMISSION);
    startActivityForResult(call, i, "pickResult");
  }

  @PluginMethod
  public void pickFolder(PluginCall call) {
    folderMode = true;
    Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT_TREE);
    i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_WRITE_URI_PERMISSION);
    startActivityForResult(call, i, "pickResult");
  }

  @ActivityCallback
  public void pickResult(PluginCall call, ActivityResult result) {
    if (call == null) return;
    if (result.getResultCode() != Activity.RESULT_OK || result.getData() == null) {
      call.reject("Ακυρώθηκε."); return;
    }
    Intent d = result.getData();
    JSObject o = new JSObject();
    if (folderMode) {
      Uri tree = d.getData();
      o.put("treeUri", tree.toString());
      o.put("name", DocumentsContract.getTreeDocumentId(tree));
    } else {
      JSArray files = new JSArray();
      if (d.getClipData() != null)
        for (int k = 0; k < d.getClipData().getItemCount(); k++)
          files.put(meta(d.getClipData().getItemAt(k).getUri()));
      else if (d.getData() != null) files.put(meta(d.getData()));
      o.put("files", files);
    }
    call.resolve(o);
  }

  private JSObject meta(Uri u) {
    JSObject o = new JSObject();
    o.put("uri", u.toString());
    o.put("name", u.getLastPathSegment());
    o.put("size", 0L);
    o.put("duration", 0L);
    String mime = getContext().getContentResolver().getType(u);
    o.put("mime", mime == null ? "" : mime);
    Cursor c = getContext().getContentResolver().query(u, null, null, null, null);
    if (c != null) {
      try {
        if (c.moveToFirst()) {
          int ni = c.getColumnIndex(OpenableColumns.DISPLAY_NAME);
          int si = c.getColumnIndex(OpenableColumns.SIZE);
          if (ni >= 0 && !c.isNull(ni)) o.put("name", c.getString(ni));
          if (si >= 0 && !c.isNull(si)) o.put("size", c.getLong(si));
        }
      } finally { c.close(); }
    }
    return o;
  }

  @PluginMethod
  public void listFolder(PluginCall call) {
    Uri tree = Uri.parse(call.getString("treeUri"));
    JSArray out = new JSArray();
    try { walk(tree, DocumentsContract.getTreeDocumentId(tree), out); }
    catch (Exception e) { call.reject(e.getMessage()); return; }
    JSObject o = new JSObject();
    o.put("files", out);
    call.resolve(o);
  }

  private void walk(Uri tree, String docId, JSArray out) {
    Uri children = DocumentsContract.buildChildDocumentsUriUsingTree(tree, docId);
    Cursor c = getContext().getContentResolver().query(children,
        new String[]{DocumentsContract.Document.COLUMN_DOCUMENT_ID,
                     DocumentsContract.Document.COLUMN_DISPLAY_NAME,
                     DocumentsContract.Document.COLUMN_MIME_TYPE,
                     DocumentsContract.Document.COLUMN_SIZE},
        null, null, null);
    if (c == null) return;
    try {
      while (c.moveToNext()) {
        String id = c.getString(0), name = c.getString(1), mime = c.getString(2);
        long size = c.isNull(3) ? 0 : c.getLong(3);
        if (DocumentsContract.Document.MIME_TYPE_DIR.equals(mime)) walk(tree, id, out);
        else if (mime != null && (mime.startsWith("video") || mime.startsWith("image") || mime.startsWith("audio"))) {
          JSObject o = new JSObject();
          o.put("uri", DocumentsContract.buildDocumentUriUsingTree(tree, id).toString());
          o.put("name", name);
          o.put("size", size);
          o.put("duration", 0L);
          o.put("mime", mime);
          out.put(o);
        }
      }
    } finally { c.close(); }
  }

  @PluginMethod
  public void importFiles(PluginCall call) {
    JSArray files = call.getArray("files");
    File dir = new File(getContext().getExternalFilesDir(null), "media");
    dir.mkdirs();
    new Thread(() -> {
      JSArray done = new JSArray();
      try {
        int total = files.length();
        byte[] buf = new byte[1024 * 1024];
        for (int idx = 0; idx < total; idx++) {
          JSONObject f = files.getJSONObject(idx);
          Uri u = Uri.parse(f.getString("uri"));
          String name = f.optString("name", "file" + idx);
          String mime = f.optString("mime", "");
          if (mime.isEmpty()) {
            String t = getContext().getContentResolver().getType(u);
            mime = t == null ? "" : t;
          }
          long declared = f.optLong("size", 0);
          File part = new File(dir, ".part-" + idx);
          MessageDigest md = MessageDigest.getInstance("SHA-256");
          long size = 0;
          InputStream in = getContext().getContentResolver().openInputStream(u);
          FileOutputStream out = new FileOutputStream(part);
          int n;
          while ((n = in.read(buf)) > 0) {
            md.update(buf, 0, n); out.write(buf, 0, n); size += n;
            JSObject p = new JSObject();
            p.put("index", idx); p.put("total", total); p.put("name", name);
            p.put("done", size); p.put("expected", declared);
            p.put("percent", declared > 0 ? (int) (size * 100 / declared) : 0);
            notifyListeners("progress", p);
          }
          out.getFD().sync(); out.close(); in.close();
          String sha = hex(md.digest());
          MessageDigest md2 = MessageDigest.getInstance("SHA-256");
          InputStream vi = new FileInputStream(part);
          while ((n = vi.read(buf)) > 0) md2.update(buf, 0, n);
          vi.close();
          if (!hex(md2.digest()).equals(sha)) { part.delete(); throw new Exception("Αποτυχία επαλήθευσης: " + name); }
          String ext = extFor(name, mime);
          File fin = new File(dir, sha + ext);
          if (!fin.exists()) {
            if (!part.renameTo(fin)) { part.delete(); throw new Exception("Αποτυχία μετονομασίας: " + name); }
          } else part.delete();
          String poster = "";
          if (mime.startsWith("video")) {
            try {
              MediaMetadataRetriever pr = new MediaMetadataRetriever();
              pr.setDataSource(getContext(), u);
              android.graphics.Bitmap bm = pr.getFrameAtTime(1000000, MediaMetadataRetriever.OPTION_CLOSEST_SYNC);
              pr.release();
              if (bm != null) {
                File pf = new File(fin.getAbsolutePath() + ".jpg");
                FileOutputStream po = new FileOutputStream(pf);
                bm.compress(android.graphics.Bitmap.CompressFormat.JPEG, 80, po);
                po.close();
                poster = pf.getAbsolutePath();
              }
            } catch (Exception ignored) {}
          }
          long dur = 0;
          if (mime.startsWith("video")) {
            try {
              MediaMetadataRetriever r = new MediaMetadataRetriever();
              r.setDataSource(getContext(), u);
              String ds = r.extractMetadata(MediaMetadataRetriever.METADATA_KEY_DURATION);
              if (ds != null) dur = Long.parseLong(ds);
              r.release();
            } catch (Exception ignored) {}
          }
          JSObject o = new JSObject();
          o.put("uri", u.toString()); o.put("name", name); o.put("size", size);
          o.put("duration", dur); o.put("sha256", sha); o.put("mime", mime);
          o.put("path", fin.getAbsolutePath());
          JSObject meta = new JSObject();
          if (mime.startsWith("audio")) {
            try {
              MediaMetadataRetriever mr = new MediaMetadataRetriever();
              mr.setDataSource(getContext(), u);
              String t = mr.extractMetadata(MediaMetadataRetriever.METADATA_KEY_TITLE);
              String ar = mr.extractMetadata(MediaMetadataRetriever.METADATA_KEY_ARTIST);
              String al = mr.extractMetadata(MediaMetadataRetriever.METADATA_KEY_ALBUM);
              byte[] pic = mr.getEmbeddedPicture();
              String cover = "";
              if (pic != null) {
                File cf = new File(fin.getAbsolutePath() + ".cover.jpg");
                FileOutputStream co = new FileOutputStream(cf);
                co.write(pic); co.close();
                cover = cf.getAbsolutePath();
              }
              mr.release();
              try { meta.put("duration", Long.parseLong(mr.extractMetadata(MediaMetadataRetriever.METADATA_KEY_DURATION))); } catch (Exception ignored) {}
              if (t != null) meta.put("title", t);
              if (ar != null) meta.put("artist", ar);
              if (al != null) meta.put("album", al);
              meta.put("cover", cover);
            } catch (Exception ignored) {}
          }
          o.put("meta", meta);
          o.put("poster", poster);
          done.put(o);
          JSObject p = new JSObject();
          p.put("index", idx); p.put("total", total); p.put("name", name);
          p.put("percent", 100); p.put("fileDone", true);
          notifyListeners("progress", p);
        }
        JSObject res = new JSObject();
        res.put("files", done);
        call.resolve(res);
      } catch (Exception e) {
        call.reject(e.getMessage() == null ? "Σφάλμα εισαγωγής" : e.getMessage());
      }
    }).start();
  }

  private static String extFor(String name, String mime) {
    String e = name.contains(".") ? name.substring(name.lastIndexOf('.')).toLowerCase() : "";
    if (e.matches("\\.(jpg|jpeg|png|webp|gif|heic|bmp|mp4|webm|mkv|mov|m4v|3gp|mp3|m4a|aac|ogg|opus|wav|flac)")) return e;
    if (mime.equals("image/jpeg")) return ".jpg";
    if (mime.equals("image/png")) return ".png";
    if (mime.equals("image/webp")) return ".webp";
    if (mime.equals("image/gif")) return ".gif";
    if (mime.equals("video/webm")) return ".webm";
    if (mime.equals("video/x-matroska")) return ".mkv";
    return ".mp4";
  }

  @PluginMethod
  public void deleteSource(PluginCall call) {
    try {
      boolean ok = DocumentsContract.deleteDocument(getContext().getContentResolver(), Uri.parse(call.getString("uri")));
      JSObject o = new JSObject();
      o.put("deleted", ok);
      call.resolve(o);
    } catch (Exception e) { call.reject(e.getMessage()); }
  }

  @PluginMethod
  public void deleteLibraryFile(PluginCall call) {
    try {
      File base = getContext().getExternalFilesDir(null);
      File dir = new File(base, "media").getCanonicalFile();
      File old = new File(base, "videos").getCanonicalFile();
      File f = new File(call.getString("path")).getCanonicalFile();
      boolean okDir = f.getPath().startsWith(dir.getPath() + File.separator)
                   || f.getPath().startsWith(old.getPath() + File.separator);
      if (!okDir) { call.reject("Εκτός φακέλου βιβλιοθήκης."); return; }
      JSObject o = new JSObject();
      boolean del = f.delete();
      new File(f.getPath() + ".jpg").delete();
      new File(f.getPath() + ".cover.jpg").delete();
      o.put("deleted", del);
      call.resolve(o);
    } catch (Exception e) { call.reject(e.getMessage()); }
  }


  @PluginMethod
  public void ensureCreatorDir(PluginCall call) {
    String u = sanitize(call.getString("username", ""));
    if (u.isEmpty()) { call.reject("Κενό username."); return; }
    File dir = new File(getContext().getExternalFilesDir(null), "media/" + u);
    dir.mkdirs();
    JSObject o = new JSObject();
    o.put("dir", dir.getAbsolutePath());
    call.resolve(o);
  }

  @PluginMethod
  public void placeForCreator(PluginCall call) {
    try {
      File base = new File(getContext().getExternalFilesDir(null), "media").getCanonicalFile();
      File src = new File(call.getString("path")).getCanonicalFile();
      if (!src.getPath().startsWith(base.getPath() + File.separator)) { call.reject("Εκτός βιβλιοθήκης."); return; }
      String u = sanitize(call.getString("username", ""));
      if (u.isEmpty()) { call.reject("Κενό username."); return; }
      File dir = new File(base, u);
      dir.mkdirs();
      File dest = new File(dir, src.getName());
      if (!src.equals(dest) && !src.renameTo(dest)) { call.reject("Αποτυχία μετακίνησης στον φάκελο δημιουργού."); return; }
      File cs = new File(src.getPath() + ".cover.jpg");
      String coverNew = "";
      if (cs.exists() && cs.renameTo(new File(dest.getPath() + ".cover.jpg"))) coverNew = dest.getPath() + ".cover.jpg";
      File ps = new File(src.getPath() + ".jpg");
      String poster = "";
      if (ps.exists()) {
        File pd = new File(dest.getPath() + ".jpg");
        if (ps.renameTo(pd)) poster = pd.getAbsolutePath();
      }
      JSObject o = new JSObject();
      o.put("path", dest.getAbsolutePath());
      o.put("cover", coverNew);
      o.put("poster", poster);
      call.resolve(o);
    } catch (Exception e) { call.reject(e.getMessage()); }
  }

  private static String sanitize(String s) {
    return s == null ? "" : s.trim().replaceAll("[^A-Za-z0-9._-]", "_");
  }

  @PluginMethod
  public void makePoster(PluginCall call) {
    try {
      File base = getContext().getExternalFilesDir(null);
      File dir = new File(base, "media").getCanonicalFile();
      File old = new File(base, "videos").getCanonicalFile();
      File f = new File(call.getString("path")).getCanonicalFile();
      if (!f.getPath().startsWith(dir.getPath() + File.separator) &&
          !f.getPath().startsWith(old.getPath() + File.separator)) { call.reject("Εκτός βιβλιοθήκης."); return; }
      File pf = new File(f.getPath() + ".jpg");
      if (!pf.exists()) {
        MediaMetadataRetriever r = new MediaMetadataRetriever();
        r.setDataSource(getContext(), android.net.Uri.fromFile(f));
        android.graphics.Bitmap bm = r.getFrameAtTime(1000000, MediaMetadataRetriever.OPTION_CLOSEST_SYNC);
        r.release();
        if (bm == null) { call.reject("Δεν υπάρχει καρέ."); return; }
        FileOutputStream po = new FileOutputStream(pf);
        bm.compress(android.graphics.Bitmap.CompressFormat.JPEG, 80, po);
        po.close();
      }
      JSObject o = new JSObject();
      o.put("poster", pf.getAbsolutePath());
      call.resolve(o);
    } catch (Exception e) { call.reject(e.getMessage()); }
  }

  @PluginMethod
  public void mediaDuration(PluginCall call) {
    new Thread(() -> {
      try {
        MediaMetadataRetriever mr = new MediaMetadataRetriever();
        mr.setDataSource(getContext(), Uri.fromFile(new File(call.getString("path"))));
        long d = Long.parseLong(mr.extractMetadata(MediaMetadataRetriever.METADATA_KEY_DURATION));
        mr.release();
        JSObject o = new JSObject();
        o.put("durationMs", d);
        call.resolve(o);
      } catch (Exception e) { call.reject(e.getMessage()); }
    }).start();
  }

  @PluginMethod
  public void pickCover(PluginCall call) {
    Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT);
    i.addCategory(Intent.CATEGORY_OPENABLE);
    i.setType("image/*");
    i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
    startActivityForResult(call, i, "pickResult");
  }

  @PluginMethod
  public void copyCover(PluginCall call) {
    new Thread(() -> {
      try {
        File base = getContext().getExternalFilesDir(null);
        File dir = new File(base, "media").getCanonicalFile();
        File old = new File(base, "videos").getCanonicalFile();
        File dest = new File(call.getString("dest")).getCanonicalFile();
        if (!dest.getPath().startsWith(dir.getPath() + File.separator) &&
            !dest.getPath().startsWith(old.getPath() + File.separator)) { call.reject("Εκτός βιβλιοθήκης."); return; }
        InputStream in = getContext().getContentResolver().openInputStream(Uri.parse(call.getString("uri")));
        FileOutputStream out = new FileOutputStream(dest);
        byte[] buf = new byte[65536];
        int n;
        while ((n = in.read(buf)) > 0) out.write(buf, 0, n);
        out.flush(); out.close(); in.close();
        JSObject o = new JSObject();
        o.put("path", dest.getAbsolutePath());
        call.resolve(o);
      } catch (Exception e) { call.reject(e.getMessage()); }
    }).start();
  }

  @PluginMethod
  public void hashFile(PluginCall call) {
    new Thread(() -> {
      try {
        File f = new File(call.getString("path"));
        MessageDigest md = MessageDigest.getInstance("SHA-256");
        InputStream in = new FileInputStream(f);
        byte[] buf = new byte[1024 * 1024];
        int n;
        while ((n = in.read(buf)) > 0) md.update(buf, 0, n);
        in.close();
        JSObject o = new JSObject();
        o.put("sha", hex(md.digest()));
        call.resolve(o);
      } catch (Exception e) { call.reject(e.getMessage() == null ? "missing" : e.getMessage()); }
    }).start();
  }

  @PluginMethod
  public void listFiles(PluginCall call) {
    JSArray out = new JSArray();
    File base = getContext().getExternalFilesDir(null);
    for (String d : new String[]{"media", "videos"}) {
      File dir = new File(base, d);
      if (dir.isDirectory()) walkFiles(dir, out);
    }
    JSObject o = new JSObject();
    o.put("files", out);
    call.resolve(o);
  }

  private void walkFiles(File dir, JSArray out) {
    File[] fs = dir.listFiles();
    if (fs == null) return;
    for (File f : fs) {
      if (f.isDirectory()) walkFiles(f, out);
      else out.put(f.getAbsolutePath());
    }
  }

  private static String hex(byte[] b) {
    StringBuilder s = new StringBuilder();
    for (byte x : b) s.append(String.format("%02x", x));
    return s.toString();
  }

    @PluginMethod
    public void fileOp(PluginCall call) {
        String op = call.getString("op", "");
        com.getcapacitor.JSArray list = call.getArray("list");
        java.io.File base = getContext().getExternalFilesDir(null);
        JSObject res = new JSObject();
        com.getcapacitor.JSArray done = new com.getcapacitor.JSArray();
        try {
            String bp = base.getCanonicalPath() + java.io.File.separator;
            for (int i = 0; i < list.length(); i++) {
                org.json.JSONObject o = list.getJSONObject(i);
                java.io.File from = new java.io.File(o.getString("from"));
                java.io.File to = new java.io.File(o.getString("to"));
                if (!from.getCanonicalPath().startsWith(bp) || !to.getCanonicalPath().startsWith(bp)) throw new Exception("Εκτός φακέλου εφαρμογής");
                if (op.equals("trash")) { if (!from.renameTo(to)) throw new Exception("Αποτυχία μετακίνησης στον κάδο"); }
                else if (op.equals("untrash")) { if (!to.renameTo(from)) throw new Exception("Αποτυχία επαναφοράς από τον κάδο"); }
                else if (op.equals("purge")) { to.delete(); }
                else throw new Exception("Άγνωστη λειτουργία");
                done.put(o);
            }
            res.put("done", done);
            call.resolve(res);
        } catch (Exception e) { call.reject(e.getMessage()); }
    }

    @PluginMethod
    public void readBytes(PluginCall call) {
        String path = call.getString("path");
        if (path == null) { call.reject("path required"); return; }
        try {
            java.io.File f = new java.io.File(path);
            if (!f.exists() || !f.isFile()) { call.reject("not a file"); return; }
            byte[] b = java.nio.file.Files.readAllBytes(f.toPath());
            JSObject ret = new JSObject();
            ret.put("data", android.util.Base64.encodeToString(b, android.util.Base64.NO_WRAP));
            call.resolve(ret);
        } catch (Exception e) { call.reject("read failed: " + e.getMessage()); }
    }

    @PluginMethod
    public void writeBytes(PluginCall call) {
        String path = call.getString("path");
        String data = call.getString("data");
        if (path == null || data == null) { call.reject("path/data required"); return; }
        try {
            java.io.File f = new java.io.File(path);
            java.io.File dir = f.getParentFile();
            if (dir == null || !dir.canWrite()) { call.reject("directory not writable"); return; }
            byte[] b = android.util.Base64.decode(data, android.util.Base64.NO_WRAP);
            java.io.File tmp = new java.io.File(dir, f.getName() + ".tmp");
            java.nio.file.Files.write(tmp.toPath(), b);
            if (!tmp.renameTo(f)) {
                java.nio.file.Files.move(tmp.toPath(), f.toPath(), java.nio.file.StandardCopyOption.REPLACE_EXISTING);
            }
            JSObject ret = new JSObject();
            ret.put("ok", true);
            ret.put("bytes", b.length);
            call.resolve(ret);
        } catch (Exception e) { call.reject("write failed: " + e.getMessage()); }
    }


    @PluginMethod
    public void bootPing(PluginCall call) {
        try {
            java.io.File f = new java.io.File(getContext().getFilesDir(), "boot.txt");
            java.nio.file.Files.write(f.toPath(), String.valueOf(System.currentTimeMillis()).getBytes());
            JSObject r = new JSObject(); r.put("ok", true); call.resolve(r);
        } catch (Exception e) { call.reject("bootPing failed: " + e.getMessage()); }
    }

    @PluginMethod
    public void crashReport(PluginCall call) {
        String text = call.getString("text");
        try {
            java.io.File f = new java.io.File(getContext().getFilesDir(), "crash.txt");
            java.nio.file.Files.write(f.toPath(), (text == null ? "unknown" : text).getBytes());
            JSObject r = new JSObject(); r.put("ok", true); call.resolve(r);
        } catch (Exception e) { call.reject("crashReport failed: " + e.getMessage()); }
    }

}
