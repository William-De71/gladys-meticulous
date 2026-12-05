# Gladys Meticulous

[English](README.md) · [Français](README.fr.md) · **Deutsch** · [Español](README.es.md)

[![Lizenz: Apache-2.0](https://img.shields.io/badge/Lizenz-Apache--2.0-blue.svg)](LICENSE)
[![Neueste Version](https://img.shields.io/github/v/release/William-De71/gladys-meticulous?sort=semver)](https://github.com/William-De71/gladys-meticulous/releases)
[![CI](https://img.shields.io/github/actions/workflow/status/William-De71/gladys-meticulous/release.yml?branch=main&label=CI)](https://github.com/William-De71/gladys-meticulous/actions/workflows/release.yml)
[![Gladys](https://img.shields.io/badge/Gladys-%E2%89%A5%205.3.0-2f6fb5)](https://gladysassistant.com)

![Meticulous für Gladys Assistant](cover.jpg)

Externe [Gladys Assistant](https://gladysassistant.com)-Integration für die **Meticulous-Espressomaschine**: Status, Temperatur, Druck und Waage live, jeder Bezug mit seiner Kurve, die Profile, und Szenen, die die Maschine vorheizen, ein Profil laden, dir sagen, wann sie bereit ist, und deine Bezüge protokollieren.

Benutzerdokumentation: [English](docs/en.md) · [Français](docs/fr.md) · [Deutsch](docs/de.md) · [Español](docs/es.md).

Nicht mit Meticulous verbunden. Geschrieben nach dem Open-Source-Backend der Maschine ([meticulous-backend](https://github.com/MeticulousHome/meticulous-backend), seinen REST-Routen und seinem Socket.IO-Vertrag) und getestet gegen eine erfundene Maschine und einen echten Socket.IO-Server; noch nicht gegen eine echte Maschine oder den offiziellen Emulator.

## Funktionen

- **Suche**: Gladys sucht den Meticulous-Dienst im Netzwerk (mDNS `_meticulous._tcp`); oder gib die Adresse der Maschine ein.
- **Ein Gladys-Gerät pro Maschine**: Status, geladenes Profil, Wassertemperatur, Druck, Waage, Heizung, letzter Bezug (Ertrag, Zeit), Bezüge gesamt.
- **Live, ohne Abfragen**: Die Integration hört auf die Socket.IO-Ereignisse der Maschine; Zustände werden bei einem Statuswechsel gesendet, sonst alle 5 s während eines Bezugs und jede Minute im Ruhezustand.
- **Der Start eines Bezugs ist standardmäßig aus**: Vorheizen, Stoppen, Tarieren und Profil laden sind immer erlaubt; Starten und Spülen brauchen einen Schalter.
- **5 Szenenauslöser**, **7 Szenenaktionen** und **3 Dashboard-Widgets** (unten), eine Taste **Verbindung testen**.
- Vier Sprachen überall: Englisch, Französisch, Deutsch, Spanisch.

## Funktionsweise

![Architektur: Gladys sucht per mDNS, der Container der Integration verfolgt die Maschine über Socket.IO und steuert sie über ihre REST-API (Illustration)](docs/assets/architecture.svg)

```mermaid
flowchart LR
  G[(Gladys)] -- "REST /api/integration/v1/* + WebSocket" --> I[Container gladys-meticulous]
  I -- "Geräte, geänderte Zustände, Szenenereignisse, Widgets" --> G
  G -- "mDNS _meticulous._tcp (scanNetwork)" --> M[Meticulous-Maschine]
  I -- "Socket.IO: status, heater_status, notification, profile" --> M
  I -- "GET /api/v1/machine, profile/list, profile/load, action, history/last" --> M
  S[(/data/state.json)] -- "gefundene Maschinen" --> I
```

Vom Wecker zum protokollierten Bezug:

```mermaid
sequenceDiagram
  participant U as Benutzer
  participant G as Gladys
  participant I as Integration
  participant M as Maschine
  I->>G: scanNetwork mdns
  G-->>I: _meticulous._tcp unter 192.168.1.40:80
  I->>M: GET /api/v1/machine (Seriennummer), Socket öffnen
  I->>G: gefundenes Gerät
  U->>G: Entdecken, Maschine hinzufügen
  G->>I: Szenenaktion preheat (6:45)
  I->>M: GET /api/v1/action/preheat
  M-->>I: status „click to start“
  I->>G: Ereignis ready_to_brew
  M-->>I: status Extraktion, dann idle
  I->>M: GET /api/v1/history/last
  I->>G: Ereignis shot_finished (Ertrag, Zeit, Spitze)
```

### Transport

Nur lokal: die Maschine auf Port 80 deines Netzwerks, ihre REST-API und ihre Socket.IO-Ereignisse. Die mDNS-Suche macht Gladys (der Container kann es nicht). Keine Daten verlassen dein Netzwerk.

## Geräte und Funktionen

| Funktion                 | Kategorie / Typ                | Einheit  |
| ------------------------ | ------------------------------ | -------- |
| Status                   | `text` / `text`                | —        |
| Geladenes Profil         | `text` / `text`                | —        |
| Wassertemperatur         | `temperature-sensor` / dezimal | °C       |
| Druck                    | `pressure-sensor` / dezimal    | bar      |
| Waage (g)                | `counter-sensor` / dezimal     | — (g)    |
| Heizung aus in           | `duration` / ganzzahlig        | Sekunden |
| Letzter Bezug (g)        | `counter-sensor` / dezimal     | — (g)    |
| Dauer des letzten Bezugs | `duration` / dezimal           | Sekunden |
| Bezüge gesamt            | `counter-sensor` / ganzzahlig  | —        |

Alle Funktionen sind schreibgeschützt. Gladys hat keine Einheit für Gramm: Die Gewichte sind Zähler, deren Namen „(g)“ angeben.

## Szenenauslöser, Aktionen und Widgets

![Generierte Illustration der drei Widgets: die Espressomaschine mit Kacheln, Status und Tasten, die Kurve des letzten Bezugs und die Profile der Maschine – kein Screenshot](docs/assets/widgets.de.png)

| Art      | Schlüssel            | Verwendung                                                           |
| -------- | -------------------- | -------------------------------------------------------------------- |
| Auslöser | `shot_started`       | Die Extraktion beginnt                                               |
| Auslöser | `ready_to_brew`      | Heiß, wartet auf einen Druck auf das Rad                             |
| Auslöser | `shot_finished`      | Profil, Ertrag, Zeit, Spitzendruck, Zusammenfassung                  |
| Auslöser | `machine_message`    | Eine Meldung auf dem Bildschirm der Maschine                         |
| Auslöser | `connection_changed` | 90 s stumm (verloren) oder zurück                                    |
| Aktion   | `preheat`            | Die Maschine aufheizen                                               |
| Aktion   | `load_profile`       | Nach Namen oder dessen Anfang                                        |
| Aktion   | `start_shot`         | Starten oder bestätigen, wenn bereit (erfordert die Erlaubnis)       |
| Aktion   | `stop`, `tare`       | Stoppen; Waage tarieren                                              |
| Aktion   | `purge`              | Spülen (erfordert die Erlaubnis)                                     |
| Aktion   | `last_shot`          | Der letzte Bezug, für eine Nachricht oder eine Sprachantwort         |
| Widget   | `machine`            | Kacheln, Status, Vorheizen, Tarieren, Profil laden, Starten, Stoppen |
| Widget   | `last_shot`          | Die Kurve des letzten Bezugs, Ertrag, Zeit und Spitze                |
| Widget   | `profiles`           | Die Profile, das geladene zuerst, Profil laden                       |

Beispiele: werktags um 6:45 → Vorheizen → Profil „Italian“ laden; wenn bereit zum Bezug → „Dein Kaffee ist bereit“ in der Küche ansagen; wenn ein Bezug beendet ist → `{{triggerEvent.data.summary}}` an dein Handy senden.

## Voraussetzungen

- Gladys Assistant **5.3.0** oder neuer (ältere Instanzen können sie nicht installieren).
- Eine Meticulous-Espressomaschine im selben Netzwerk wie Gladys.

## Installation

- **Aus dem Store**: Integrationen → Meticulous → Installieren.
- **Über die Repository-URL**: Integrationen → externe Integration → `https://github.com/William-De71/gladys-meticulous`.
- **Entwicklermodus**: `npm start` mit den von Gladys gelieferten Variablen starten (siehe Entwicklung).

## Konfiguration

| Feld oder Taste                   | Standard    | Bedeutung                                                |
| --------------------------------- | ----------- | -------------------------------------------------------- |
| Maschinen im Netzwerk finden      | ja          | mDNS `_meticulous._tcp`, beim Start und bei jeder Suche  |
| Adressen der Maschinen (optional) | —           | `meticulous.local, 192.168.1.40` (Port 80 standardmäßig) |
| Start eines Bezugs erlauben       | nein        | Starten und Spülen aus Szenen und Widgets                |
| Sprache der Texte                 | automatisch | Funktionsnamen und an Szenen übergebene Texte            |
| Verbindung testen                 | —           | Sucht die Maschinen und zeigt, was jede antwortet        |

## Verwendung

1. Schalte die Maschine ein und drücke **Verbindung testen** (Integrationen → Meticulous → Konfiguration).
2. **Entdecken**, dann die Maschine hinzufügen.
3. Füge die Widgets **Espressomaschine**, **Letzter Bezug** und **Espresso-Profile** einem Dashboard hinzu.
4. Schreibe deine Szenen: Vorheizen am Morgen, eine Nachricht, wenn sie bereit ist, ein Protokoll deiner Bezüge.

## Entwicklung

```bash
npm install
npm test                       # node --test, nie mit Netzwerk
npm run lint                   # ESLint
npm run format:check           # Prettier
npx github:GladysAssistant/integration-store . --skip-image-check
scripts/build-cover.sh         # cover.jpg aus docs/assets/cover.svg
docs/illustrations/render.sh   # docs/assets/widgets.<Sprache>.png
```

Lokal liest das SDK `GLADYS_HOST_API_URL`, `GLADYS_INTEGRATION_TOKEN` und `GLADYS_INTEGRATION_SELECTOR` (von Gladys im Entwicklermodus geliefert), und die Integration liest `TZ` (erste Schätzung der Sprache). `DEBUG=gladys-integration-sdk` zeigt die Logs des SDK. Ohne Maschine spielt das offizielle emulierte Backend einen aufgezeichneten Bezug ab: das Image `ghcr.io/meticuloushome/meticulous-backend` (starte es wie die `docker-compose.yml` von [meticulous-backend](https://github.com/MeticulousHome/meticulous-backend)), dann `127.0.0.1:8080` unter „Adressen der Maschinen“ eingeben.

Die Tests decken den REST-Client ab (Adressen, Fehler, Ablehnungen, Zeitüberschreitungen), das Modell einer Maschine (Status, ein ganzer Bezug, eine Sitzung ohne Extraktion, der gespeicherte Bezug), die Geräte (von der Suche verlangte Felder, Kategorie-/Typ-Paare, Einheiten, Zustände), den echten Socket.IO-Client gegen einen echten Socket.IO-Server auf 127.0.0.1 (Ereignisse, Meldungen, Wiederverbindung), die Widgets (`validateWidgetContent`), das Manifest, die vier Sprachen, das Release-Skript und die ganze Integration gegen das falsche Gladys des SDK, eine erfundene Maschine und falsche Sockets (Suche, Zustände, Auslöser, Aktionen, der Startschalter, Tasten, eine verlorene Maschine, Neustart). `test/structure.test.js` friert alle Schlüssel ein, die Benutzer speichern.

## Release-Prozess

![Release-Pipeline (Illustration)](docs/assets/release-pipeline.svg)

Jeder Merge auf `main` startet die CI und berechnet dann die Version aus den [Conventional Commits](https://www.conventionalcommits.org/de/) seit dem letzten Tag: `feat` → Minor, `fix` / `perf` → Patch, `!` oder `BREAKING CHANGE` → Major (ein Minor unter 1.0.0); `docs`, `chore`, `ci`, `test`, `style`, `refactor`, `build` allein veröffentlichen nichts. Der Changelog-Abschnitt wird erzeugt, der Tag gepusht, das Multi-Architektur-Image gebaut, dann erhält `main` den Release-Commit, das GitHub-Release wird erstellt und ein letzter Job prüft das öffentliche Image, den Store-Validator und das Topic.

- Der Titel des Pull Requests wird zum Squash-Commit und dann zur Changelog-Zeile: Schreibe ihn auf Englisch, für den Benutzer (`pr-title.yml` prüft ihn). Bearbeite `CHANGELOG.md` nie von Hand.
- 1.0.0 ist eine Entscheidung: Actions → Release → Run workflow mit `release-as: 1.0.0`. `dry-run` zeigt Version und Notizen, ohne etwas zu veröffentlichen.
- **Geschützter Branch**: Rulesets verlangen einen Pull Request auf `main` und sperren die Tags `v*`; nur der Maintainer und Deploy Keys kommen durch. Das Release pusht mit dem Deploy Key der Umgebung `release` (Secret `RELEASE_DEPLOY_KEY`, nur `main`): Ein Lauf von einem anderen Branch bekommt ihn nie. `build.yml` und `github-release.yml` starten nicht bei einem Tag: Das Release ruft sie auf, oder starte sie von Hand (Actions → Run workflow, mit `version` für das Image), um ein Release abzuschließen.
- Nach dem ersten Release das Paket `ghcr.io` öffentlich machen (Package settings → Change visibility), sonst kann Gladys es nicht laden.

## Fehlerbehebung

Siehe [docs/de.md](docs/de.md#fehlerbehebung). Melde Probleme mit den Versionen von Gladys und der Integration, der Softwareversion der Maschine, dem Ergebnis von „Verbindung testen“ und den Logs der Integration.

## Mitwirken

Issues und Pull Requests sind willkommen. Führe `npm run format:check && npm run lint && npm test` aus, bevor du einen Pull Request öffnest, und lass alle externen IDs und gespeicherten Schlüssel unverändert (siehe [CLAUDE.md](CLAUDE.md)).

## Sicherheit

Siehe [SECURITY.md](SECURITY.md): Melde Schwachstellen vertraulich. Die API der Maschine hat kein Passwort: Jeder in deinem Netzwerk kann sie steuern, mit oder ohne Gladys. Lass die Maschine im lokalen Netzwerk und öffne ihren Port nie ins Internet. Der Start eines Bezugs aus Gladys ist standardmäßig aus.

## Kommende Screenshots

Die Bilder oben sind Illustrationen, keine Screenshots. Echte Screenshots kommen nach `docs/assets/screenshots/` (PNG, 1280 × 800): `configuration.png` (Suche, Startschalter und „Verbindung testen“), `discovery.png` (die gefundene Maschine), `device.png` (ihre Funktionen während eines Bezugs), `scene.png` (das Vorheizen am Morgen).

## Lizenz

[Apache License 2.0](LICENSE) – siehe auch [NOTICE](NOTICE). Die Protokolldetails stammen aus dem Open-Source-Backend der Maschine (GPL-3.0); es wurde kein Code kopiert. Meticulous ist eine Marke ihres Inhabers und wird hier nur genannt, um zu sagen, mit welcher Maschine die Integration funktioniert. Danke an die Dokumentation und das SDK von Gladys.
