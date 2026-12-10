# Security

## Threat model
- Επιτιθέμενος με φυσική πρόσβαση σε κλειδωμένη συσκευή: τα media/DB προστατεύονται από το Android sandbox·
  το backup είναι κρυπτογραφημένο (Argon2id + AES-256-GCM) και δεν εξάγεται χωρίς κωδικό.
- Επιτιθέμενος στο δίκτυο: η εφαρμογή δεν ανοίγει sockets χωρίς ρητή συγκατάθεση· ο updater μιλά μόνο σε
  pinned GitHub hosts με redirect re-check κάθε hop· η λήψη επαληθεύεται με SHA-256 (API digest) ΚΑΙ ML-DSA-65.
- Κβαντικός επιτιθέμενος: AES-256/SHA-256 παραμένουν ασφαλή (Grover/BHT)· οι υπογραφές ενημέρωσης είναι
  ML-DSA-65 (FIPS 204)· το pairing χρησιμοποιεί ML-KEM-768 + X25519 hybrid.
- AI-υποβοηθούμενος επιτιθέμενος: memory-hard KDF, ψηλή εντροπία κωδικού, fail-closed gates,
  memory-safe Rust στον πυρήνα, pinned deps.

## Κλειδιά
- Android keystore: εκτός repo, μόνο ως CI secret· η απώλειά του απαιτεί μία απεγκατάσταση.
- ML-DSA signing key: εκτός repo (`intranet-pq-creds.json`, chmod 600), μόνο ως CI secret `PQ_SIGNING_KEY`.
- Δημόσιο verify key: committed (`ui/release-vk.json`) — δεν είναι μυστικό.

## Fail-closed
- Χωρίς checksum ή χωρίς έγκυρη ML-DSA υπογραφή → καμία εγκατάσταση.
- Χωρίς boot marker / με crash.txt → το smoke αποτυγχάνει.
- Κάθε έξοδος του updater (επιτυχία/σφάλμα/ακύρωση) κλείνει το δίκτυο.

## Αναφορά ευπαθειών
Άνοιξε private issue ή επικοινώνησε μέσω του προφίλ· μην δημοσιεύεις exploit πριν διορθωθεί.
