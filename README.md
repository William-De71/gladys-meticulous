# Gladys Meticulous

**English** · [Français](README.fr.md) · [Deutsch](README.de.md) · [Español](README.es.md)

[![License: Apache-2.0](https://img.shields.io/badge/license-Apache--2.0-blue.svg)](LICENSE)
[![Latest release](https://img.shields.io/github/v/release/William-De71/gladys-meticulous?sort=semver)](https://github.com/William-De71/gladys-meticulous/releases)
[![CI](https://img.shields.io/github/actions/workflow/status/William-De71/gladys-meticulous/release.yml?branch=main&label=CI)](https://github.com/William-De71/gladys-meticulous/actions/workflows/release.yml)
[![Gladys](https://img.shields.io/badge/Gladys-%E2%89%A5%205.3.0-2f6fb5)](https://gladysassistant.com)

![Meticulous for Gladys Assistant](cover.jpg)

[Gladys Assistant](https://gladysassistant.com) external integration for the **Meticulous espresso machine**: its status, temperature, pressure and scale live, every shot with its curve, the profiles, and scenes that preheat the machine, load a profile, tell you when it is ready and log your shots.

User documentation: [English](docs/en.md) · [Français](docs/fr.md) · [Deutsch](docs/de.md) · [Español](docs/es.md).

Not affiliated with Meticulous. Written after the open source backend of the machine ([meticulous-backend](https://github.com/MeticulousHome/meticulous-backend), its REST routes and its Socket.IO contract) and tested against a made-up machine and a real Socket.IO server; not yet against a real machine nor the official emulator.

## Features

- **Discovery**: Gladys browses the network for the Meticulous service (mDNS `_meticulous._tcp`); or type the address of the machine.
- **One Gladys device per machine**: status, loaded profile, water temperature, pressure, scale, heater, last shot (yield, time), shots made.
- **Live, without polling**: the integration listens to the Socket.IO events of the machine; states are sent when the status changes, else every 5 s during a shot and every minute at rest.
- **Starting a shot is off by default**: preheat, stop, tare and loading a profile are always allowed; start and purge need a switch.
- **5 scene triggers**, **7 scene actions** and **3 dashboard widgets** (below), a **Test the connection** button.
- Four languages everywhere: English, French, German, Spanish.

## How it works

![Architecture: Gladys browses mDNS, the integration container follows the machine over Socket.IO and drives it over its REST API (illustration)](docs/assets/architecture.svg)

```mermaid
flowchart LR
  G[(Gladys)] -- "REST /api/integration/v1/* + WebSocket" --> I[gladys-meticulous container]
  I -- "devices, changed states, scene events, widgets" --> G
  G -- "mDNS _meticulous._tcp (scanNetwork)" --> M[Meticulous machine]
  I -- "Socket.IO: status, heater_status, notification, profile" --> M
  I -- "GET /api/v1/machine, profile/list, profile/load, action, history/last" --> M
  S[(/data/state.json)] -- "machines found" --> I
```

From the alarm clock to a logged shot:

```mermaid
sequenceDiagram
  participant U as User
  participant G as Gladys
  participant I as Integration
  participant M as Machine
  I->>G: scanNetwork mdns
  G-->>I: _meticulous._tcp at 192.168.1.40:80
  I->>M: GET /api/v1/machine (serial), open the socket
  I->>G: discovered device
  U->>G: Discover, add the machine
  G->>I: scene action preheat (6:45)
  I->>M: GET /api/v1/action/preheat
  M-->>I: status "click to start"
  I->>G: event ready_to_brew
  M-->>I: status extracting, then idle
  I->>M: GET /api/v1/history/last
  I->>G: event shot_finished (yield, time, peak)
```

### Transport

Local only: the machine on port 80 of your network, its REST API and its Socket.IO events. Gladys does the mDNS search (the container cannot). No data leaves your network.

## Devices and features

| Feature            | Category / type                | Unit    |
| ------------------ | ------------------------------ | ------- |
| Status             | `text` / `text`                | —       |
| Loaded profile     | `text` / `text`                | —       |
| Water temperature  | `temperature-sensor` / decimal | °C      |
| Pressure           | `pressure-sensor` / decimal    | bar     |
| Scale (g)          | `counter-sensor` / decimal     | — (g)   |
| Heater off in      | `duration` / integer           | seconds |
| Last shot (g)      | `counter-sensor` / decimal     | — (g)   |
| Last shot duration | `duration` / decimal           | seconds |
| Shots made         | `counter-sensor` / integer     | —       |

Every feature is read-only. Gladys has no unit for grams: the weights are counter sensors whose names say "(g)".

## Scene triggers, actions and widgets

![Generated illustration of the three widgets: the espresso machine with its tiles, status and buttons, the curve of the last shot, and the profiles of the machine — not a screenshot](docs/assets/widgets.en.png)

| Kind    | Key                  | Use                                                          |
| ------- | -------------------- | ------------------------------------------------------------ |
| Trigger | `shot_started`       | The extraction begins                                        |
| Trigger | `ready_to_brew`      | Hot, waits for a push on the dial                            |
| Trigger | `shot_finished`      | Profile, yield, time, peak pressure, summary                 |
| Trigger | `machine_message`    | A message on the screen of the machine                       |
| Trigger | `connection_changed` | Silent for 90 s (lost) or back                               |
| Action  | `preheat`            | Heat the machine up                                          |
| Action  | `load_profile`       | By name or the beginning of it                               |
| Action  | `start_shot`         | Start, or confirm when ready (needs "Allow starting a shot") |
| Action  | `stop`, `tare`       | Stop; tare the scale                                         |
| Action  | `purge`              | Run a purge (needs "Allow starting a shot")                  |
| Action  | `last_shot`          | The last shot, for a message or a spoken answer              |
| Widget  | `machine`            | Tiles, status, Preheat, Tare, Load a profile, Start or Stop  |
| Widget  | `last_shot`          | The curve of the last shot, its yield, time and peak         |
| Widget  | `profiles`           | The profiles, the loaded one first, Load a profile           |

Examples: weekdays at 6:45 → Preheat → Load a profile "Italian"; when ready to brew → say "Your coffee is ready" in the kitchen; when a shot is finished → send `{{triggerEvent.data.summary}}` to your phone.

## Requirements

- Gladys Assistant **5.3.0** or later (older instances cannot install it).
- A Meticulous espresso machine on the same network as Gladys.

## Installation

- **From the store**: Integrations → Meticulous → Install.
- **From the repository URL**: Integrations → external integration → `https://github.com/William-De71/gladys-meticulous`.
- **Developer mode**: run `npm start` with the variables given by Gladys (see Development).

## Configuration

| Field or button                  | Default   | Meaning                                                |
| -------------------------------- | --------- | ------------------------------------------------------ |
| Find the machines on the network | yes       | mDNS `_meticulous._tcp`, at start-up and at each scan  |
| Machine addresses (optional)     | —         | `meticulous.local, 192.168.1.40` (port 80 by default)  |
| Allow starting a shot            | no        | Start and purge from scenes and widgets                |
| Language of the texts            | automatic | Feature names and the texts given to scenes            |
| Test the connection              | —         | Looks for the machines and shows what each one answers |

## Usage

1. Switch the machine on, then press **Test the connection** (Integrations → Meticulous → Configuration).
2. **Discover**, then add the machine.
3. Add the **Espresso machine**, **Last shot** and **Espresso profiles** widgets to a dashboard.
4. Write your scenes: preheat in the morning, a message when it is ready, a log of your shots.

## Development

```bash
npm install
npm test                       # node --test, never touches the network
npm run lint                   # ESLint
npm run format:check           # Prettier
npx github:GladysAssistant/integration-store . --skip-image-check
scripts/build-cover.sh         # cover.jpg from docs/assets/cover.svg
docs/illustrations/render.sh   # docs/assets/widgets.<lang>.png
```

Locally, the SDK reads `GLADYS_HOST_API_URL`, `GLADYS_INTEGRATION_TOKEN` and `GLADYS_INTEGRATION_SELECTOR` (given by Gladys in developer mode), and the integration reads `TZ` (first guess of the language). `DEBUG=gladys-integration-sdk` shows the SDK logs. Without a machine, the official emulated backend replays a recorded shot: the image `ghcr.io/meticuloushome/meticulous-backend` (run it as the `docker-compose.yml` of [meticulous-backend](https://github.com/MeticulousHome/meticulous-backend) does), then type `127.0.0.1:8080` in "Machine addresses".

The tests cover the REST client (addresses, errors, refusals, timeouts), the model of a machine (statuses, a full shot, a session without extraction, the saved shot), the devices (fields Discovery requires, category / type pairs, units, states), the real Socket.IO client against a real Socket.IO server on 127.0.0.1 (events, notifications, reconnection), the widgets (`validateWidgetContent`), the manifest, the four languages, the release script, and the whole integration against the fake Gladys of the SDK, a made-up machine and fake sockets (discovery, states, triggers, actions, the brewing switch, buttons, a lost machine, restart). `test/structure.test.js` freezes every key users store.

## Release process

![Release pipeline (illustration)](docs/assets/release-pipeline.svg)

Every merge on `main` runs the CI, then computes the version from the [Conventional Commits](https://www.conventionalcommits.org/) since the last tag: `feat` → minor, `fix` / `perf` → patch, `!` or `BREAKING CHANGE` → major (a minor below 1.0.0); `docs`, `chore`, `ci`, `test`, `style`, `refactor`, `build` alone publish nothing. The changelog section is generated, the tag pushed, the multi-architecture image built, then `main` receives the release commit, the GitHub Release is created and a last job checks the public image, the store validator and the topic.

- The pull request title becomes the squash commit, then the changelog line: write it in English, for the user (`pr-title.yml` checks it). Never edit `CHANGELOG.md` by hand.
- 1.0.0 is a decision: Actions → Release → Run workflow with `release-as: 1.0.0`. `dry-run` shows the version and the notes without publishing.
- **Protected branch**: rulesets require a pull request on `main` and lock the `v*` tags; only the maintainer and deploy keys get through. The release pushes with the deploy key of the `release` environment (secret `RELEASE_DEPLOY_KEY`, `main` only): a run from another branch never gets it. `build.yml` and `github-release.yml` do not start on a tag: the release calls them, or run them by hand (Actions → Run workflow, with `version` for the image) to finish a release.
- After the first release, make the `ghcr.io` package public (Package settings → Change visibility), or Gladys cannot pull it.

## Troubleshooting

See [docs/en.md](docs/en.md#troubleshooting). Report issues with the versions of Gladys and of the integration, the software version of the machine, the result of "Test the connection" and the logs of the integration.

## Contributing

Issues and pull requests are welcome. Run `npm run format:check && npm run lint && npm test` before opening a pull request, and keep every external id and stored key unchanged (see [CLAUDE.md](CLAUDE.md)).

## Security

See [SECURITY.md](SECURITY.md): report vulnerabilities privately. The API of the machine has no password: anyone on your network can drive it, with or without Gladys. Keep the machine on your local network and never open its port to the Internet. Starting a shot from Gladys is off by default.

## Screenshots to come

The images above are illustrations, not screenshots. Real screenshots will go in `docs/assets/screenshots/` (PNG, 1280 × 800): `configuration.png` (discovery, the brewing switch and "Test the connection"), `discovery.png` (the machine found), `device.png` (its features during a shot), `scene.png` (preheat in the morning).

## License

[Apache License 2.0](LICENSE) — see also [NOTICE](NOTICE). The protocol facts come from the open source backend of the machine (GPL-3.0); no code was copied. Meticulous is a trademark of its owner, named here only to say which machine the integration works with. Thanks to the Gladys documentation and SDK.
