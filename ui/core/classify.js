/* Αυτόματος διαχωρισμός video/image τη στιγμή της εισαγωγής.
 * Προτεραιότητα: mime, μετά επέκταση αρχείου. Άγνωστο → video (ασφαλές fallback). */
const IMG_EXT = ['jpg', 'jpeg', 'png', 'webp', 'gif', 'heic', 'heif', 'bmp', 'avif'];
const VID_EXT = ['mp4', 'mkv', 'webm', 'mov', 'm4v', 'avi', '3gp', 'ts'];
export function classify(mime, name) {
  const m0 = String(mime || '').toLowerCase();
  if (m0.startsWith('audio/')) return 'audio';
  const n0 = String(name || '').toLowerCase();
  if (/\.(mp3|m4a|flac|ogg|opus|wav|aac)$/.test(n0)) return 'audio';
  const m = String(mime || '').toLowerCase();
  if (m.startsWith('image/')) return 'image';
  if (m.startsWith('video/')) return 'video';
  const ext = String(name || '').split('.').pop().toLowerCase();
  if (IMG_EXT.includes(ext)) return 'image';
  if (VID_EXT.includes(ext)) return 'video';
  return 'video';
}
