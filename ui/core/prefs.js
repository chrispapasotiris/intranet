/* Προτιμήσεις συσκευής (όχι δεδομένα βιβλιοθήκης): αυτόματη αναπαραγωγή. */
const KEY = 'intranet.prefs.v1';
export const DEFAULTS = { autoplay: false, theme: 'dark', dailyLimit: 0, channels: null, autoBackup: null, bridge: null, musicChannels: null, music: { shuffleDefault: true, repeatDefault: 0, sleepDefault: 0, focusPause: true },
  listen: { sones: 4, eqOn: true, limit: 80, calib: 100, notifyOn: true, dose: 0, week: '' } };
export function loadPrefs() {
  try { return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; }
  catch { return { ...DEFAULTS }; }
}
export function savePrefs(patch) {
  const next = { ...DEFAULTS, ...loadPrefs(), ...patch };
  try { localStorage.setItem(KEY, JSON.stringify(next)); } catch {}
  return next;
}
