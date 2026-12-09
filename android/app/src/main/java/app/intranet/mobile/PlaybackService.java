package app.intranet.mobile;

import androidx.media3.common.AudioAttributes;
import androidx.media3.common.C;
import androidx.media3.exoplayer.ExoPlayer;
import androidx.media3.session.MediaSession;
import androidx.media3.session.MediaSessionService;

public class PlaybackService extends MediaSessionService {
  private static volatile MediaSession session;

  @Override
  public void onCreate() {
    super.onCreate();
    ExoPlayer player = new ExoPlayer.Builder(this).build();
    player.setAudioAttributes(new AudioAttributes.Builder()
        .setUsage(C.USAGE_MEDIA).setContentType(C.AUDIO_CONTENT_TYPE_MUSIC).build(), true);
    player.setHandleAudioBecomingNoisy(true);
    session = new MediaSession.Builder(this, player).build();
  }

  @Override
  public MediaSession onGetSession(MediaSession.ControllerInfo controllerInfo) { return session; }

  public static int audioSessionId() {
    MediaSession s = session;
    if (s == null) return 0;
    androidx.media3.common.Player p = s.getPlayer();
    return p instanceof ExoPlayer ? ((ExoPlayer) p).getAudioSessionId() : 0;
  }

  public static void setFocusHandling(boolean on) {
    MediaSession s = session;
    if (s == null) return;
    AudioAttributes aa = new AudioAttributes.Builder()
        .setUsage(C.USAGE_MEDIA).setContentType(C.AUDIO_CONTENT_TYPE_MUSIC).build();
    s.getPlayer().setAudioAttributes(aa, on);
  }

  @Override
  public void onDestroy() {
    if (session != null) { session.getPlayer().release(); session.release(); session = null; }
    super.onDestroy();
  }
}
