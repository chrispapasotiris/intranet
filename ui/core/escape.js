/* Single escape helper: κάθε remote/μη-έμπιστο string που μπαίνει σε innerHTML. */
export const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
