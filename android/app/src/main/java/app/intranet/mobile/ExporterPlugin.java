package app.intranet.mobile;

import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import android.provider.DocumentsContract;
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
import java.io.InputStream;
import java.io.OutputStream;
import java.security.MessageDigest;
import org.json.JSONObject;

@CapacitorPlugin(name = "Exporter")
public class ExporterPlugin extends Plugin {

  @PluginMethod
  public void pickDest(PluginCall call) {
    Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT_TREE);
    i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_WRITE_URI_PERMISSION);
    startActivityForResult(call, i, "destResult");
  }

  @ActivityCallback
  public void destResult(PluginCall call, ActivityResult result) {
    if (call == null) return;
    if (result.getResultCode() != Activity.RESULT_OK || result.getData() == null || result.getData().getData() == null) {
      call.reject("Ακυρώθηκε."); return;
    }
    Uri t = result.getData().getData();
    JSObject o = new JSObject();
    o.put("treeUri", t.toString());
    o.put("name", DocumentsContract.getTreeDocumentId(t));
    call.resolve(o);
  }

  @PluginMethod
  public void exportFiles(PluginCall call) {
    String treeS = call.getString("treeUri");
    JSArray files = call.getArray("files");
    new Thread(() -> {
      JSArray done = new JSArray();
      try {
        Uri tree = Uri.parse(treeS);
        Uri parent = DocumentsContract.buildDocumentUriUsingTree(tree, DocumentsContract.getTreeDocumentId(tree));
        File base = getContext().getExternalFilesDir(null);
        File libDir = new File(base, "media").getCanonicalFile();
        File oldDir = new File(base, "videos").getCanonicalFile();
        int total = files.length();
        byte[] buf = new byte[1024 * 1024];
        for (int idx = 0; idx < total; idx++) {
          JSONObject f = files.getJSONObject(idx);
          File src = new File(f.getString("path")).getCanonicalFile();
          boolean okDir = src.getPath().startsWith(libDir.getPath() + File.separator)
                       || src.getPath().startsWith(oldDir.getPath() + File.separator);
          if (!okDir) throw new Exception("Εκτός βιβλιοθήκης: " + f.optString("name"));
          String name = f.optString("name", "file" + idx);
          String mime = mimeFor(name, f.optString("mime", ""));
          Uri dest = DocumentsContract.createDocument(getContext().getContentResolver(), parent, mime, name);
          if (dest == null) throw new Exception("Αποτυχία δημιουργίας: " + name);
          MessageDigest md = MessageDigest.getInstance("SHA-256");
          long size = 0, expected = src.length();
          InputStream in = new FileInputStream(src);
          OutputStream out = getContext().getContentResolver().openOutputStream(dest);
          int n;
          while ((n = in.read(buf)) > 0) {
            md.update(buf, 0, n); out.write(buf, 0, n); size += n;
            JSObject p = new JSObject();
            p.put("index", idx); p.put("total", total); p.put("name", name);
            p.put("done", size); p.put("expected", expected);
            p.put("percent", expected > 0 ? (int) (size * 100 / expected) : 0);
            notifyListeners("progress", p);
          }
          out.flush(); out.close(); in.close();
          String sha = hex(md.digest());
          MessageDigest md2 = MessageDigest.getInstance("SHA-256");
          InputStream vi = getContext().getContentResolver().openInputStream(dest);
          while ((n = vi.read(buf)) > 0) md2.update(buf, 0, n);
          vi.close();
          if (!hex(md2.digest()).equals(sha)) {
            DocumentsContract.deleteDocument(getContext().getContentResolver(), dest);
            throw new Exception("Αποτυχία επαλήθευσης: " + name);
          }
          String want = f.optString("sha256", "");
          if (!want.isEmpty() && !want.equals(sha)) {
            DocumentsContract.deleteDocument(getContext().getContentResolver(), dest);
            throw new Exception("Ασυμφωνία hash πηγής: " + name);
          }
          JSObject o = new JSObject();
          o.put("name", name); o.put("destUri", dest.toString());
          o.put("size", size); o.put("sha256", sha);
          done.put(o);
        }
        JSObject res = new JSObject();
        res.put("files", done);
        call.resolve(res);
      } catch (Exception e) {
        call.reject(e.getMessage() == null ? "Σφάλμα εξαγωγής" : e.getMessage());
      }
    }).start();
  }

  private static String mimeFor(String name, String hint) {
    if (hint != null && !hint.isEmpty()) return hint;
    String n = name.toLowerCase();
    if (n.endsWith(".jpg") || n.endsWith(".jpeg")) return "image/jpeg";
    if (n.endsWith(".png")) return "image/png";
    if (n.endsWith(".webp")) return "image/webp";
    if (n.endsWith(".gif")) return "image/gif";
    if (n.endsWith(".heic")) return "image/heic";
    if (n.endsWith(".webm")) return "video/webm";
    if (n.endsWith(".mkv")) return "video/x-matroska";
    if (n.endsWith(".mov")) return "video/quicktime";
    return "video/mp4";
  }

  private static String hex(byte[] b) {
    StringBuilder s = new StringBuilder();
    for (byte x : b) s.append(String.format("%02x", x));
    return s.toString();
  }
}
