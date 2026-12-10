# Intranet

Προσωπική, **offline-first** αποθήκη βίντεο / εικόνων / ήχων / συνδέσμων ανά δημιουργό και κατηγορία.
Δίκτυο **μόνο με ρητή συγκατάθεση ανά ενέργεια** — και κόβεται αυτόματα μόλις η ενέργεια τελειώσει.

## Χαρακτηριστικά
- Δύο κόσμοι: **Βίντεο/Εικόνες** και **Μουσική**, με ανεξάρτητες παλέτες και αποθετήρια.
- Μηχανή ήχου: ουρά, seek/±10, καρδούλες, ISO 226 αντιστάθμιση + WHO δόση με ειδοποίηση ορίου.
- Native **MediaSession + MediaStyle** ειδοποίηση: transport controls εκτός εφαρμογής, keep-alive με σβηστή οθόνη.
- Backup: κρυπτογραφημένο envelope **v2 (Argon2id + AES-256-GCM)**· τα παλιά v1 ανοίγουν ακόμα.
- Διαγραφές = tombstones + snapshots + undo· store rollback· SHA-256 verify σε import/export/move.
- **In-app ενημέρωση** από βελάκι στο topbar: συγκατάθεση για προσωρινή πρόσβαση → έλεγχος →
  επαλήθευση **ML-DSA-65** των SHA256SUMS → ρητή επιβεβαίωση → λήψη με live μπάρα → εγκατάσταση →
  **αυτόματη διακοπή δικτύου** (native πύλη + WebView block + socket disconnect).

## Post-quantum
- Συμμετρικά: AES-256-GCM (128-bit effective υπό Grover) + Argon2id (memory-hard brute-force).
- Ρίζα εμπιστοσύνης ενημερώσεων: **ML-DSA-65 (FIPS 204)** υπογραφή των SHA256SUMS από το CI·
  επαλήθευση στη συσκευή με committed δημόσιο κλειδί (`ui/release-vk.json`) πριν από κάθε εγκατάσταση.
- Διαθέσιμο στο crate: **ML-KEM-768 (FIPS 203)** + X25519 hybrid combiner για LAN-sync pairing.

## Αρχιτεκτονική
- `ui/core/*` — καθαρή λογική, χωρίς DOM/δίκτυο/storage· δοκιμάζεται σε Node.
- `rust/intranet-core` — verify / envelope v1+v2 / merge / net / pq· ίδιο κώδικας σε wasm (συσκευή) και native (CI/υπολογιστής).
- Native plugins (Java): importer/exporter, OCR, media session, updater με fail-closed ελέγχους.

## Ανάπτυξη και έλεγχοι
npm test        # δοκιμές πυρήνα + συμπεριφοράς (jsdom + wasm)
npm run apk     # debug APK
npm run phone   # εγκατάσταση από πάνω (ΔΕΝ σβήνει δεδομένα) + fail-closed smoke
cargo test --manifest-path rust/intranet-core/Cargo.toml

## Releases
Κάθε tag `v*` παράγει αυτόματα **signed APK + SHA256SUMS + SHA256SUMS.mldsa** στο GitHub Release.
Η εγκατάσταση από release υπογραφή απαιτεί **μία** απεγκατάσταση της debug έκδοσης (backup πρώτα).

## Άδεια
**PolyForm Noncommercial 1.0.0** — δωρεάν, με τροποποίηση, χωρίς εμπορική εκμετάλλευση.
