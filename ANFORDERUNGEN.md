# AIO kauft – Anforderungen (Stand 04.12.2026)

Leitlinie: **Einfachheit, klare Bedienerführung, Übersichtlichkeit, Idiotensicherheit** gehen vor Funktionsfülle.

## Grundform
- App-Name: **AIO kauft** (verkürzt von „aio kauft ein“)
- Web-App / PWA, installierbar am Redmi Note 14 Pro (Android), auch am PC nutzbar
- Hosting: GitHub Pages, Repo **walterhansi/aio-kauft** (öffentlich) → walterhansi.github.io/aio-kauft
- Alfred trägt nichts bei: Repo, Pages und Cloud-Teil legt Claude selbst an (gh und wrangler sind angemeldet)
- Region: **Bayern/Deutschland**

## Aussehen
- **Immer dunkel, basementBOX-Farbwelt**: Hintergrund #131419, Flächen #1d1f27 / #262935 / #303443, Linien #343848,
  Text #f2f3f6, gedämpft #a9aebb / #737a8a, Hauptfarbe Orange #f9a73b, Akzent Türkis #00b5a6, Grün #247d4d (Schrift #4fd08a), Rot #cc2d3f, Blau #124f92
- **Icon**: oranger Einkaufswagen auf dunklem, abgerundetem Grund, türkise Bodenlinie (wie das basementBOX-Kettlebell-Icon)
- **Große Schrift** als Standard, große Tippflächen; Einstellung Normal / Groß / Sehr groß
- Am PC: mittig, schmale Spalte; Eingabe auch mit Enter
- Texte Hochdeutsch **mit bairischem Einschlag** (z. B. „Servus“ bei der Begrüßung, „Bassd!“ bei „Einkauf fertig“), aber immer verständlich

## Nutzer, Haushalt, Abgleich
- Alfred + Familie/Partner; **ein Haushalts-Link** verbindet ein Gerät mit allen Listen (geheimer Code, kein Konto/Passwort)
- Einladen: „Jemanden einladen“ zeigt **QR-Code** + Knopf „Link per WhatsApp schicken“ (nur WhatsApp, öffnet WhatsApp mit fertigem Text + Link); Partner öffnet den Link, gibt seinen Namen ein, fertig
- **„Neuen Einladungslink erzeugen“**: alter Link wird ungültig, bisherige Geräte bleiben; **Geräte-Liste** mit Namen, einzeln entfernbar
- Jedes Gerät hat einen Namen; wer etwas hinzugefügt/abgehakt hat, steht klein dabei
- **Live-Abgleich** über Cloudflare (Worker + Durable Object, WebSocket, Gratis-Tarif, Konto walterhansi)
- **Offline weiterarbeiten**, Änderungen werden automatisch nachgeschickt
- Datensicherung: Cloud + jedes Gerät reicht, kein Export

## Hinweise / Live-Nachschieben
- Hinweise nur in der App, kein Push
- Neuer Eintrag von jemand anderem: **gelber „NEU“-Punkt + kurzer Hinweis oben + kurze Vibration**
- Oben nur **„zuletzt geändert 14:32 von Maria“** der Liste, keine Uhrzeiten bei den Einträgen
- **Ein Umschaltknopf oben: „🛒 Ich geh einkaufen“ → „✓ Einkauf fertig“**
  - Andere sehen „Alfred kauft gerade ein (Einkauf)“; endet mit „fertig“ oder automatisch nach 2 Stunden
  - Einkaufsmodus: Bildschirm bleibt wach (Wake Lock), Eingabezeile kleiner, mehr Platz für die Liste
  - „Einkauf fertig“: abgehakte Einträge verschwinden (mit Rückgängig), die anderen sehen „Alfred hat eingekauft (12 Artikel)“

## Listen
- Start: eine Liste **„Einkauf“**, Kategorien fertig vorbelegt
- Mehrere Listen, jede mit **Farbe und Symbol**
- **Reiter oben** mit Symbol + Anzahl offener Einträge, seitlich wischbar, am Ende „+“ für neue Liste
- Beim Öffnen: zuletzt benutzte Liste
- Liste löschen: Nachfrage + Rückgängig

## Einträge
- Felder: Name, **Menge + Einheit**, **Notiz**, Kategorie
- Zeile: **Menge vorne fett** („2 kg Äpfel“), **Notiz klein grau darunter**
- **Textliste**, gruppiert **nach Kategorie** in Ladenreihenfolge; Kategorie-Überschriften mit Symbol (🥦 Obst & Gemüse, 🥛 Milchprodukte …)
- Reihenfolge der Kategorien in den Einstellungen änderbar (gilt für alle Listen)
- Kategorie **automatisch** (Wörterbuch Hochdeutsch + bairisch: Kartoffeln/Erdäpfel, Semmel/Brötchen, Brezn, Topfen/Quark, Schwammerl, Leberkäs, Weißwürste, Radi …), **lernend**
- **Antippen = abhaken** (Vibration + leiser Ton), **lang drücken = bearbeiten**
- Bearbeiten-Fenster: Name, Menge mit großen − / +, Einheit (Stk, kg, g, l, Pkg, Fl, Dose, Bund), Notiz, Kategorie, Liste (= verschieben), 🏷️ Angebot suchen, Löschen
- Abgehakte: durchgestrichen nach unten; „Erledigte löschen“
- Löschen mit **Rückgängig**-Knopf
- **Doppelte**: „Milch steht schon drauf“ → [Menge +1] / [Trotzdem eigener Eintrag]

## Schnell hinzufügen
- Eingabezeile **unten, daumenfreundlich**, mit Mikrofon-Knopf
- Menge wird im Text erkannt („2 kg Äpfel“, „6 Eier“)
- Leeres Feld antippen → **Häufig gekauft** als Knöpfe; beim Tippen → **Vorschläge**; sonst unsichtbar
- **Spracheingabe**: antippen, einen Satz sprechen („Milch, 2 kg Äpfel und Brot“) → einzelne Einträge
- **Mehrere auf einmal**: Text einfügen, jede Zeile/Komma = ein Eintrag

## Angebote
- Keine offizielle Schnittstelle in Deutschland → **🏷️-Knopf öffnet die passende kaufDA-Seite** zum Artikel (im Bearbeiten-Fenster und bei „Häufig gekauft“)
- Umgestellt von marktguru auf kaufDA (04.12.2026), weil marktguru Marken wie „Grünländer“ nicht findet
- Der Cloud-Teil (`/angebot?q=…`) prüft nacheinander: ganzer Name → einzelne Wörter → bairisch→hochdeutsch (Leberkäs → Leberkäse, Semmel → Brötchen …);
  gibt es keine kaufDA-Seite, Ausweg marktguru-Suche. Standort stellt kaufDA selbst ein (Postleitzahl oben änderbar)
- **Meine Läden** (04.12.2026): Einstellungen → „Meine Läden“ (je Gerät). Dann sucht 🏷️ nur dort: ein Laden → direkt dessen Seite `kaufda.de/<Laden>/Sortiment/<Artikel>`, mehrere → kurze Auswahl; nichts angetippt = wie bisher. Cloud-Teil nimmt dafür `&h=<Laden>`; ohne passende Seite → `kaufda.de/Geschaefte/<Laden>`

## Extras
- Einträge in andere Liste verschieben
- Liste als Text teilen (WhatsApp & Co.)
- **Kurze Einführung beim 1. Start** (3 Bildschirme), später unter „Hilfe“ nachlesbar

## Details (Runden 17–20)
- **Kategorien** in dieser Ladenreihenfolge: 🥦 Obst & Gemüse · 🥖 Brot & Backwaren · 🥩 Fleisch & Wurst · 🧀 Käse · 🥛 Milch & Molkerei · 🥚 Eier ·
  🍝 Nudeln, Reis & Konserven · 🧂 Gewürze, Öl & Backen · ☕ Frühstück & Kaffee · 🍫 Süßes & Knabberzeug · 🥤 Getränke · 🧊 Tiefkühl ·
  🧻 Drogerie & Haushalt · 🔨 Baumarkt & Garten · 💊 Apotheke & Gesundheit · 📦 Sonstiges
- Eigene Kategorien (Name + Symbol) in den Einstellungen anlegbar und einsortierbar
- Unbekannter Artikel → sofort unter **📦 Sonstiges**, später per langem Drücken korrigierbar (wird gelernt)
- Innerhalb einer Kategorie **alphabetisch**
- **Häufig gekauft** und gelernte Kategorien gelten **für den ganzen Haushalt**
- Leeres Eingabefeld antippen → **20 Häufig-gekauft-Knöpfe**, scrollbar, nur Artikel, die nicht schon offen auf der Liste stehen
- Leere Liste: „Bassd – nix zum Kaufen! 🎉“ + darunter die Häufig-gekauft-Knöpfe
- Listen-Look: **6 Farben** (Orange, Türkis, Grün, Blau, Rot, Grau) + **~24 Symbole** (🛒 🥦 🔨 💊 🎁 🍺 🥳 🏡 🐾 …)
- **Versionsnummer** klein unter dem Schriftzug in der Kopfzeile und unten im ☰-Menü
- Gelernte Artikel/Vorschläge in den **Einstellungen aufräumen** (Tippfehler, veraltete); Suche ist tippfehler-tolerant
- Updates **still beim nächsten Öffnen**, nie mitten im Einkauf
- **☰-Menü oben rechts**: Jemanden einladen · Liste teilen als Text · Listen bearbeiten · Einstellungen · Hilfe
- Ton beim Abhaken: **leises kurzes „Klick“**, abschaltbar
- Teilen als Text: **einfache Aufzählung, nur offene** Einträge
- Rückgängig-Knopf **6 Sekunden**
- Person: **Vorname + automatische Farbe**, Name erscheint farbig bei Einträgen und Hinweisen

## Details (Runden 21–22)
- Nach dem Hinzufügen **bleibt die Eingabe offen** (Tastatur bleibt, Feld leer) für den nächsten Artikel
- Kopfzeile: kleines Einkaufswagen-Icon + Schriftzug **„AIO“ orange, „kauft“ weiß**
- Gleichzeitige Änderungen: **je Eigenschaft abgleichen**, beides bleibt; bei derselben Eigenschaft gewinnt die letzte
- Keine Suche in der Liste (Eingabezeile + Doppelte-Hinweis reichen)
- Liste mit offenen Einträgen löschen: **Nachfrage mit Anzahl** („Baumarkt mit 5 offenen Einträgen löschen?“) + 6 s Rückgängig; die letzte Liste ist nie löschbar
- Einführung (3 Bildschirme): 1) „Servus! Wie heißt du?“ · 2) Antippen = abhaken, lang drücken = bearbeiten, Mikrofon · 3) „Familie dazuholen“ [Einladen] / [Später]
- Über Einladungslink: angepasst – „Servus! Alfred hat dich zum Einkaufen eingeladen. Wie heißt du?“, dann Bedienung, ohne Einladen-Bildschirm
- **Ein Haushalt je Gerät**; fremder Einladungslink → Nachfrage „Du bist schon im Haushalt von Alfred. Zu Maria wechseln?“

## Details (Runden 23–25)
- Abhaken: sofort durchgestrichen, **rutscht nach 1,5 s** sanft nach unten
- „NEU“-Punkt bleibt **1 Minute** sichtbar (solange die App offen ist)
- Verbindung: **immer kleiner Punkt** (grün = verbunden, grau = offline) neben dem Namen
- Bearbeiten: **0,5 s lang drücken + Vibration**; am PC zusätzlich Rechtsklick/Doppelklick
- Erledigte unten **zusammengeklappt „✓ Erledigt (5)“**, antippen zum Aufklappen (dort auch „Erledigte löschen“)
- Abgehakten Eintrag antippen → **wieder offen**, zurück in seine Kategorie
- Neues auf einer anderen Liste → **gelber Punkt am Reiter**, bis man sie öffnet
- Spracheingabe und eingefügter Text: **sofort eintragen** + „3 Artikel hinzugefügt“ [Rückgängig]
- „Ich geh einkaufen“ bezieht sich **automatisch auf die offene Liste** („Alfred kauft ein · 🛒 Einkauf“), wandert beim Reiterwechsel mit
- Kurze Hinweise erscheinen **unten über der Eingabezeile**
- **Einstellungen**: Mein Name + Farbe · Schriftgröße, Klick-Ton, Vibration · Kategorien (Reihenfolge, eigene) + gelernte Artikel aufräumen · Haushalt (Geräte-Liste, neuer Einladungslink, Haushalt verlassen)

## Details (Runden 26–27)
- Bairisch: **mehr Sprüche, abwechselnd** (Servus, Grüß di, Habedere, Bassd!, Sauber!, Hoppala …), Bedienelemente bleiben sachlich-klar
- Mengen in Sprache/Text: Ziffern mit Komma (1,5 kg) **und Zahlwörter** (eins–zwölf, halb, eineinhalb, ein Dutzend, Kasten)
- Haushalt verlassen: mit Nachfrage, **Gerät wird leer**, Haushalt bleibt für die anderen; danach Start wie beim ersten Mal
- Häufig gekauft sortiert nach **Häufigkeit der letzten 3 Monate**
- **Listennotiz**: eine Zeile oben (z. B. „Pfandflaschen mitnehmen!“), nur sichtbar, wenn befüllt; bearbeiten über „Listen bearbeiten“
- Keine wiederkehrenden Artikel
- Handy: **nur Hochformat**

## Details (Runden 28–29)
- „Einkauf fertig“ mit offenen Artikeln: **offene bleiben stehen**; Meldung „Alfred hat eingekauft (12 Artikel, 3 offen)“
- **„Gab's nicht“** im Bearbeiten-Fenster: kleiner Vermerk „gab's nicht · Einkauf 14:20“ beim Eintrag, bleibt offen, verschwindet beim nächsten Abhaken
- Haushaltsname: **„aio“** (in den Einstellungen änderbar, wird beim Einladen angezeigt)
- **Teilen an die App** (Android-Teilen-Menü, z. B. aus WhatsApp): Text wird wie „Mehrere auf einmal“ eingetragen + Rückgängig
- Keine Schnellbefehle am App-Symbol (Frage übersprungen)
- Reiter-Reihenfolge in „Listen bearbeiten“ änderbar
- Abgehakte bleiben, bis jemand „Einkauf fertig“ oder „Erledigte löschen“ drückt (kein automatisches Aufräumen)

## Nicht gewünscht
- Fotos, Preise, Vorlagen, Push, Konten/PIN, je Liste eigener Link, Kundenkarten, Kacheln, Export/Import, Hell-Modus
