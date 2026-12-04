# AIO kauft

Gemeinsamer Einkaufszettel als Web-App (PWA) – live abgeglichen zwischen allen Handys im Haushalt.

**App:** https://walterhansi.github.io/aio-kauft/

## Bedienung in Kürze
- **Eintragen:** unten tippen (mehrere mit Komma: „Milch, 2 kg Äpfel, Brot“) oder 🎤 antippen und sprechen
- **Antippen = abhaken**, nochmal antippen = zurückholen
- **Lang drücken = bearbeiten** (Menge, Einheit, Notiz, Kategorie, Liste, „gab's nicht“, 🏷️ Angebot, löschen); am PC Rechtsklick
- **🛒 Ich geh einkaufen → ✓ Einkauf fertig:** die anderen sehen, dass du einkaufst; Bildschirm bleibt an; am Ende verschwinden die erledigten
- **Familie einladen:** ☰ → Jemanden einladen (QR-Code oder Link per WhatsApp) – kein Konto, kein Passwort
- **Aus WhatsApp:** Nachricht teilen → „AIO kauft“ (bei installierter App)
- Funktioniert offline weiter, abgeglichen wird automatisch, sobald wieder Netz da ist

## Aufbau
| Teil | Datei | läuft |
|---|---|---|
| App | `index.html`, `styles.css`, `app.js`, `kategorien.js`, `sw.js`, `manifest.json` | GitHub Pages |
| Cloud-Teil (Live-Abgleich) | `cloud/worker.js` – Cloudflare Worker + Durable Object (ein Objekt je Haushalt, WebSocket) | `https://aio-kauft.alfred-oder.workers.dev` (Gratis-Tarif) |
| QR-Code | `qrcode.js` – QR Code Generator von Kazuhiko Arase (MIT-Lizenz) | |

Daten: Jeder Haushalt hat eine zufällige ID und einen Einladungscode; jedes Gerät bekommt beim Beitritt einen eigenen geheimen Schlüssel.
Änderungen werden je Eigenschaft abgeglichen (gleichzeitige Änderungen an verschiedenen Feldern gehen nicht verloren).
Gelöschtes wird nach 30 Tagen endgültig entfernt.

## Pflege
- App ändern: Dateien bearbeiten, in `sw.js` die `VERSION` hochzählen, committen und pushen – die Handys holen die neue Version still beim nächsten Öffnen.
- Cloud-Teil ändern: im Ordner `cloud` `npx wrangler@4 deploy`.
- Lokal testen: `npx wrangler@4 dev --port 8787` im Ordner `cloud`, dazu die App über `http://localhost:…` öffnen (sie nimmt dann automatisch den lokalen Cloud-Teil).

Anforderungen im Detail: [ANFORDERUNGEN.md](ANFORDERUNGEN.md)
