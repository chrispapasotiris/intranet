package app.intranet.mobile;

import android.content.Intent;
import android.database.Cursor;
import android.net.Uri;
import android.provider.OpenableColumns;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "ShareIn")
public class ShareInPlugin extends Plugin {
  public static volatile Intent pending = null;

  @PluginMethod
  public void getShare(PluginCall call) {
    Intent i = pending;
    pending = null;
    JSObject o = new JSObject();
    JSArray texts = new JSArray();
    JSArray files = new JSArray();
    if (i != null) {
      String act = i.getAction();
      if (Intent.ACTION_SEND.equals(act) || Intent.ACTION_SEND_MULTIPLE.equals(act)) {
        String type = i.getType();
        if (type != null && type.startsWith("text/")) {
          if (i.getClipData() != null) {
            for (int k = 0; k < i.getClipData().getItemCount(); k++) {
              CharSequence t = i.getClipData().getItemAt(k).getText();
              if (t != null) texts.put(t.toString());
            }
          }
          String t = i.getStringExtra(Intent.EXTRA_TEXT);
          if (t != null) texts.put(t);
        } else {
          if (i.getClipData() != null) {
            for (int k = 0; k < i.getClipData().getItemCount(); k++)
              files.put(meta(i.getClipData().getItemAt(k).getUri()));
          } else if (i.getData() != null) files.put(meta(i.getData()));
        }
      }
    }
    o.put("texts", texts);
    o.put("files", files);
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
}
