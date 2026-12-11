package app.intranet.mobile;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.NetworkInterface;
import java.net.ServerSocket;
import java.net.Socket;
import java.nio.charset.StandardCharsets;
import java.util.Collections;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicInteger;

/**
 * Minimal LAN sync server: bind ΜΟΝΟ σε private IPv4, token-gated path,
 * 8MB body cap, κάθε request πάει στο JS (που κάνει PQ crypto/merge) και
 * το JS απαντά μέσω respond(). Καμία εξάρτηση, κανένα cloud.
 */
@CapacitorPlugin(name = "SyncServer")
public class IntranetSyncServerPlugin extends Plugin {
    private ServerSocket server;
    private volatile boolean running = false;
    private volatile String token = "";
    private final Map<Integer, Socket> pending = new ConcurrentHashMap<>();
    private final AtomicInteger ids = new AtomicInteger();
    private final ExecutorService pool = Executors.newCachedThreadPool();

    private String lanIp() throws Exception {
        for (NetworkInterface ni : Collections.list(NetworkInterface.getNetworkInterfaces())) {
            if (!ni.isUp() || ni.isLoopback()) continue;
            for (InetAddress a : Collections.list(ni.getInetAddresses())) {
                if (a.isSiteLocalAddress() && a.getAddress().length == 4) return a.getHostAddress();
            }
        }
        throw new Exception("Δεν βρέθηκε private IPv4 (είσαι σε Wi-Fi;).");
    }
    private static String readLine(InputStream in) throws Exception {
        StringBuilder sb = new StringBuilder();
        int c;
        while ((c = in.read()) != -1) {
            if (c == '\n') break;
            if (c != '\r') sb.append((char) c);
        }
        return sb.toString();
    }
    private void reply(Socket s, int status, String body) throws Exception {
        byte[] b = body.getBytes(StandardCharsets.UTF_8);
        OutputStream out = s.getOutputStream();
        out.write(("HTTP/1.1 " + status + " X\r\nContent-Type: text/plain; charset=utf-8\r\nContent-Length: " + b.length + "\r\nConnection: close\r\n\r\n").getBytes(StandardCharsets.UTF_8));
        out.write(b);
        out.flush();
        s.close();
    }
    @PluginMethod
    public void start(final PluginCall call) {
        if (running) { call.reject("Ο server τρέχει ήδη."); return; }
        token = call.getString("token", "");
        if (token == null || token.length() < 16) { call.reject("Αδύναμο token."); return; }
        try {
            server = new ServerSocket();
            server.bind(new InetSocketAddress(InetAddress.getByName(lanIp()), call.getInt("port", 0)));
            running = true;
            final String prefix = "/intranet-sync/" + token + "/";
            acceptor = new Thread(() -> {
                while (running) {
                    try {
                        final Socket s = server.accept();
                        s.setSoTimeout(15000);
                        pool.submit(() -> {
                            try {
                                InputStream in = s.getInputStream();
                                String line = readLine(in);
                                String[] parts = line.split(" ");
                                if (parts.length < 2) { reply(s, 400, "bad request"); return; }
                                String method = parts[0], path = parts[1];
                                int len = 0;
                                String h;
                                while ((h = readLine(in)).length() > 0) {
                                    if (h.toLowerCase().startsWith("content-length:")) len = Integer.parseInt(h.substring(15).trim());
                                }
                                if (len > 8 * 1024 * 1024) { reply(s, 413, "too large"); return; }
                                byte[] body = new byte[len];
                                int off = 0;
                                while (off < len) { int n = in.read(body, off, len - off); if (n < 0) break; off += n; }
                                if (!path.startsWith(prefix)) { reply(s, 404, "unknown path"); return; }
                                int id = ids.incrementAndGet();
                                pending.put(id, s);
                                JSObject ev = new JSObject();
                                ev.put("id", id);
                                ev.put("method", method);
                                ev.put("path", path.substring(prefix.length()));
                                ev.put("body", new String(body, StandardCharsets.UTF_8));
                                notifyListeners("request", ev);
                            } catch (Exception e) {
                                try { reply(s, 500, "error"); } catch (Exception ignored) {}
                            }
                        });
                    } catch (Exception e) {
                        if (running) try { Thread.sleep(50); } catch (Exception ignored) {}
                    }
                }
            }, "intranet-sync-accept");
            acceptor.start();
            JSObject r = new JSObject();
            r.put("ip", lanIp());
            r.put("port", server.getLocalPort());
            call.resolve(r);
        } catch (Exception e) {
            running = false;
            call.reject(e.getMessage());
        }
    }
    private Thread acceptor;
    @PluginMethod
    public void respond(PluginCall call) {
        int id = call.getInt("id", -1);
        Socket s = pending.remove(id);
        if (s == null) { call.reject("Άγνωστο request id."); return; }
        try {
            reply(s, call.getInt("status", 200), call.getString("body", ""));
            call.resolve();
        } catch (Exception e) { call.reject(e.getMessage()); }
    }
    @PluginMethod
    public void stop(PluginCall call) {
        running = false;
        try { if (server != null) server.close(); } catch (Exception ignored) {}
        for (Socket s : pending.values()) try { s.close(); } catch (Exception ignored) {}
        pending.clear();
        call.resolve();
    }
    @PluginMethod
    public void info(PluginCall call) {
        JSObject r = new JSObject();
        r.put("running", running);
        try { r.put("ip", lanIp()); r.put("port", server == null ? 0 : server.getLocalPort()); } catch (Exception e) { r.put("ip", ""); r.put("port", 0); }
        call.resolve(r);
    }
}
