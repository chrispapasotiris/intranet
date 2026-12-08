# Intranet — προδιαγραφή v1
Προσωπική αποθήκη βίντεο/εικόνων/συνδέσμων ανά δημιουργό και κατηγορία.
Κινητό πρώτα, όλα στη συσκευή, δίκτυο μόνο όσο διαρκεί ρητή ενέργεια.

## Σχήμα
creators:   {id, username, displayName, profileUrl, categoryId, createdAt, updatedAt, deleted}
items:      {id, kind: video|image|link, title, url, rawUrl, filePath, mime, sha256,
             durationMs, sizeBytes, creatorId, status, createdAt, updatedAt, deleted}
categories: {id, name, color, createdAt, updatedAt, deleted}

## Ταυτοποίηση
SHA-256 των bytes κατά τη μεταφορά, επαλήθευση και στον προορισμό.
Ίδιο hash → ερώτηση αντικατάσταση/διατήρηση. Ίδιο μέγεθος+διάρκεια με
διαφορετικό hash → διαφορετικό περιεχόμενο, μπαίνει κανονικά.

## Ορόσημα
M0 scaffold · M0.5 safe-area · M1 storage+backup · M2 import pipeline
M2.5 export πίσω · M3 media (εικόνες+βίντεο) · M4 link filtering · M5 consent+oEmbed
Downloader = φάση 2.
