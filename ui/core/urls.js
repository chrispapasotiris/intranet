/* Καθαρισμός συνδέσμων: allowlist για γνωστούς hosts, blocklist για άγνωστους,
 * τοπικό ξετύλιγμα wrappers. Ποτέ μαντεψιές σε άγνωστες παραμέτρους. */
const BLOCK = /^(utm_|hsa_|trk_|mc_|fbclid$|gclid$|dclid$|msclkid$|igshid$|igsh$|_ga$|_gl$|mkt_tok$|yclid$|ttclid$|twclid$|epik$|wbraid$|gbraid$|spm$|scm$|ref_src$|ref_url$)/;
const KEEP = {
  'youtube.com': ['v', 'list', 't', 'start', 'index'],
  'youtu.be': ['t', 'start'],
  'instagram.com': [],
  'tiktok.com': [],
  'x.com': [],
  'twitter.com': [],
  'reddit.com': [],
  'facebook.com': ['story_fbid', 'fbid', 'id', 'set'],
  'spotify.com': [],
  'amazon.com': []
};
const WRAP = { 'l.instagram.com': 'u', 'href.li': 'u', 'l.facebook.com': 'u', 'away.vk.com': 'to', 'steamcommunity.com': 'url' };
const SHORT = ['bit.ly', 't.co', 'amzn.to', 'vm.tiktok.com', 'redd.it', 'fb.watch', 'goo.gl', 'tinyurl.com'];

export function canonicalize(input) {
  const raw = String(input || '').trim();
  let u;
  try { u = new URL(raw); } catch { throw new Error('Μη έγκυρος σύνδεσμος.'); }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') throw new Error('Επιτρέπονται μόνο http/https.');
  u.username = ''; u.password = '';
  let host = u.hostname.toLowerCase().replace(/^(www\.|m\.)/, '');
  let hops = 0;
  while (hops++ < 3) {
    const wp = WRAP[host];
    let target = wp ? u.searchParams.get(wp) : null;
    if (!target && (host === 'google.com' || host === 'youtube.com') && u.pathname === '/url' || u.pathname === '/redirect')
      target = u.searchParams.get('q') || u.searchParams.get('url');
    if (!target) break;
    try { u = new URL(target); } catch { break; }
    if (u.protocol !== 'http:' && u.protocol !== 'https:') throw new Error('Επιτρέπονται μόνο http/https.');
    u.username = ''; u.password = '';
    host = u.hostname.toLowerCase().replace(/^(www\.|m\.)/, '');
  }
  const shortener = SHORT.includes(host);
  if (host === 'youtu.be') {
    const id = u.pathname.slice(1);
    const t = u.searchParams.get('t') || u.searchParams.get('start');
    u = new URL('https://youtube.com/watch?v=' + id + (t ? '&t=' + t : ''));
    host = 'youtube.com';
  }
  if (host === 'youtube.com' && /^\/(shorts|live)\//.test(u.pathname)) {
    const id = u.pathname.split('/')[2];
    const t = u.searchParams.get('t');
    u = new URL('https://youtube.com/watch?v=' + id + (t ? '&t=' + t : ''));
  }
  const keep = KEEP[host];
  const params = new URLSearchParams();
  if (keep) {
    for (const k of keep) if (u.searchParams.has(k)) params.set(k, u.searchParams.get(k));
    u.search = params.toString();
    u.hash = '';
  } else if (!shortener) {
    for (const [k, v] of [...u.searchParams]) if (!BLOCK.test(k)) params.set(k, v);
    u.search = params.toString();
    if (/^#(utm|xtor)/.test(u.hash)) u.hash = '';
  }
  if (host === 'amazon.com') {
    const m = u.pathname.match(/\/(?:dp|gp\/product)\/([A-Z0-9]{10})/i);
    if (m) u.pathname = '/dp/' + m[1];
  }
  u.hostname = host;
  const url = u.toString();
  return { url, raw, changed: url !== raw, shortener };
}
