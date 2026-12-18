package app.intranet.mobile;

import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.os.Build;
import android.os.IBinder;
import android.support.v4.media.MediaMetadataCompat;
import android.support.v4.media.session.MediaSessionCompat;
import android.support.v4.media.session.PlaybackStateCompat;
import androidx.core.app.NotificationCompat;
import androidx.media.app.NotificationCompat.MediaStyle;
import androidx.media.session.MediaButtonReceiver;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "KeepAlive")
public class KeepAlivePlugin extends Plugin {
    private long kaDurMs = 0L;
    private long kaPosMs = 0L;

  static KeepAlivePlugin pluginRef;
  @Override public void load() { pluginRef = this; }

  public static class Svc extends Service {
    public static Svc instance;
    public MediaSessionCompat session;
    @Override public void onCreate() {
      super.onCreate();
      instance = this;
      session = new MediaSessionCompat(this, "intranet");
      if (session != null) session.setCallback(new MediaSessionCompat.Callback() {
        @Override public void onPlay() { emit("play", 0); }
        @Override public void onPause() { emit("pause", 0); }
        @Override public void onSkipToNext() { emit("next", 0); }
        @Override public void onSkipToPrevious() { emit("prev", 0); }
        @Override public void onSeekTo(long pos) { emit("seek", pos); }
        @Override public void onStop() { emit("stop", 0); }
      });
      if (session != null) session.setActive(true);
      NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
      if (Build.VERSION.SDK_INT >= 26) nm.createNotificationChannel(new NotificationChannel("ka", "Αναπαραγωγή", NotificationManager.IMPORTANCE_LOW));
      if (Build.VERSION.SDK_INT >= 29) startForeground(7, base("Intranet", "").build(), ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK);
      else startForeground(7, base("Intranet", "").build());
    }
    void emit(String action, long pos) {
      KeepAlivePlugin p = pluginRef;
      if (p == null) return;
      JSObject o = new JSObject();
      o.put("action", action); o.put("positionMs", pos);
      p.notifyListeners("remote", o);
    }
    NotificationCompat.Builder base(String title, String artist) {
      Intent content = new Intent(this, MainActivity.class);
      PendingIntent pi = PendingIntent.getActivity(this, 0, content, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
      return new NotificationCompat.Builder(this, "ka")
          .setSmallIcon(getApplicationInfo().icon)
          .setContentTitle(title).setContentText(artist)
          .setContentIntent(pi)
          .setVisibility(NotificationCompat.VISIBILITY_PUBLIC);
    }
    public void update(boolean playing, long pos, long dur, String title, String artist, String cover) {
      if (session != null) session.setPlaybackState(new PlaybackStateCompat.Builder()
          .setActions(PlaybackStateCompat.ACTION_PLAY | PlaybackStateCompat.ACTION_PAUSE | PlaybackStateCompat.ACTION_PLAY_PAUSE
              | PlaybackStateCompat.ACTION_SKIP_TO_NEXT | PlaybackStateCompat.ACTION_SKIP_TO_PREVIOUS
              | PlaybackStateCompat.ACTION_SEEK_TO | PlaybackStateCompat.ACTION_STOP)
          .setState(playing ? PlaybackStateCompat.STATE_PLAYING : PlaybackStateCompat.STATE_PAUSED, pos, 1f).build());
      MediaMetadataCompat.Builder md = new MediaMetadataCompat.Builder()
          .putString(MediaMetadataCompat.METADATA_KEY_TITLE, title == null ? "" : title)
          .putString(MediaMetadataCompat.METADATA_KEY_ARTIST, artist == null ? "" : artist)
          .putLong(MediaMetadataCompat.METADATA_KEY_DURATION, dur);
      if (cover != null && !cover.isEmpty()) {
        try { Bitmap b = BitmapFactory.decodeFile(cover); if (b != null) md.putBitmap(MediaMetadataCompat.METADATA_KEY_ALBUM_ART, b); } catch (Exception ignored) {}
      }
      if (session != null) session.setMetadata(md.build());
      NotificationCompat.Builder nb = base(title == null ? "Intranet" : title, artist == null ? "" : artist)
          .setOngoing(playing)
          .addAction(new NotificationCompat.Action(android.R.drawable.ic_media_previous, "Πίσω",
              MediaButtonReceiver.buildMediaButtonPendingIntent(this, PlaybackStateCompat.ACTION_SKIP_TO_PREVIOUS)))
          .addAction(new NotificationCompat.Action(playing ? android.R.drawable.ic_media_pause : android.R.drawable.ic_media_play,
              playing ? "Παύση" : "Αναπαραγωγή",
              MediaButtonReceiver.buildMediaButtonPendingIntent(this, PlaybackStateCompat.ACTION_PLAY_PAUSE)))
          .addAction(new NotificationCompat.Action(android.R.drawable.ic_media_next, "Επόμενο",
              MediaButtonReceiver.buildMediaButtonPendingIntent(this, PlaybackStateCompat.ACTION_SKIP_TO_NEXT)))
          .setStyle(new MediaStyle().setMediaSession(session.getSessionToken()).setShowActionsInCompactView(0, 1, 2));
      if (Build.VERSION.SDK_INT >= 29) startForeground(7, nb.build(), ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK);
      else startForeground(7, nb.build());
    }
    @Override public int onStartCommand(Intent i, int f, int id) {
      if (i != null) MediaButtonReceiver.handleIntent(session, i);
      return START_STICKY;
    }
    @Override public void onDestroy() {
      if (session != null) { if (session != null) session.setActive(false); session.release(); }
      instance = null;
      super.onDestroy();
    }
    @Override public IBinder onBind(Intent i) { return null; }
  }

  @PluginMethod public void start(PluginCall call) {
    Context c = getContext();
    Intent i = new Intent(c, Svc.class);
    if (Build.VERSION.SDK_INT >= 26) c.startForegroundService(i); else c.startService(i);
    call.resolve();
  }
  @PluginMethod public void update(PluginCall call) {
        kaDurMs = call.getData().optLong("durationMs", 0L);
        kaPosMs = call.getData().optLong("positionMs", 0L);

    Svc s = Svc.instance;
    if (s != null) s.update(call.getBoolean("playing", false), call.getLong("positionMs", 0L),
        call.getLong("durationMs", 0L), call.getString("title", ""), call.getString("artist", ""), call.getString("cover", ""));
    call.resolve();
  }
  @PluginMethod public void bootOk(PluginCall call) {
    try {
      java.io.PrintWriter pw = new java.io.PrintWriter(new java.io.File(getContext().getFilesDir(), "boot.txt"));
      pw.print(System.currentTimeMillis() + " items=" + call.getInt("items", 0));
      pw.close();
    } catch (Exception ignored) {}
    call.resolve();
  }
  @PluginMethod public void stop(PluginCall call) {
    getContext().stopService(new Intent(getContext(), Svc.class));
    call.resolve();
  }
}
