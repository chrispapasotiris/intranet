# Changelog

## 1.0.0
Πρώτη δημόσια έκδοση. Τοπική, offline-first αποθήκη βίντεο/εικόνων/ήχων ανά δημιουργό και κατηγορία.
- Δύο κόσμοι (Βίντεο/Εικόνες, Μουσική) με ανεξάρτητες παλέτες και ξεχωριστά αποθετήρια.
- Μηχανή ήχου WebView HTMLAudio + seek/±10/ουρά/καρδούλες, ISO 226 αντιστάθμιση + WHO δόση με ειδοποίηση ορίου.
- Native MediaSession + MediaStyle ειδοποίηση: transport controls εκτός εφαρμογής, keep-alive με σβηστή οθόνη.
- Ασφάλεια: allowBackup=false, least-privilege άδειες, canonical path guards, SHA-256 verify σε import/export/move,
  κρυπτογραφημένο backup (PBKDF2 150k + AES-256-GCM), tombstones + snapshots + undo, store rollback.
- Ποιότητα: 82 δοκιμές (πυρήνας + συμπεριφοράς), fail-closed device smoke με boot marker, CI sha256-safe.
