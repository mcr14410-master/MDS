# Release-Checkliste

Release = Deployment auf den Pi. Ablauf und Versionsregeln: [CLAUDE.md](../CLAUDE.md) („Versionierung“),
Details zum Deploy-Script: [DEPLOYMENT.md](../DEPLOYMENT.md).

---

## Allgemeiner Ablauf (jedes Release)

1. Am PC: „Release machen“ (CHANGELOG, Versionen, Release-PR, Tag) – siehe CLAUDE.md
2. Auf dem Pi:
   ```bash
   cd ~/mds
   sudo ./scripts/backup.sh          # endet mit „✅ Backup erstellt und geprüft“, sonst NICHT deployen
   git status                        # muss sauber sein
   ./scripts/deploy.sh 2>&1 | tee ~/deploy-X.Y.Z.log
   ```
   `deploy.sh` sichert die DB inzwischen selbst direkt vor der Migration und baut das Frontend erst in
   `.cache/frontend-dist`. Diese Fassung kam mit 2.13.0 auf den Pi und greift ab dem nächsten Deploy
   (ein laufender Deploy nutzt immer noch das Skript von vorher) – ab dann ist das manuelle Backup oben
   optional (doppelt schadet nicht).
   `caddy/Caddyfile` prüft `deploy.sh` vorab (ungültig → Abbruch, nichts geändert) und lädt es am Ende ohne
   Neustart neu.
3. Auf `✅ Deploy abgeschlossen!` und die richtige Version im Health-Check achten
4. Geöffnete Browser-Tabs / Web-App einmal neu laden (`Strg+F5`), dann kurz prüfen: Login, „Was ist neu“, die geänderten Funktionen

**Wenn etwas schiefgeht**
| Meldung | Bedeutung / Vorgehen |
|---|---|
| `❌ Migration fehlgeschlagen` | Alte Version läuft weiter. Fehlermeldung darüber lesen |
| `npm ci` bricht ab | Lockfile passt nicht zu `package.json` → nicht mit `npm install` umgehen, Ursache klären |
| `❌ caddy/Caddyfile ist ungültig` | Noch nichts geändert, alte Version läuft weiter. Zeile steht in der Meldung darüber |
| `❌ Backup fehlgeschlagen` | Noch nichts geändert, alte Version läuft weiter. Meldung von `backup.sh` darüber lesen |
| `❌ Lokale Änderungen passen nicht zum neuen Stand` / `❌ git stash fehlgeschlagen` | Alte Version läuft weiter. `git status` zeigt die Dateien, Änderungen liegen im Stash (`git stash list`) |
| `❌ Frontend-Build fehlgeschlagen` | Bisheriges Frontend bleibt, Migrationen sind aber schon gelaufen (altes Backend läuft weiter). Mit der alten `deploy.sh` (siehe oben) kann `frontend/dist` leer sein → vorher `cp -a frontend/dist ~/mds-dist-backup` und im Notfall `cp -a ~/mds-dist-backup/. frontend/dist/` |
| `❌ Health-Check fehlgeschlagen` | `docker compose logs --tail=50 backend` |
| Daten kaputt | `./scripts/restore.sh /srv/mds/backups/mds_backup_….sql.gz` |

---

## Nächstes Release – zusätzliche Schritte

Hier Prüfpunkte sammeln, die beim nächsten Deploy zusätzlich anfallen (Migrationen, Datenkorrekturen, Klicktests).

**2.29.0 – Fehlbuchungs-Texte (#379), Vorschaubild als PNG (#384), Bauteil auf dem Mess-PC (#385).** Keine Migration.
1. Klicktest: Urlaub & Arbeitszeit → Verwaltung → Reiter Fehlbuchungen und Übersicht zeigen dieselben Texte wie die Monatsübersicht (z. B. „Gehen fehlt“, „Zu lange ohne Pause“)
2. Klicktest: neues Messprogramm oder neue Version mit `.png`-Vorschau (Name wie die `.prg`) hochladen → Datei erscheint als „Vorschaubild (PC-DMIS, .jpg/.png)“; eine `.png` mit anderem Namen wird mit Hinweis aussortiert
3. Klicktest: Messprogramme → „Auf dem Mess-PC“ zeigt unter der Kopfzeile Bezeichnung und Kunden-Zeichnungsnr.
4. Hinweis: Liegt das Vorschaubild schon von Hand im Programmordner (z. B. 10154-00008, bisher „fremd“), meldet der Agent nach dem Hochladen ins MDS bei der nächsten Bereitstellung womöglich einen Konflikt – die Datei am Mess-PC einmal weglassen

**2.30.0 – Messprogramme zu offener Bereitstellung hinzufügen (#387).** Keine Migration, keine Agent-Änderung. Wird 2.29.0 nicht vorher einzeln deployt, gelten die Punkte oben mit.
1. Klicktest: Arbeitsgang mit einem bereitgestellten Messprogramm → „Auf Gerät bereitstellen“, dasselbe Gerät wählen → blauer Hinweis, vorhandenes Programm gehakt und gesperrt („schon auf dem Gerät (Version …)“), Knopf heißt „Hinzufügen“
2. Weiteres freigegebenes Programm haken → „Hinzufügen“ → unter „Auf dem Mess-PC“ stehen beide Programme in einer Bereitstellung
3. Am Mess-PC: Agent legt das neue Programm beim nächsten Abgleich ab, das erste bleibt unverändert; „Fertig“ räumt danach beide ab

**2.32.1 – Lieferanten ohne Nummer (#403).** Migration `1737000130000` (leere Lieferantennummer → NULL).
1. Nach dem Deploy prüfen, dass keine leere Nummer mehr übrig ist (erwartet `0`):
   ```bash
   docker exec mds-db-1 psql -U mds -d mds -Atc "SELECT count(*) FROM suppliers WHERE trim(supplier_code) = '';"
   ```
2. Klicktest: neuen Lieferanten ohne Lieferantennummer anlegen und einen bestehenden ohne Nummer speichern → beides ohne Fehler

---

## Erledigt: Release 2.32.0 (10.12.2026)

Abschnitte zwischen den Buchungen (Arbeit, Pause, abwesend) mit längstem Block und Pause für die Prüfung (#400). Keine Migration, nur Frontend. Deploy grün, Tag `v2.32.0`. Klicktests Verwaltung und „Meine Zeiterfassung“ grün.

---

## Erledigt: Release 2.31.2 (10.12.2026)

„Zu lange ohne Pause“ erst ab „Pause ab“ + Puffer statt + Toleranz (#397). Keine Migration. Deploy grün, Tag `v2.31.2`. Mi 25.11.2026 (6:11 am Stück, Pause genommen) per `updateDailySummary` neu berechnet → ohne Meldung. Ältere Tage nicht neu berechnet (Abgleich vorab: 36 Meldungen fielen weg, keine käme dazu).

---

## Erledigt: Release 2.31.1 (09.12.2026)

Pausenprüfung ab „Pause ab“ + Puffer statt Soll + Puffer, Puffer/Toleranz 0 werden als 0 gerechnet (#393). Keine Migration. Deploy grün, Tag `v2.31.1`. Samstag 05.12.2026 (6:05 am Stück, vorher „Pause zu kurz“) per `updateDailySummary` neu berechnet → ohne Meldung. Ältere Tage nicht neu berechnet (Abgleich vorab: 30 Tage seit 03/2026 bekämen eine Meldung).

---

## Erledigt: Release 2.31.0 (02.12.2026)

Excel-Protokollvorlage als `.xlsm` (#390). Keine Migration, keine Agent-Änderung. Deploy grün, Tag `v2.31.0`. Klicktests (Upload `.xlsm` + `.layout.xml`, Bereitstellung am Mess-PC) grün.

---

## Erledigt: Release 2.28.0 (17.11.2026)

Grund der Fehlbuchung in der Monatsübersicht des Mitarbeiters (#376). Keine Migration. Deploy grün, Tag `v2.28.0`.

---

## Erledigt: Release 2.27.4 und 2.27.5 (17.11.2026)

Pausenprüfung: Lücken zwischen Gehen und Kommen ab 15 min zählen als Pause (#372), neue Meldung „Zu lange ohne Pause“ bei mehr als „Pause ab“ + Toleranz am Stück (#374). Keine Migration. 2.27.5 deployt, Tag `v2.27.5`. Fr 13.11. (07:03–14:20, 17:46–18:10, 20:30–21:29) neu berechnet → Fehlbuchung, Saldo +2:41 unverändert. Abfragen für weitere betroffene Tage (`break_short` bzw. Tage mit mehreren Kommen seit 01.11.): keine weiteren Tage betroffen.

---

## Erledigt: Release 2.27.3 (12.11.2026)

Programmrechte statt Bauteilrechte an Programmen und Dokumenten (#365), Zeitstempel im Modul Programme auf `timestamptz` mit Umrechnung der Altdaten und Einrichteblatt-Sperre ohne Join (#366). Migration `1737000129000`, Backup vorher, Deploy grün, Tag `v2.27.3`. Prüfabfrage: `timestamp with time zone`, NC-Programme 3/3, Einrichteblätter 65/65, Messprogramm-Versionen 87/87. Uhrzeiten, Rechte als Fräser/Dreher und Altbestand übernehmen grün.

---

## Erledigt: Release 2.27.2 (10.11.2026)

Backend-Container bekommt per `group_add` die Lesegruppe der Dumps (#359). Keine Migration. Deploy grün, Tag `v2.27.2`. Backup-Status nach „Ausführen“ grün – damit sind die Dumps seit 2.27.1 für andere Benutzer auf dem Pi gesperrt und der Monitor liest sie wieder.

---

## Erledigt: Release 2.27.1 (10.11.2026)

Backup-Dumps root:1001 mit 640, Preset 0, Datei-Drag im Messprogramm-Fenster, Bauteilliste mit Kunden-Zeichnungsnummer und Kundennummer (#357). Keine Migration. Deploy grün, Tag `v2.27.1`. Dumps danach `-rw-r----- 0 1001`. Prüfpunkte grün bis auf den Backup-Status: weiter EACCES, weil `nodejs` im Backend-Image nur zur Gruppe `nogroup` gehört – behoben in 2.27.2 (#359).

---

## Erledigt: Release 2.27.0 (09.11.2026)

Bauteile: gelöschte Nummern nicht neu vergeben (#353), Drag & Drop für Bauteil-Dokumente und erweiterte Suche (#354), Preset/Nullpunkt 0, Variante mit Einrichteblatt und Prüfplan kopieren, Handy-Ansicht, Backup-Dumps nur für root (#355). Keine Migration. Deploy grün, Tag `v2.27.0`. Prüfpunkte grün bis auf den Backup-Status: Der Backup-Monitor im Backend-Container (UID 1001) konnte die Dumps mit 600 nicht mehr lesen und meldete „Letztes gültiges Backup: keins“ – die Dumps selbst waren in Ordnung, behoben in 2.27.1.

---

## Erledigt: Release 2.26.0 (08.11.2026)

Altbestand-Import: mehrere Messprogramme je Programmordner, je Programm eigener Mess-Arbeitsgang mit Einrichteblatt, inkl. Review-Korrekturen (#350). Keine Migration. Deploy grün, Tag `v2.26.0`. Prüfpunkte grün: Ordner mit Unterprogrammen (Kurzfassung, Block je Programm mit Arbeitsgang), schon übernommener Ordner weiter „Übernommen“, „Was ist neu“.

---

## Erledigt: Release 2.25.0 (08.11.2026)

Altbestand-Import: übernommene Ordner am Herkunftsvermerk wiedererkennen, Dateiauswahl nach Stand im MDS, Vorschläge aus dem Ordnernamen (#346). Keine Migration. Deploy grün, Tag `v2.25.0`. Prüfpunkte grün: schon übernommener Ordner (auch der von Hand korrigierte mit `HG` am Ende) als „Übernommen“ erkannt, Vorschläge an Teilenummer, Revision und Bezeichnung, „Was ist neu“.

---

## Erledigt: Release 2.24.0 (08.11.2026)

Altbestand-Import: Auswahl je Datei mit Vorschau, Kurzfassung je Zeile, bessere Vorbelegung (Messprotokoll, Haupt-CAD), Beispieltexte im Archiv (#343). Keine Migration. Deploy grün, Tag `v2.24.0`. Prüfpunkte grün: Kurzfassung folgt der Auswahl, Vorschau PDF und Foto, Beispieltexte und Hinweis im Archiv, „Was ist neu“.

---

## Erledigt: Release 2.23.0 (08.11.2026)

Altbestand-Import für Messprogramme (#335, #336, #337, Schutz des Archiv-Skripts #340), mehrere Fotos auf einmal und Vorschau für Arbeitsgang-Dokumente (#331), PDF drucken (#332), Umlaute in Dateinamen (#338; 1 Altdatensatz vorher von Hand korrigiert). Keine Migration. Deploy grün, Tag `v2.23.0`. Prüfpunkte grün: Knopf „Altbestand übernehmen“, zwei Fotos auf einmal mit Umlaut im Namen, PDF drucken und Arbeitsgang-Dokument ansehen, „Was ist neu“.

---

## Erledigt: Release 2.22.0 (08.11.2026)

Dokumentvorschau für Bauteil- und Maschinen-Dokumente, gleicher OP-Code mit Hinweis, Anzahl am Reiter „Arbeitsgänge“, PC-DMIS-Vorschaubild, Kartenraster (#327), Revision als Pflichtfeld (#326). Keine Migration. Deploy grün, Tag `v2.22.0`. Prüfpunkte grün: Revision Pflicht, „Ansehen“ bei PDF und Foto, Hinweis bei gleichem OP-Code und Anzahl am Reiter, „Was ist neu“.

---

## Erledigt: Release 2.21.0 (08.11.2026)

Einrichteblatt-Freigabe mit Ständen und eigenem Recht (#320), Karte und Formular für Messarbeitsgänge (#318), `deploy.sh` auf frischem Klon (#313). Migration `1737000128000` grün, Tag `v2.21.0`. Recht „Einrichteblätter bearbeiten“ in der Benutzerverwaltung an die Rollen vergeben. Prüfpunkte grün: Blatt anlegen mit Maschine aus dem Arbeitsgang, Freigabe, Rückfall auf Entwurf mit Ablauf, Stand ansehen und zurückgehen, Benutzer ohne Recht, „Was ist neu“.

---

## Erledigt: Release 2.20.0 (06.11.2026, Prüfung 07.11.2026)

Programmnummern Stufe 1 (#302, #305), `.p2x` als Excel-Export-Einstellung (#306), Kartenüberschrift (#307), Ablauf je Version (#308). Migrationen `1737000126000` (Zähler für Programmnummern) und `1737000127000` (Statuswechsel je Version) grün, Tag `v2.20.0`. Deploy im zweiten Anlauf grün: Im ersten stürzte `docker compose` wegen der defekten SD-Karte ab, die am 07.11. getauscht wurde (siehe [PI-NEU-AUFSETZEN.md](PI-NEU-AUFSETZEN.md)). Prüfpunkte am 07.11. auf dem neuen System grün: Programmnummer vorbelegt, `.p2x` samt „nicht übernehmen“, Uhrzeiten im Ablauf.

---

## Erledigt: Release 2.19.2 (05.11.2026)

Versionsstatus je Version, Rollback nach Freigabe (#294), Selbsttest-Warnungen in Klartext (#292). Keine Migration. Deploy grün, Tag `v2.19.2`. Dazu Agent 1.1.2 (mds-agent#12, #13, Release `v1.1.2` mit ZIP): Selbsttest nennt den geprüften Pfad. Versionshistorie am 05.11. geprüft; am Mess-PC am 06.11.: Agent 1.1.2 läuft, Kalibrierprogramm aus dem ZIP öffnet in PC-DMIS (Punkt aus 2.17.0).

---

## Erledigt: Release 2.19.1 (04.11.2026)

Bereitstellungsliste behält offline den letzten Stand (#285). Keine Migration. Deploy grün, Tag `v2.19.1`. Dazu Agent 1.1.1 (mds-agent#9, #11, Release `v1.1.1` mit ZIP). Am Mess-PC am 05.11. geprüft: Agent 1.1.1 läuft, Offline-Liste bleibt mit Hinweis stehen, belegter Ordner wird nach dem Löschen von Hand entfernt.

---

## Erledigt: Release 2.19.0 (03.11.2026)

Freigabe-Knöpfe mit Aktion (#279), Papierkorb im Versionsverlauf entfernt (#279), Modul „PC-DMIS-Anbindung“ und „Lokale Dateien verwerfen“ erst bei Bedarf (#282). Keine Migration. Deploy grün, Tag `v2.19.0`. Dazu Agent 1.1.0 (mds-agent#7, Release `v1.1.0` mit ZIP). Offen: Agent 1.1.0 am Mess-PC installieren, danach Haken „PC-DMIS-Anbindung“ beim Mess-PC-Agenten setzen und testen (siehe ROADMAP „Nächste Session“).

---

## Erledigt: Release 2.18.2 (01.11.2026)

Vorbereitung für den Mess-PC: ini-Ausschnitt mit API-Adresse (#262), Hinweis „wartet auf Antwort am Mess-PC“ (#265), Agent-Bericht bis 1 MB und Auslöser beim Aktualisieren (#268). Keine Migration. Deploy grün, Tag `v2.18.2`. Prüfpunkte grün: ini-Ausschnitt zeigt die Adresse des Pi, „Was ist neu“. Hinweis „wartet auf Antwort“ und Auslöser im Protokoll werden mit der Checkliste am Mess-PC (Spec 9) geprüft.

---

## Erledigt: Release 2.18.1 (31.10.2026)

Fixes für die Befunde nach 2.18.0: Download lädt die freigegebene Version (#257), Rechte-Kategorien vereinheitlicht (#258). Deploy und Migration `1737000125000_unify-permission-categories` grün, Tag `v2.18.1`. Prüfpunkte grün: Rollenverwaltung (Gruppen deutsch, Urlaub und Zeiterfassung je einmal, Haken unverändert), Klicktest Download (freigegebene Version, Knopf „Entwurf …“), „Was ist neu“.

---

## Erledigt: Release 2.18.0 (30.10.2026)

Messprogramme auf dem Mess-PC bereitstellen, MDS-Seite (Agent-Schritt 4.1–4.6, #243–#253), Entfernen in der Messprogramm-Vorschau einheitlich (#238). Deploy und beide Migrationen (`1737000123000_add-programs-released-revision`, `1737000124000_add-agent-schema`) grün, Tag `v2.18.0`. `program.deploy` in der Benutzerverwaltung vergeben. Klicktests grün: Freigabe-Zeiger, Bereitstellen ohne Agent, neue Version eines Messprogramms (entfernen/behalten), „Was ist neu“. Rest aus 2.16.0 erledigt: Maschinentyp „Messmaschine“ und KMG als Maschine angelegt. Nebenbefunde des Nutzers → ROADMAP „Offene Fixes“ (ZIP/Download lädt den Entwurf, Rechte-Kategorie Urlaub doppelt).

---

## Erledigt: Release 2.17.0 (30.10.2026)

Kalibrierprogramm und eigene Upload-Bereiche für Messprogramme (#236). Migration `1737000122000_add-cmm-calibration-role` im Deploy grün, Tag `v2.17.0`. Up-/Download mit echten Daten geprüft: neue Version eines Testprogramms nur mit Kalibrierprogramm, Messprogramm und Vorlage aus der Vorversion übernommen – in Ordnung. Dabei aufgefallen: „entfernen“ nur bei der `.cad` → vereinheitlicht (nächstes Release).

---

## Erledigt: Release 2.16.0 (29.10.2026)

Messprogramme im eigenen Reiter (#225), Ordner-Upload ohne Zusatzdateien/Unterordner (#224), Programm bearbeiten und Nummernvergabe (#226), PDF-Worker vom eigenen Server (#222). Keine Migration. Deploy grün, Tag `v2.16.0`. Bereich „Messprogramme“ beim Operationstyp „CNC-Messen“ und an den betroffenen Arbeitsgängen eingeschaltet, Arbeitsgang anlegen/bearbeiten geprüft. Restprüfung 30.10.: Programm umbenennen, getrennte Reiter NC-/Messprogramme, PDF-Vorschau und Ordner-Upload eines echten PC-DMIS-Ordners in Ordnung. Funktionstest am Mess-PC 30.10.: Testprogramm mit Excel-Protokollvorlage ins MDS, am Mess-PC samt Vorlage gelöscht, ZIP aus dem MDS geladen, Vorlage ins Vorlagenverzeichnis – PC-DMIS erkennt und verwendet sie sofort.

---

## Erledigt: Release 2.15.0 (29.10.2026)

Messprogramme (KMG / PC-DMIS) Schritte 0–3, Übersichten NC-Programme/Messprogramme, Status deutsch (#215–#219), NC-Viewer QL-Parameter (#212). Deploy grün (Migration `1737000121000_add-cmm-programs-schema`, neue Abhängigkeiten `archiver`/`fast-xml-parser` über den Build), Klicktest NC-Programme/Messprogramme/Programmkarte grün, Tag `v2.15.0`. Upload-Ordner `/srv/mds/uploads/cmm-programs` entsteht beim Start, Netzlaufwerk-Backup sichert den ganzen Uploads-Ordner.

---

## Erledigt: Release 2.14.2 (28.10.2026)

Breadcrumbs auf Deutsch, Namen auf Detailseiten (#204). Nur Frontend, keine Migration. Deploy ohne Befund, Breadcrumbs geprüft, Tag `v2.14.2`.

---

## Erledigt: Release 2.14.1 (25.10.2026)

Cron-Jobs bei der Zeitumstellung (#198): node-cron 4.6.0, drei Nacht-Jobs auf 01:00/01:15/01:30. Erster Deploy mit Caddyfile-Prüfung in `deploy.sh`: lief durch, am Ende `🔄 Caddy reload` ohne Neustart (Caddy-Container blieb oben). Health-Check meldet 2.14.1, Versionshinweis „Neue MDS-Version … verfügbar“ erschien sofort. Automatische Aufgaben zeigen die neuen Zeiten. Kontrolle am 26.10.: alle sechs Jobs pünktlich aus der Nacht (01:00/01:15/01:30, 03:00/03:05/03:30), keiner „Überfällig“. Reload meldet `Caddyfile input is not formatted` – nur Einrückung (Leerzeichen statt Tabs), harmlos.

---

## Erledigt: Release 2.14.0 (24.10.2026)

Caddyfile als Ordner eingebunden, Prüfung vor dem Deploy, 404 unter `/assets/` (#193), Netzlaufwerk-Backup per restic mit Monitor (#194, #195). Deploy ohne Befund: Caddy-Container neu angelegt, Mount zeigt auf `…/mds/caddy`, `/parts/12` liefert `no-store`, `/assets/gibtsnicht.js` 404 mit `no-store`.

Netzlaufwerk-Backup eingerichtet (DEPLOYMENT.md, Schritte 1–5): Beim Einbinden kam zufällig `mount error(13)` – die Task-App-Freigabe desselben Servers (anderer Benutzer) teilte sich die Verbindung; mit `nosharesock` in der fstab stabil (#195). Erster Lauf von Hand: Snapshot `599850ec`, 152 Dateien, 67 MB (53 MB gespeichert); Monitor „Netzlaufwerk-Backup“ per „Ausführen“ grün. Prüfung am 25.10.: Nachtlauf um 02:45 aus der Crontab (Snapshot `4e86561c`, Nacht der Zeitumstellung), erstes `restic check` ohne Fehler, Probe-Wiederherstellung nach `/tmp/mds-restore` vollständig (Dump mit Endmarke, `.env`, 150/150 Upload-Dateien). Dabei aufgefallen: Jobs ab 03:00 im MDS fielen am Umstellungstag aus – behoben in #198.

---

## Erledigt: Release 2.13.0 (21.10.2026)

Zeitmodell-Spalte entfernt (#186, Migration `1737000120000`), `deploy.sh` abgesichert (#187), `restore.sh`, `.migrationrc.json`, Sidebar-ESLint (#188), Versionshinweis und Caddy-Header für Deep-Links (#189). Vorab in Produktion geprüft: kein Mitarbeiter mit Zeitmodell nur in `users.time_model_id` (0 Zeilen). Deploy noch mit der alten `deploy.sh`, Sidebar zeigt v2.13.0. Danach `docker compose restart caddy` – `curl -sI http://localhost:81/parts/12` liefert `Cache-Control: no-store`.

Der geplante Banner-Test ging bei diesem Release nicht: Ein Tab mit 2.12.0 enthält den Versionshinweis noch nicht – Test beim nächsten Release (oben). Auf dem Dev-System zeigte das Banner nach dem Versionssprung dauerhaft „verfügbar“: der Vite-Dev-Server liest die Version nur beim Start aus `package.json` und lieferte weiter 2.12.0, das Backend schon 2.13.0 – Dev-Server neu starten (betrifft Produktion nicht, dort wird die Version beim Build eingebaut).

Nachgeprüft am 27.10.2026: Mitarbeiter-Einstellungen (Zeitmodell-Spalte und Verlauf, Speichern, „Zeiterfassung ab“) und Sidebar (Menüs, Eskalations-Abzeichen) wie vorher.

---

## Erledigt: Release 2.12.0 (17.10.2026)

Kalender-Tooltip (#178), Vorschau Zeitmodell-Verlauf ohne „1 → 1“ (#179), Mitarbeiter-Einstellungen am Handy (#180), Audit-Log-Zeitstempel (#181). Deploy ohne Befund, Migration `1737000119000_audit-logs-timestamptz` gelaufen, Prüfpunkte grün (Aktivitäten-Uhrzeiten, Kalender-Tooltip). Vorab in Produktion geprüft: nur `user_time_model` (4 Einträge vom 16.10.) stand in Berliner Zeit, alles andere in UTC (auch `part` – `partsController` hat einen eigenen Pool); die erste Fassung der Migration hätte Teile-Einträge verschoben.

Nachgeprüft am 28.10.2026: Mitarbeiter-Einstellungen am Handy ohne seitliches Wackeln, Aufklappen, Zeitmodell-Verlauf und Speichern erreichbar.

---

## Erledigt: Release 2.11.0 (16.10.2026)

Deploy ohne Befund, Migration `1737000118000_add-role-color` gelaufen. Umbenannte und selbst angelegte Rollen eingefärbt, Abzeichen in Benutzerliste und Profil passen, Klicktests Verwaltung (Einstellungen → Mitarbeiter, Zurück aus dem Zeitkonto) und Kalender („+N mehr“) bestanden.

Nacht-Lauf seit 2.10.0 kontrolliert (17.10.): `auto_close_open_days` vom 12.10. bis 17.10. jede Nacht genau einmal um 02:00, `success`, je 8 Mitarbeiter verarbeitet, keine Fehler oder Warnungen – vor und nach 2.10.0 gleich.

Nachgeprüft am 26.10.2026: Tageswert nach gelöschter/geänderter genehmigter Abwesenheit passt.

---

## Erledigt: Release 2.10.1 (16.10.2026)

Deploy ohne Befund. Geklärt (16.10.): Mitarbeiter 13 hatte im April die Montage frei, gerechnet wurde noch nach „Fr. frei“, ausgeglichen mit Überstundenabbau an den Montagen (Workaround) – alle Apriltage nach „Fr. frei“ gespeichert, ab Mai nach „Mo. frei“. Verlauf daher korrigiert: „Mo. frei“ ab 01.05. statt 01.04. (Vorschau 0 Tage, Saldo ±0; 27.04. nur Status Zeitausgleich → Überstundenabbau, die Art des Eintrags war später geändert worden). Überstundenabbau-Einträge bleiben stehen. Nachtrag Mitarbeiter 13: „4-Tage 32h (Fr. frei)“ ab 01.01.2026 – Vorschau „keine gespeicherten Tage oder Urlaube betroffen“, übernommen. Kontrolle: Verlauf Modell 2 ab 01.01., Modell 3 ab 01.04.; Tage vor April unverändert (21 Tage, Soll 9120 min, Saldo +777 min).

---

## Erledigt: Release 2.10.0 (16.10.2026)

Deploy ohne Befund, Migration `1737000117000` gelaufen, je Mitarbeiter mit Zeitmodell ein Verlaufseintrag ab „ab“-Datum (8 Mitarbeiter).

- Die Prüfabfrage „vor dem Release“ aus dieser Liste nutzte `user_time_models` – die Tabelle legt erst die Migration an. Richtige Fassung vor dem Deploy (das „ab“-Datum wie die Migration aus `users`):
  ```bash
  docker compose exec -T db psql -U mds mds <<'EOF'
  WITH f AS (SELECT id AS user_id, COALESCE(time_tracking_start_date, created_at::date) AS ab
             FROM users WHERE time_model_id IS NOT NULL)
  SELECT 'Tageswerte' AS art, s.user_id, f.ab, min(s.date) AS von, max(s.date) AS bis, count(*) AS anzahl
  FROM time_daily_summary s LEFT JOIN f USING (user_id)
  WHERE f.ab IS NULL OR s.date < f.ab GROUP BY s.user_id, f.ab
  UNION ALL
  SELECT 'Urlaube', v.user_id, f.ab, min(v.start_date), max(v.end_date), count(*)
  FROM vacations v JOIN f USING (user_id)
  WHERE v.status IN ('approved', 'pending') AND v.start_date < f.ab
  GROUP BY v.user_id, f.ab
  ORDER BY 1, 2;
  EOF
  ```
- Befund: Urlaub um den 02./05.01. vor dem „ab“-Datum bei 6 Mitarbeitern (nur Urlaubstage, Saldo 0 – unkritisch). **Mitarbeiter 13** („ab“ 01.04., Modell Mo. frei): 17 gestempelte Tage (+20:57 h) und 1 Überstundenabbau (−8:00) vor dem 01.04., gespeichert mit Soll nach „4-Tage 32h (Fr. frei)“ – ohne Verlaufseintrag würde eine Neuberechnung dort ohne Soll rechnen. Nachtrag des Modells ab 01.01.2026 → in der Vorschau zeigte sich ein Fehler (veraltete Abwesenheiten mitgeändert), Nachtrag abgebrochen, Fix in 2.10.1

---

## Erledigt: Release 2.9.5 (15.10.2026)

Deploy ohne Befund, keine npm-Warnung mehr. Nur Rechenlogik (Krank nach Arbeitsbeginn, halber Arbeitstag an Heiligabend/Silvester) – die fachlichen Prüfpunkte kommen später und stehen in der ROADMAP („Nächste Session“): Mitarbeiter vor Weihnachten informieren, 24.12./31.12. prüfen, nächste Krankmeldung nach Arbeitsbeginn ±0.

---

## Erledigt: Release 2.9.4 (14.10.2026)

Deploy ohne Befund, nur Frontend. Mitarbeiter-Einstellungen mit Speichern/Abbrechen bestätigt. Beim Frontend-Build einmalig `npm warn tar zlib: incorrect data check` für einen Paket-Cache-Eintrag – npm hat ihn verworfen und neu geladen, Build lief durch.

---

## Erledigt: Release 2.9.3 (14.10.2026)

Deploy ohne Befund, Migration `1737000116000` gelaufen (`holiday_region` entfernt). Prüfpunkte bestätigt: Hinweis beim Umstellen des Bundeslands, Kalender nur mit bayerischen Feiertagen, nur noch `default_region | BY`.

---

## Erledigt: Release 2.9.2 (13.10.2026)

Deploy ohne Befund, keine Migrationen. Prüfpunkte bestätigt: manuelles Backup nach dem Deploy mit „(manuell, …)“ im `backup.log`, Backup-Monitor zeigt den Zeitpunkt, Zeitnachweis des laufenden Monats mit Stand heute, Wiki-Upload mit falschem Typ zeigt konkrete Meldung. Offen: nächster Nachtlauf ohne doppelte Zeilen im Log (ROADMAP „Nächste Session“).

---

## Erledigt: Release 2.9.1 (13.10.2026)

Deploy ohne Befund, keine Migrationen; `compose.yaml` ohne `CORS_ORIGIN: "*"` übernommen. Prüfpunkte bestätigt: keine CORS-Fehler in der Browser-Konsole, Urlaubskonto/Sammel-PDF mit Jahreswechsel-Anzeige und vollständiger Konto-Box, Upload mit falschem Dateityp zeigt verständliche Meldung.

---

## Erledigt: Release 2.9.0 (12.10.2026)

Migrationen `1737000113000` bis `1737000115000` problemlos, die geänderten alten Migrationen wurden wie erwartet nicht erneut ausgeführt. Admin-Login unverändert, Zerobot-Recht den benötigten Rollen gegeben, Programm-Freigabe für `reviewer`/`supervisor` bestätigt, Klicktest Arbeitsgänge ohne Befund. `docker compose restart backend` jetzt 1,0 s (vorher 10 s bis SIGKILL).

---

## Erledigt: Release 2.8.0 (11.10.2026)

Migrationen `days_by_year` und halbe Feiertage problemlos; 2027 war noch nicht initialisiert. Warnung bei einem Urlaub über den Jahreswechsel (Mitarbeiter mit 4-Tage-Woche, Antrag vor dem Zeitmodell mit Mo–Fr berechnet) – zwei Urlaube per „Öffnen + Speichern“ neu berechnet, Urlaube aus der Zeit vor dem Zeitmodell bewusst nicht. Feiertags-Prüfabfrage ohne Treffer, Klicktests ohne Befund. Details: Session-Doku 11.10.2026.

Lese-Prüfung „gespeicherte Urlaubstage ≠ heutige Berechnung“ (für spätere Kontrollen):
```bash
docker compose exec -T backend node - <<'EOF'
const pool = require('./src/config/db');
const { calculateWorkingDaysByYear } = require('./src/controllers/vacationsController');
(async () => {
  const r = await pool.query(`SELECT v.id, v.user_id, v.start_date::text s, v.end_date::text e, v.calculated_days, v.days_by_year, v.status, vt.name typ
    FROM vacations v JOIN vacation_types vt ON vt.id = v.type_id
    WHERE v.status IN ('approved','pending') AND v.end_date >= '2026-01-01' ORDER BY v.user_id, v.start_date`);
  for (const v of r.rows) {
    const b = await calculateWorkingDaysByYear(v.user_id, v.s, v.e);
    const t = Object.values(b).reduce((a, c) => a + c, 0);
    if (Math.abs(t - parseFloat(v.calculated_days)) > 0.001)
      console.log(`#${v.id} MA ${v.user_id} ${v.typ} ${v.s}–${v.e} ${v.status}: gespeichert ${v.calculated_days} ${JSON.stringify(v.days_by_year)} | heute ${t} ${JSON.stringify(b)}`);
  }
  console.log('Prüfung fertig');
  await pool.end();
})();
EOF
```
Achtung: rechnet mit dem **aktuellen** Zeitmodell – Abweichungen bei Urlauben vor einem Modellwechsel sind erwartet.

---

## Erledigt: Release 2.7.0 (08.10.2026)

Einmalige Sonderschritte (Lockfiles eingecheckt, neuer `deploy.sh`) erfolgreich durchgeführt.
Dabei entdeckt: Die nächtlichen Backups waren seit Langem leer (Cron ohne Repo-Ordner, kein `pipefail`) –
behoben mit dem nächsten Release (`backup.sh` + Backup-Monitor). Details: Session-Doku 07./08.10.2026.
