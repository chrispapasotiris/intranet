# intranet-bridge v2 (Intranet -> rhythmos)

Τα δεδομένα μένουν στο Intranet. Ο rhythmos δεν αντιγράφει αρχεία, δεν γράφει στη βάση του
περιεχόμενο του Intranet, δεν ανοίγει δίκτυο. Παίζει με δανεικά read-only URIs.

## Σύνδεση
Authority: content://app.intranet.mobile.bridge
Permission: app.intranet.mobile.permission.BRIDGE (signature, ίδια υπογραφή APK).
Ανίχνευση: PackageManager.resolveContentProvider("app.intranet.mobile.bridge", 0) != null.
Αν λείπει, η ενότητα δεν εμφανίζεται καθόλου.
Ο χρήστης ενεργοποιεί: Συρτάρι -> Σύνδεση με ρυθμό -> Γέφυρα v2.
Χωρίς αυτό κάθε call γυρίζει {"error":"forbidden"}.

## Κλήσεις
ContentResolver.call(authority, method, null, Bundle με "json" = JSON args) -> Bundle με "json".
Πρώτα handshake -> {bridge:2, app, version, capabilities}. Αν bridge != 2, ακύρωση.

handshake    -                                             -> {bridge, app, version, capabilities}
categories   -                                             -> {categories:[{id,name,count}]}
artists      -                                             -> {artists:[{id,name,trackCount,durationMs}]}
videos       {source:"favorites"|"category"|"collection", id?, unseenOnly?, limit?} -> {items}
audio        {artistId?, favorites?, limit?}                -> {items}
item         {id}                                          -> {item}
report       {id, positionMs, completed}                   -> {ok:true} (γράφει μόνο το Intranet)
endSession   -                                             -> {ok:true} (ανάκληση grants)

limit <= 200 (default 50). Σφάλματα: forbidden, not_found, bad_request, internal.

## item
{id, kind:"video"|"audio", title, artist, artistId, category, categoryId, collections,
 durationMs, sizeBytes, seen, starred, mime,
 streamUri:"content://app.intranet.mobile.bridge/stream/<id>",
 artUri:"content://app.intranet.mobile.bridge/art/<id>"}
Ροή: openFileDescriptor(streamUri,"r") ή MediaItem.fromUri(streamUri). Seek υποστηρίζεται.
Ποτέ notes, ocrText, filePath, sha256.

## Ροές
1. Μετά τον κύκλο: videos{source, unseenOnly:true, limit:1} -> αναπαραγωγή -> report{completed:true}.
2. Μουσική: artists -> επιλογή καλλιτέχνη -> audio{artistId} -> ουρά από streamUris, art από artUri.

## Απαγορεύσεις στον πελάτη
Αντίγραφα αρχείων, disk cache περιεχομένου, εγγραφή metadata στη δική του βάση, δίκτυο.
Επιτρέπεται in-memory cache συνεδρίας και αποθήκευση μόνο της επιλογής χρήστη.

## Κύκλος ζωής
Grants ανά συνεδρία, λήξη 12h, endSession για άμεση ανάκληση.
SecurityException -> ίδια υπογραφή απαιτείται. Κενό αποτέλεσμα -> άδειο φίλτρο, όχι spinner.
