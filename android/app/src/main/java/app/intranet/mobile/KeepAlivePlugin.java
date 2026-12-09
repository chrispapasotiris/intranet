package app.intranet.mobile;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.os.Build;
import android.os.IBinder;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "KeepAlive")
public class KeepAlivePlugin extends Plugin {
  public static class Svc extends Service {
    @Override
    public int onStartCommand(Intent i, int f, int id) {
      NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
      if (Build.VERSION.SDK_INT >= 26)
        nm.createNotificationChannel(new NotificationChannel("ka", "Αναπαραγωγή", NotificationManager.IMPORTANCE_LOW));
      Notification n = (Build.VERSION.SDK_INT >= 26 ? new Notification.Builder(this, "ka") : new Notification.Builder(this))
          .setSmallIcon(getApplicationInfo().icon)
          .setContentTitle("Intranet")
          .setContentText("Παίζει μουσική")
          .setOngoing(true).build();
      if (Build.VERSION.SDK_INT >= 29) startForeground(7, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK);
      else startForeground(7, n);
      return START_STICKY;
    }
    @Override public void onDestroy() { super.onDestroy(); }
    @Override public IBinder onBind(Intent i) { return null; }
  }

  @PluginMethod
  public void start(PluginCall call) {
    try {
      Context c = getContext();
      Intent i = new Intent(c, Svc.class);
      if (Build.VERSION.SDK_INT >= 26) c.startForegroundService(i); else c.startService(i);
      call.resolve();
    } catch (Exception e) { call.reject(e.getMessage()); }
  }

  @PluginMethod
  public void stop(PluginCall call) {
    try { getContext().stopService(new Intent(getContext(), Svc.class)); call.resolve(); }
    catch (Exception e) { call.reject(e.getMessage()); }
  }
}
