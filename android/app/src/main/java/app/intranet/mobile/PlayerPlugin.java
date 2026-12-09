package app.intranet.mobile;

import android.Manifest;
import android.content.ComponentName;
import android.net.Uri;
import android.os.Handler;
import android.os.Looper;
import androidx.core.content.ContextCompat;
import androidx.media3.common.AudioAttributes;
import androidx.media3.common.C;
import androidx.media3.common.MediaItem;
import androidx.media3.common.MediaMetadata;
import androidx.media3.common.PlaybackException;
import androidx.media3.common.Player;
import androidx.media3.exoplayer.ExoPlayer;
import androidx.media3.session.MediaController;
import androidx.media3.session.MediaSession;
import androidx.media3.session.SessionToken;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import com.google.common.util.concurrent.ListenableFuture;
import java.io.File;
import java.util.ArrayList;
import java.util.List;
import org.json.JSONObject;

@CapacitorPlugin(name = "Player", permissions = { @Permission(strings = { Manifest.permission.POST_NOTIFICATIONS }, alias = "notif") })
public class PlayerPlugin extends Plugin {
  private MediaController ctl;
  private ExoPlayer local;
  private MediaSession localSession;
  private final List<Runnable> pending = new ArrayList<>();
  private final Handler h = new Handler(Looper.getMainLooper());
  private boolean ticking = false;

  private interface Act { void run(Player p) throws Exception; }

  @Override
  public void load() {
    super.load();
    connect();
  }

  private void connect() {
    ContextCompat.getMainExecutor(getContext()).execute(() -> {
    ListenableFuture<MediaController> f = new MediaController.Builder(getContext(),
        new SessionToken(getContext(), new ComponentName(getContext(), PlaybackService.class))).buildAsync();
    f.addListener(() -> {
      try { ctl = f.get(); attach(ctl); flush(); }
      catch (Exception e) { fallback(); }
    }, ContextCompat.getMainExecutor(getContext()));
    h.postDelayed(() -> { if (ctl == null && local == null) fallback(); }, 3000);
    });
  }

  private void fallback() {
    if (ctl != null || local != null) return;
    local = new ExoPlayer.Builder(getContext()).build();
    local.setAudioAttributes(new AudioAttributes.Builder()
        .setUsage(C.USAGE_MEDIA).setContentType(C.AUDIO_CONTENT_TYPE_MUSIC).build(), true);
    local.setHandleAudioBecomingNoisy(true);
    localSession = new MediaSession.Builder(getContext(), local).build();
    attach(local);
    flush();
  }

  private Player player() { return ctl != null ? ctl : local; }

  private void flush() {
    List<Runnable> todo = new ArrayList<>(pending);
    pending.clear();
    for (Runnable r : todo) r.run();
  }

  private void attach(Player p) {
    p.addListener(new Player.Listener() {
      @Override public void onIsPlayingChanged(boolean playing) { push(); tick(playing); }
      @Override public void onMediaItemTransition(MediaItem item, int reason) { push(); }
      @Override public void onPositionDiscontinuity(Player.PositionInfo o, Player.PositionInfo n, int reason) { push(); }
      @Override public void onPlaybackStateChanged(int state) { push(); }
      @Override public void onPlayerError(PlaybackException error) {
        JSObject o = new JSObject();
        o.put("message", error.getMessage() == null ? ("PlaybackException code " + error.errorCode) : error.getMessage());
        notifyListeners("playerError", o);
      }
    });
    push();
  }

  private void tick(boolean on) {
    if (on && !ticking) {
      ticking = true;
      h.postDelayed(new Runnable() { @Override public void run() { push(); if (ticking) h.postDelayed(this, 500); } }, 500);
    }
    if (!on) ticking = false;
  }

  private void push() {
    Player c = player();
    if (c == null) return;
    JSObject o = new JSObject();
    o.put("playing", c.isPlaying());
    o.put("positionMs", c.getCurrentPosition());
    o.put("durationMs", Math.max(0, c.getDuration()));
    o.put("index", c.getCurrentMediaItemIndex());
    MediaItem it = c.getCurrentMediaItem();
    o.put("id", it == null ? "" : it.mediaId);
    o.put("shuffle", c.getShuffleModeEnabled());
    o.put("repeat", c.getRepeatMode());
    o.put("loaded", c.getCurrentTimeline().getWindowCount() > 0);
    notifyListeners("state", o);
  }

  private void with(PluginCall call, Act a) {
    Runnable r = () -> {
      Player p = player();
      if (p == null) { call.reject("Ο player δεν είναι έτοιμος."); return; }
      try { a.run(p); call.resolve(); }
      catch (Exception e) {
        JSObject o = new JSObject();
        o.put("message", String.valueOf(e.getMessage()));
        notifyListeners("playerError", o);
        call.reject(e.getMessage());
      }
    };
    if (player() != null) ContextCompat.getMainExecutor(getContext()).execute(r); else pending.add(r);
  }

  @PluginMethod
  public void play(PluginCall call) {
    JSArray items = call.getArray("items");
    int start = call.getInt("startIndex", 0);
    boolean shuf = call.getBoolean("shuffle", true);
    with(call, p -> {
      List<MediaItem> list = new ArrayList<>();
      for (int i = 0; i < items.length(); i++) {
        JSONObject o = items.getJSONObject(i);
        MediaMetadata.Builder mb = new MediaMetadata.Builder()
            .setTitle(o.optString("title", ""))
            .setArtist(o.optString("artist", ""))
            .setAlbumTitle(o.optString("album", ""));
        String cover = o.optString("cover", "");
        if (!cover.isEmpty()) mb.setArtworkUri(Uri.fromFile(new File(cover)));
        list.add(new MediaItem.Builder()
            .setUri(Uri.fromFile(new File(o.getString("path"))))
            .setMediaId(o.getString("id"))
            .setMediaMetadata(mb.build()).build());
      }
      p.setMediaItems(list, start, C.TIME_UNSET);
      p.setShuffleModeEnabled(shuf);
      p.prepare();
      p.play();
    });
  }

  @PluginMethod public void pause(PluginCall call) { with(call, Player::pause); }
  @PluginMethod public void resume(PluginCall call) { with(call, Player::play); }
  @PluginMethod public void next(PluginCall call) { with(call, Player::seekToNext); }
  @PluginMethod public void prev(PluginCall call) { with(call, Player::seekToPrevious); }
  @PluginMethod public void seekBy(PluginCall call) { long d = call.getLong("deltaMs", 0L); with(call, p -> p.seekTo(p.getCurrentPosition() + d)); }
  @PluginMethod public void seekTo(PluginCall call) { long pos = call.getLong("positionMs", 0L); with(call, p -> p.seekTo(pos)); }
  @PluginMethod public void seekHard(PluginCall call) {
    long pos = call.getLong("positionMs", 0L);
    with(call, p -> {
      int n = p.getMediaItemCount();
      int idx = p.getCurrentMediaItemIndex();
      if (n <= 0 || idx < 0) { p.seekTo(pos); return; }
      List<MediaItem> items = new ArrayList<>();
      for (int i = 0; i < n; i++) items.add(p.getMediaItemAt(i));
      p.setMediaItems(items, idx, pos);
      p.prepare();
      p.play();
    });
  }
  @PluginMethod public void setShuffle(PluginCall call) { boolean on = call.getBoolean("on", true); with(call, p -> p.setShuffleModeEnabled(on)); }
  @PluginMethod public void setRepeat(PluginCall call) { int m = call.getInt("mode", 0); with(call, p -> p.setRepeatMode(m)); }
  @PluginMethod public void setFocus(PluginCall call) {
    boolean on = call.getBoolean("on", true);
    with(call, p -> p.setAudioAttributes(new AudioAttributes.Builder()
        .setUsage(C.USAGE_MEDIA).setContentType(C.AUDIO_CONTENT_TYPE_MUSIC).build(), on));
  }
  @PluginMethod public void getState(PluginCall call) { with(call, p -> push()); }
  @PluginMethod public void getSessionId(PluginCall call) {
    with(call, p -> {
      JSObject o = new JSObject();
      int sid = 0;
      if (p instanceof androidx.media3.exoplayer.ExoPlayer) sid = ((androidx.media3.exoplayer.ExoPlayer) p).getAudioSessionId();
      else sid = PlaybackService.audioSessionId();
      o.put("sessionId", sid);
      call.resolve(o);
    });
  }

  @PluginMethod
  public void ensureNotif(PluginCall call) {
    if (getPermissionState("notif") == PermissionState.GRANTED) { call.resolve(); return; }
    requestPermissionForAlias("notif", call, "notifCb");
  }
  @PermissionCallback
  private void notifCb(PluginCall call) { call.resolve(); }
}
