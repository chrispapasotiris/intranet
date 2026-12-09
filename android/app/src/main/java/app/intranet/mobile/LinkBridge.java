package app.intranet.mobile;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "LinkBridge")
public class LinkBridge extends Plugin {
  public static volatile String pendingId = null;

  @PluginMethod
  public void getDeepLink(PluginCall call) {
    String id = pendingId;
    pendingId = null;
    JSObject o = new JSObject();
    o.put("id", id == null ? "" : id);
    call.resolve(o);
  }
}
