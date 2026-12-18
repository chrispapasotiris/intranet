# Changelog

## 1.3.2
- Οι επιφάνειες των στίχων ακολουθούν την παλέτα: υπογραφή χρωμάτων στο key του πάνελ,
  άμεσο re-theme στην αλλαγή καναλιού, δεύτερο stop του handle από το emissive.
- Καθόλου καρφωτό βυσσινί/μελάνι σε handle, hull, ίριδα, placeholder εξωφύλλου, affordance.
- Συγχρονισμός στίχων με τον πραγματικό χρόνο αναπαραγωγής· tap/Enter σε γραμμή = seek.
- Πληκτρολόγιο σε γραμμές/grip· prefers-reduced-motion παρακάμπτει λέιζερ/ηλεκτρισμό.

## 1.3.1
- Έλεγχος αποθετηρίου: ο συγχρονισμός στίχων διαβάζει τον πραγματικό χρόνο αναπαραγωγής (MUS_EL/positionMs)· tap/Enter σε γραμμή = seek.
- Το πάνελ στίχων δεν ξαναχτίζεται σε κάθε render (key guard)· το safe cushion των handles δεν κόβεται πια από overflow.
- Placeholder εξωφύλλου ανεξάρτητο από άλλα svg· επιτυχημένη εναλλακτική πηγή αποθηκεύεται πίσω στο store.
- Πληκτρολόγιο: role/tabindex/Enter/Space σε γραμμές και grip· prefers-reduced-motion παρακάμπτει λέιζερ και ηλεκτρική εκκένωση.
- Υγιεινή: rust build artifacts εκτός git, νεκρές οικογένειες CSS/app έξω, Literata OFL bundled + attribution.
- Release pipeline idempotent (create || upload --clobber + notes edit)· signed APK + SBOM + ML-DSA σε κάθε tag.

## 1.3.0
- Πάνελ στίχων ως όργανο: karaoke γέμισμα ενεργής γραμμής με τον πραγματικό χρόνο αναπαραγωγής,
  αυτόματο κεντράρισμα με σεβασμό στο manual scroll, tap σε γραμμή = seek.
- Minimize: λεπτό handle στο πάνελ (tap = minimize, drag-down = dismiss) και full-width gradient
  handle «lyrics» καρφωμένο πάνω στο mini bar· επαναφορά σαν συρτάρι από κάτω προς τα πάνω.
- Τρεις κινήσεις εισόδου: κάθετη σάρωση row-by-row, ίριδα-fabricator με ισόπλευρο οκτάγωνο
  άνοιγμα και προβολείς βάθους, cascade τριών εκτοξευόμενων λέιζερ με σκαλοπάτι αποκάλυψης.
- IonLaser γλώσσα ακτίνων· τριπλό tap = ηλεκτρική εκκένωση που σβήνει μόνη της.
- Γραμματοσειρά στίχων Literata (offline, ελληνικά + λατινικά, OFL).
- Το πίσω βελάκι τερματίζει πάντα το selection mode· το «Όλα» στο τρέχον scope.
- Εξώφυλλα: η μετεγκατάσταση δεν αντικαθιστά πραγματικά coverPath· αλυσίδα εναλλακτικών
  πηγών + σκόπιμο placeholder νότας αντί για σπασμένο εικονίδιο.
- Μόνιμο portrait (manifest + boot/resume lock)· το πάνελ δεν ξαναχτίζεται σε κάθε render.
- LAN sync από κουμπί topbar (κυκλικά βελάκια): hybrid PQ pairing (X25519 + ML-KEM-768),
  κρυπτογραφημένη μεταφορά, newest-wins merge με tombstones· ρητή συγκατάθεση και αυτόματη διακοπή δικτύου.
- Ουρά: drag-αναδιάταξη (insert όχι swap) με κράτημα στιγμής, χωρίς ορατές λαβές· η κύλιση διατηρείται.
  Η σειρά/δείκτης/shuffle/repeat αποθηκεύονται και επανέρχονται στο boot.
- Κάδος ανά τραγούδι: το αρχείο μετακινείται στον κάδο και γίνεται purge μετά το παράθυρο αναίρεσης·
  η αναίρεση επαναφέρει αρχείο και θέση στην ουρά.
- Minibar μόνο σε music mode· οριζόντιο swipe με γεωμετρικό dismiss (ακολουθεί το δάχτυλο, ελατήριο πίσω).
- Ενιαίο undo pill: dismiss με οριζόντιο swipe ή triple-tap με «πουφ» καπνού που σβήνει σε 1s.
- Boot στο τελευταίο επιλεγμένο world/tab/mode με τη δική του παλέτα (χωρίς εναλλαγή).
- Διόρθωση native crash KeepAlive (null session race στο play) και του wasm-init deprecation warning.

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
