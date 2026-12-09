# Ασφάλεια

Τοπική εφαρμογή χωρίς λογαριασμούς, cloud ή telemetry. Τα δεδομένα μένουν στη συσκευή.

- **Backup:** προαιρετικά κρυπτογραφημένο (AES-256-GCM, PBKDF2).
- **Exported Android surfaces:** MainActivity μόνο για SEND/VIEW (share-inbound, deep links). Κανένας exported ContentProvider.
- **Plugin εισαγωγής/εξαγωγής:** έλεγχος canonical paths εντός του app-specific external dir.
- **Ενημέρωση αναφορών:** issue στο repo, χωρίς αποδεικτικό εκμετάλλευσης.

Αυτή η εφαρμογή είναι προσωπικό εργαλείο· χρησιμοποιείται «ως έχει».
