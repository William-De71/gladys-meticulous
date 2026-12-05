# Changelog

All notable changes to this integration are documented in this file. The format
follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions
follow [Semantic Versioning](https://semver.org/). This file is generated at
each release from the Conventional Commits: do not edit it by hand.

## [0.1.0] - 2026-12-05

### Added

- Meticulous espresso machines on your own network: found by mDNS (`_meticulous._tcp`, searched by Gladys) or typed in the configuration, followed live over their Socket.IO events, read over their REST API, kept in /data when switched off; a "Test the connection" button.
- One Gladys device per machine: status, loaded profile, water temperature, pressure, scale, heater countdown, last shot (yield, time) and shots made; states sent when the status changes, else every 5 s during a shot and every minute at rest.
- Scene triggers: shot started, ready to brew, shot finished (profile, yield, time, peak pressure, summary), message of the machine, connection lost or back.
- Scene actions: preheat, load a profile by name, start a shot (or confirm it when the machine waits), stop, tare the scale, purge, read the last shot.
- Starting a shot or a purge is off by default: "Allow starting a shot" in the configuration.
- Dashboard widgets: the espresso machine (tiles, status, Preheat, Tare, Load a profile, Start or Stop), the curve of the last shot, the profiles of the machine.
- English, French, German and Spanish everywhere: settings, devices, widgets, scenes and documentation.

[0.1.0]: https://github.com/William-De71/gladys-meticulous/releases/tag/v0.1.0
