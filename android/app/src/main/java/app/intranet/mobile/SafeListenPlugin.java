package app.intranet.mobile;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.content.Context;
import android.media.AudioDeviceInfo;
import android.media.AudioManager;
import android.media.audiofx.Equalizer;
import android.media.audiofx.LoudnessEnhancer;
import android.os.Build;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import org.json.JSONObject;

@CapacitorPlugin(name = "SafeListen")
public class SafeListenPlugin extends Plugin {
  private Equalizer eq;
  private LoudnessEnhancer le;
  private int sessionId = -1;

  @PluginMethod
  public void applyLoudness(PluginCall call) {
    try {
      int sid = call.getInt("sessionId", 0);
      int gainMb = call.getInt("gainMb", 0);
      boolean eqOn = call.getBoolean("eqOn", false);
      JSArray bands = call.getArray("bands");
      if (sid <= 0) { call.reject("Χωρίς audio session."); return; }
      if (sid != sessionId) { release(); sessionId = sid; }
      if (le == null) { le = new LoudnessEnhancer(sid); }
      le.setTargetGain(gainMb);
      le.setEnabled(true);
      if (eqOn && bands != null && bands.length() > 0) {
        if (eq == null) eq = new Equalizer(0, sid);
        short n = eq.getNumberOfBands();
        for (short b = 0; b < n; b++) {
          int center = eq.getCenterFreq(b) / 1000;
          int best = 0, bestd = Integer.MAX_VALUE;
          for (int i = 0; i < bands.length(); i++) {
            JSONObject o = bands.getJSONObject(i);
            int d = Math.abs(o.optInt("freqHz", 0) - center);
            if (d < bestd) { bestd = d; best = o.optInt("gainMb", 0); }
          }
          short lvl = (short) Math.max(eq.getBandLevelRange()[0], Math.min(eq.getBandLevelRange()[1], best));
          eq.setBandLevel(b, lvl);
        }
        eq.setEnabled(true);
      } else if (eq != null) eq.setEnabled(false);
      call.resolve();
    } catch (Exception e) { call.reject(e.getMessage()); }
  }

  private void release() {
    if (eq != null) { eq.release(); eq = null; }
    if (le != null) { le.release(); le = null; }
  }

  @PluginMethod
  public void getListenState(PluginCall call) {
    AudioManager am = (AudioManager) getContext().getSystemService(Context.AUDIO_SERVICE);
    JSObject o = new JSObject();
    boolean hp = false;
    for (AudioDeviceInfo d : am.getDevices(AudioManager.GET_DEVICES_OUTPUTS)) {
      int t = d.getType();
      if (t == AudioDeviceInfo.TYPE_WIRED_HEADPHONES || t == AudioDeviceInfo.TYPE_WIRED_HEADSET
          || t == AudioDeviceInfo.TYPE_BLUETOOTH_A2DP || t == AudioDeviceInfo.TYPE_USB_HEADSET
          || t == AudioDeviceInfo.TYPE_BLE_HEADSET) hp = true;
    }
    int idx = am.getStreamVolume(AudioManager.STREAM_MUSIC);
    int max = am.getStreamMaxVolume(AudioManager.STREAM_MUSIC);
    double db;
    if (Build.VERSION.SDK_INT >= 30) {
      db = am.getStreamVolumeDb(AudioManager.STREAM_MUSIC, idx,
          hp ? AudioDeviceInfo.TYPE_WIRED_HEADPHONES : AudioDeviceInfo.TYPE_BUILTIN_SPEAKER);
    } else {
      db = 20 * Math.log10(Math.max(0.001, (double) idx / Math.max(1, max)));
    }
    o.put("headphones", hp);
    o.put("volumeDb", db);
    o.put("idx", idx);
    o.put("max", max);
    call.resolve(o);
  }

  @PluginMethod
  public void notifyUnsafe(PluginCall call) {
    try {
      NotificationManager nm = (NotificationManager) getContext().getSystemService(Context.NOTIFICATION_SERVICE);
      if (Build.VERSION.SDK_INT >= 26) {
        NotificationChannel ch = new NotificationChannel("safelisten", "Ασφαλής ακρόαση", NotificationManager.IMPORTANCE_HIGH);
        nm.createNotificationChannel(ch);
      }
      Notification.Builder b = Build.VERSION.SDK_INT >= 26
          ? new Notification.Builder(getContext(), "safelisten")
          : new Notification.Builder(getContext());
      b.setSmallIcon(getContext().getApplicationInfo().icon)
          .setContentTitle(call.getString("title", "Ασφαλής ακρόαση"))
          .setContentText(call.getString("text", ""))
          .setAutoCancel(true);
      nm.notify(42, b.build());
      call.resolve();
    } catch (Exception e) { call.reject(e.getMessage()); }
  }

  @PluginMethod
  public void sessionId(PluginCall call) {
    JSObject o = new JSObject();
    o.put("sessionId", sessionId);
    call.resolve(o);
  }
}
