# adiNotes

Notiz-App nach Konzept 1.4 und Prototyp-Plan. Läuft vollständig auf dem Gerät, gleicht sich auf Wunsch verschlüsselt ab, kostet nichts. Für eine Person ausgelegt.

## Auf Cloudflare bringen

Einmalig, mit Node 22 oder neuer:

```
npm install
npx wrangler login
npx wrangler d1 create adinotes        # ausgegebene database_id in wrangler.toml eintragen
npm run datenbank                      # legt die Tabellen an
npm run veroeffentlichen               # prüft, baut, lädt hoch
```

Danach die Adresse auf dem Handy öffnen, zum Home-Bildschirm hinzufügen und **sofort den Abgleich einrichten**. Der Server vergibt genau einen Platz. Wer zuerst kommt, hat ihn. Das Handy öffnet dann „Zweites Gerät verbinden“, der Computer tippt den Code ein.

Spätere Änderungen gehen nur mit `npm run veroeffentlichen` hinaus. Der Befehl erneuert auch den Offline-Speicher. Installierte Apps melden die neue Fassung von selbst.

In `app/js/konfig.js` steht die Adresse der adiutor-Startseite. Solange sie leer ist, führt der rote Knopf zur Heute-Seite.

## Auf dem eigenen Rechner

`npm start` startet App, Server und Datenbank auf Port 8788. `npm test` prüft den Kern. `npm run test:browser` spielt den Testplan mit zwei Geräten durch, braucht Playwright und **leert dabei die lokale Testdatenbank** (nie die echte). `npm run vorschau` baut eine Vorschau ohne Server.

## Aufbau

| Datei | Aufgabe |
| --- | --- |
| `app/js/speicher.js` | IndexedDB, Rückgängig, Verlauf |
| `app/js/modell.js` | Einträge, Blöcke, Rückverweise, Heute-Listen. Alles Ableitbare wird berechnet, nie gespeichert |
| `app/js/erkennung.js` | Vorschläge aus der Schnelleingabe |
| `app/js/suche.js` | Suche, die Fragen versteht |
| `app/js/zusammenfuehren.js` | Konfliktregeln aus Abschnitt 9 des Plans |
| `app/js/krypto.js`, `abgleich.js` | Schlüssel, Verschlüsselung, Abgleich |
| `app/js/markdown.js`, `zip.js` | Export, Gegenprobe, Einlesen |
| `functions/api/[[pfad]].js` | Der Briefkasten auf dem Server |

## Was der Server sieht

Keine Inhalte, Titel, Tags oder Tagesdaten. Er sieht aber Anzahl, ungefähre Größe (auf 256 Byte aufgerundet) und Zeitpunkt der Pakete, dazu wie immer die IP-Adresse.

## Grenzen

- Der kostenlose Tarif erlaubt 500 MB je Datenbank, nicht 5 GB. Eingestellt sind 400 MB.
- Bilder und Dateien bleiben auf dem Gerät, auf dem sie eingefügt wurden. Sie stecken in der ZIP-Sicherung.
- Bei geschlossener App gibt es keine Erinnerung. Ersatz ist die Kalenderdatei.
- Passphrase und Wiederherstellungsblatt verloren heißt: Serverkopie verloren. Der Platz wird mit `npx wrangler d1 execute adinotes --remote --command "DELETE FROM pakete; DELETE FROM tresore"` wieder frei. Das löscht die Serverkopie endgültig.
