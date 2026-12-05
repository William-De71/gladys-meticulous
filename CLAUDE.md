# CLAUDE.md

Project rules for coding assistants (Claude Code reads this file) and for human
contributors.

## What this is

A Gladys Assistant **external integration** for the **Meticulous espresso
machine**: a Node.js service (Node 22+, ESM, no build step) that runs in its
own sandboxed Docker container and talks to Gladys through
[`@gladysassistant/integration-sdk`](https://github.com/GladysAssistant/integration-sdk-js).
Its only other runtime dependency is `socket.io-client` (MIT). It follows the
machines of the user's network over the Socket.IO events of their backend and
drives them over its REST API (`/api/v1`, port 80, no authentication), after
the open source backend
[MeticulousHome/meticulous-backend](https://github.com/MeticulousHome/meticulous-backend)
(GPL-3.0: protocol facts only, never its code). Transport: local. Discovery:
mDNS `_meticulous._tcp`, browsed by Gladys (`scanNetwork('mdns')`).

## Commands

```bash
npm install
npm test                                  # node --test, the built-in runner
node --test test/app.test.js              # one file
DEBUG=gladys-integration-sdk npm test     # with the SDK debug logs
npm run coverage                          # tests with the coverage of node --test
npm run lint                              # ESLint
npm run format:check                      # Prettier, as the CI runs it
npm run format                            # Prettier, fix in place
npx github:GladysAssistant/integration-store . --skip-image-check   # store checks
scripts/build-cover.sh                    # cover.jpg from docs/assets/cover.svg
docs/illustrations/render.sh              # docs/assets/widgets.<lang>.png
node .github/scripts/release.mjs next     # the version the next release would get
```

Without a machine, the official emulated backend
(`ghcr.io/meticuloushome/meticulous-backend`, run as the `docker-compose.yml`
of meticulous-backend does) replays a recorded shot on port 8080.

## Architecture

```
index.js                SDK wiring only (new GladysIntegration + createApp)
src/app.js              every handler, registered before connect(); discovery
                        (typed, /data, devices, mDNS), one socket per machine,
                        throttled states, triggers, commands behind "Allow
                        starting a shot", widgets, the 5 s clock (due states,
                        lost machines, rediscovery every 10 min)
src/meticulous-api.js   the REST client: addresses typed, timeouts, errors,
                        refusals (409), machine, profiles, load, actions,
                        last shot, statistics
src/live.js             the Socket.IO client: status, heater_status,
                        notification (JSON text), profile; reconnects after
                        a server-side close too
src/machine.js          the model of a machine: statuses from the frames,
                        shot detection (started, ready, ended), saved shots
src/device.js           one Gladys device per machine, its features and states
src/events.js           scene trigger and action keys, shot data
src/widgets.js          machine, last shot and profiles widgets
src/state.js            /data/state.json: the machines found
src/config.js           configuration (addresses, discovery, brewing, language)
src/i18n.js             runtime texts, en / fr / de / es
gladys-assistant-integration.json   manifest
docs/{en,fr,de,es}.md   user documentation, re-hosted by the store
docs/illustrations/     generated widget images (render.sh, gen.mjs, render.js)
test/helpers/machine.js a made-up machine (REST) and fake sockets
test/live.test.js       the real client against a real Socket.IO server on 127.0.0.1
.github/scripts/release.mjs   version, changelog, bump (tested in test/)
```

## Rules

- **Water flows only when allowed.** "Allow starting a shot" is off by
  default; `start`, `continue` and `purge` go through `command()`, which
  refuses them without it. Preheat, stop, tare and loading a profile are
  always allowed. Every feature is read-only: no `onSetValue` command.
- **Listen, never emit.** The socket is only listened to; commands go
  through REST; notifications are never acknowledged (the machine's screen
  and app do).
- **External ids are forever**, and so is every key users store: the device
  external id `ext:<selector>:machine:<serial lower-case>` (else the
  hostname), the feature keys (`status`, `profile`, `temperature`,
  `pressure`, `weight`, `preheat_remaining`, `last_shot_weight`,
  `last_shot_duration`, `total_shots`), feature `category` / `type` /
  `unit` / `min` / `max` / `step`, the keys of `config_schema`, the select
  values, `actions`, the widgets and their `machine` setting, the widget
  button actions (`preheat`, `tare`, `load_profile`, `start`, `stop`), the
  scene triggers (fields, options, variables) and scene actions (fields,
  outputs). `test/structure.test.js` compares them to
  `test/fixtures/discovery.baseline.json`: never update the baseline to make a
  test pass without a documented migration.
- **Category / type pairs**: `text` / `text` published as `{ text }`; Gladys
  has no gram unit and accepts no unit on a counter sensor: the weights are
  `counter-sensor` without unit, their names say "(g)".
- **`should_poll` stays false**: the machine pushes its frames; the states
  are published at a status change, else every 5 s during a shot and every
  60 s at rest (`publishChangedStates` drops the unchanged ones).
- **Scene events**: one per transition seen live, only for created devices;
  `shot_finished` waits for the saved shot (3 tries, 3 s apart) and falls
  back to the live values; `connection_changed` lost after 90 s of silence.
- **Gladys does not pass DEBUG / LOG_LEVEL to the container**: never tell a
  store user to set them; "Test the connection" is the diagnostic button.
- **The container rootfs is read-only.** Write only under `/data`.
- **Four languages.** Every user-facing text (manifest, runtime messages in
  `src/i18n.js`, `docs/*.md`, README) exists in English, French, German and
  Spanish. `test/i18n.test.js` checks it.
- **Widget budget**: 8 components, 4 buttons; the machine widget shows the
  buttons that fit the status.
- **Widget images.** After any change to the content of a widget, run
  `docs/illustrations/render.sh` again and look at the four PNG files.
- **No copied code.** The protocol facts come from meticulous-backend (its
  handlers and `bindings/socketio.d.ts`).
- **Versions belong to the Release workflow**: never edit `version` in
  `package.json`, the lockfile or the manifest, nor the `docker_image` tag.
  The version stays below 1.0.0 until the maintainer runs the Release workflow
  with `release-as: 1.0.0`.
- **Changelog.** Never edit CHANGELOG.md by hand, it is generated at the
  release. Write the PR title as the line the user will read.
- **Commits and PR titles** follow Conventional Commits, in English: `feat` ->
  minor, `fix` / `perf` -> patch, `!` or `BREAKING CHANGE:` -> major (minor
  below 1.0.0); `docs`, `chore`, `ci`, `test`, `style`, `refactor`, `build`
  release nothing.
- **Manifest.** Texts are objects `{ "en", "fr", "de", "es" }`; the catalog
  `description` holds 10 to 100 characters per language; the file stays under
  100 KB. `>=5.3.0`; no `countries`; the only permission is
  `network_discovery` `mdns` `_meticulous._tcp`. Transport: `["local"]`.
- **CI smoke test.** `ci.yml` counts the features (9) and the states of an
  idle machine (3) in the Docker image: update it with the features.
- **Forum drafts** (`.github/forum-*.md`) are never committed.
- **Style.** Prettier formats, ESLint catches mistakes. Comments explain why,
  in English. Tests never touch the network (live.test.js stays on 127.0.0.1).
