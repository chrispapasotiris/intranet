# Changelog

## 1.2.1
- Σωστή ροή ενημέρωσης: ο έλεγχος δείχνει spinner, ΟΧΙ μπάρα προόδου.
- «Είσαι ενημερωμένος» όταν δεν υπάρχει νεότερη έκδοση· καμία ψεύτικη εγκατάσταση.
- Νεότερη έκδοση → προσφορά με ρητή ερώτηση «Ενημέρωση τώρα;» πριν από κάθε λήψη.
- Σύγκριση semver (αποτροπή υποβάθμισης)· αυτόματο cut δικτύου σε κάθε έξοδο.

## 1.2.0
- Ενημέρωση από βελάκι στο topbar (όχι συρτάρι) με προσωρινή συγκατάθεση δικτύου.
- Αυτόματη διακοπή δικτύου μετά τη διαδικασία: native πύλη + WebView block + socket disconnect.
- Port του Orbit updater: native HTTP, redirect re-check, API digest, validateApk, PackageInstaller session.

## 1.1.0
- In-app updater με ML-DSA-65 υπογραφή των SHA256SUMS από το CI και επαλήθευση στη συσκευή.
- Rust crate: ML-KEM-768 + ML-DSA-65 + X25519 hybrid· wasm exports.
- Envelope v2 Argon2id ως προεπιλογή· legacy v1 open.

## 1.0.0
- Πρώτη δημόσια έκδοση: δύο κόσμοι, μηχανή ήχου, native media controls, ISO 226/WHO δόση.
- Ασφάλεια: allowBackup=false, path guards, SHA-256 verify, tombstones/snapshots/undo, store rollback.
- 82+ δοκιμές, fail-closed device smoke με boot marker, sha256-safe CI.
