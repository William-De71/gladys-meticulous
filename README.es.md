# Gladys Meticulous

[English](README.md) · [Français](README.fr.md) · [Deutsch](README.de.md) · **Español**

[![Licencia: Apache-2.0](https://img.shields.io/badge/licencia-Apache--2.0-blue.svg)](LICENSE)
[![Última versión](https://img.shields.io/github/v/release/William-De71/gladys-meticulous?sort=semver)](https://github.com/William-De71/gladys-meticulous/releases)
[![CI](https://img.shields.io/github/actions/workflow/status/William-De71/gladys-meticulous/release.yml?branch=main&label=CI)](https://github.com/William-De71/gladys-meticulous/actions/workflows/release.yml)
[![Gladys](https://img.shields.io/badge/Gladys-%E2%89%A5%205.3.0-2f6fb5)](https://gladysassistant.com)

![Meticulous para Gladys Assistant](cover.jpg)

Integración externa de [Gladys Assistant](https://gladysassistant.com) para la **cafetera espresso Meticulous**: su estado, temperatura, presión y báscula en directo, cada shot con su curva, los perfiles, y escenas que precalientan la máquina, cargan un perfil, le avisan cuando está lista y registran sus shots.

Documentación de usuario: [English](docs/en.md) · [Français](docs/fr.md) · [Deutsch](docs/de.md) · [Español](docs/es.md).

Sin relación con Meticulous. Escrita a partir del backend de código abierto de la máquina ([meticulous-backend](https://github.com/MeticulousHome/meticulous-backend), sus rutas REST y su contrato Socket.IO) y probada contra una máquina ficticia y un servidor Socket.IO real; todavía no contra una máquina real ni el emulador oficial.

## Funciones

- **Búsqueda**: Gladys busca el servicio Meticulous en la red (mDNS `_meticulous._tcp`); o escriba la dirección de la máquina.
- **Un dispositivo de Gladys por máquina**: estado, perfil cargado, temperatura del agua, presión, báscula, calentador, último shot (rendimiento, tiempo), shots realizados.
- **En directo, sin sondeo**: la integración escucha los eventos Socket.IO de la máquina; los estados se envían al cambiar el estado, si no cada 5 s durante un shot y cada minuto en reposo.
- **Iniciar un shot está desactivado por defecto**: precalentar, detener, tarar y cargar un perfil siempre están permitidos; iniciar y purgar requieren un interruptor.
- **5 disparadores**, **7 acciones de escena** y **3 widgets** (abajo), un botón **Probar la conexión**.
- Cuatro idiomas en todas partes: inglés, francés, alemán, español.

## Funcionamiento

![Arquitectura: Gladys busca por mDNS, el contenedor de la integración sigue la máquina por Socket.IO y la maneja con su API REST (ilustración)](docs/assets/architecture.svg)

```mermaid
flowchart LR
  G[(Gladys)] -- "REST /api/integration/v1/* + WebSocket" --> I[contenedor gladys-meticulous]
  I -- "dispositivos, estados cambiados, eventos de escena, widgets" --> G
  G -- "mDNS _meticulous._tcp (scanNetwork)" --> M[Máquina Meticulous]
  I -- "Socket.IO: status, heater_status, notification, profile" --> M
  I -- "GET /api/v1/machine, profile/list, profile/load, action, history/last" --> M
  S[(/data/state.json)] -- "máquinas encontradas" --> I
```

Del despertador al shot registrado:

```mermaid
sequenceDiagram
  participant U as Usuario
  participant G as Gladys
  participant I as Integración
  participant M as Máquina
  I->>G: scanNetwork mdns
  G-->>I: _meticulous._tcp en 192.168.1.40:80
  I->>M: GET /api/v1/machine (número de serie), abrir el socket
  I->>G: dispositivo descubierto
  U->>G: Descubrir, añadir la máquina
  G->>I: acción de escena preheat (6:45)
  I->>M: GET /api/v1/action/preheat
  M-->>I: status «click to start»
  I->>G: evento ready_to_brew
  M-->>I: status extracción, luego idle
  I->>M: GET /api/v1/history/last
  I->>G: evento shot_finished (rendimiento, tiempo, pico)
```

### Transporte

Solo local: la máquina en el puerto 80 de su red, su API REST y sus eventos Socket.IO. Gladys hace la búsqueda mDNS (el contenedor no puede). Ningún dato sale de su red.

## Dispositivos y funciones

| Función                  | Categoría / tipo               | Unidad   |
| ------------------------ | ------------------------------ | -------- |
| Estado                   | `text` / `text`                | —        |
| Perfil cargado           | `text` / `text`                | —        |
| Temperatura del agua     | `temperature-sensor` / decimal | °C       |
| Presión                  | `pressure-sensor` / decimal    | bar      |
| Báscula (g)              | `counter-sensor` / decimal     | — (g)    |
| Calentador apagado en    | `duration` / entero            | segundos |
| Último shot (g)          | `counter-sensor` / decimal     | — (g)    |
| Duración del último shot | `duration` / decimal           | segundos |
| Shots realizados         | `counter-sensor` / entero      | —        |

Todas las funciones son de solo lectura. Gladys no tiene unidad para los gramos: los pesos son contadores cuyo nombre indica «(g)».

## Disparadores, acciones de escena y widgets

![Ilustración generada de los tres widgets: la cafetera con sus mosaicos, su estado y sus botones, la curva del último shot y los perfiles de la máquina — no es una captura de pantalla](docs/assets/widgets.es.png)

| Tipo       | Clave                | Uso                                                                   |
| ---------- | -------------------- | --------------------------------------------------------------------- |
| Disparador | `shot_started`       | La extracción empieza                                                 |
| Disparador | `ready_to_brew`      | Caliente, espera una pulsación en el dial                             |
| Disparador | `shot_finished`      | Perfil, rendimiento, tiempo, presión máxima, resumen                  |
| Disparador | `machine_message`    | Un mensaje en la pantalla de la máquina                               |
| Disparador | `connection_changed` | Sin respuesta durante 90 s (perdida) o recuperada                     |
| Acción     | `preheat`            | Calentar la máquina                                                   |
| Acción     | `load_profile`       | Por su nombre o su comienzo                                           |
| Acción     | `start_shot`         | Iniciar, o confirmar cuando está lista (requiere el permiso)          |
| Acción     | `stop`, `tare`       | Detener; tarar la báscula                                             |
| Acción     | `purge`              | Hacer una purga (requiere el permiso)                                 |
| Acción     | `last_shot`          | El último shot, para un mensaje o una respuesta de voz                |
| Widget     | `machine`            | Mosaicos, estado, Precalentar, Tarar, Cargar perfil, Iniciar, Detener |
| Widget     | `last_shot`          | La curva del último shot, su rendimiento, tiempo y pico               |
| Widget     | `profiles`           | Los perfiles, el cargado primero, Cargar perfil                       |

Ejemplos: entre semana a las 6:45 → Precalentar → Cargar el perfil «Italian»; cuando está lista para extraer → decir «Su café está listo» en la cocina; cuando termina un shot → enviar `{{triggerEvent.data.summary}}` a su teléfono.

## Requisitos

- Gladys Assistant **5.3.0** o posterior (las instancias más antiguas no pueden instalarla).
- Una cafetera espresso Meticulous en la misma red que Gladys.

## Instalación

- **Desde la tienda**: Integraciones → Meticulous → Instalar.
- **Desde la URL del repositorio**: Integraciones → integración externa → `https://github.com/William-De71/gladys-meticulous`.
- **Modo desarrollador**: ejecute `npm start` con las variables que da Gladys (ver Desarrollo).

## Configuración

| Campo o botón                          | Por defecto | Significado                                              |
| -------------------------------------- | ----------- | -------------------------------------------------------- |
| Buscar las máquinas en la red          | sí          | mDNS `_meticulous._tcp`, al arrancar y en cada búsqueda  |
| Direcciones de las máquinas (opcional) | —           | `meticulous.local, 192.168.1.40` (puerto 80 por defecto) |
| Permitir iniciar un shot               | no          | Inicio y purga desde escenas y widgets                   |
| Idioma de los textos                   | automático  | Nombres de las funciones y textos pasados a las escenas  |
| Probar la conexión                     | —           | Busca las máquinas y muestra lo que responde cada una    |

## Uso

1. Encienda la máquina y pulse **Probar la conexión** (Integraciones → Meticulous → Configuración).
2. **Descubrir**, luego añada la máquina.
3. Añada los widgets **Cafetera espresso**, **Último shot** y **Perfiles de espresso** a un panel.
4. Escriba sus escenas: precalentar por la mañana, un mensaje cuando está lista, un registro de sus shots.

## Desarrollo

```bash
npm install
npm test                       # node --test, nunca toca la red
npm run lint                   # ESLint
npm run format:check           # Prettier
npx github:GladysAssistant/integration-store . --skip-image-check
scripts/build-cover.sh         # cover.jpg desde docs/assets/cover.svg
docs/illustrations/render.sh   # docs/assets/widgets.<idioma>.png
```

En local, el SDK lee `GLADYS_HOST_API_URL`, `GLADYS_INTEGRATION_TOKEN` y `GLADYS_INTEGRATION_SELECTOR` (que da Gladys en modo desarrollador), y la integración lee `TZ` (primera estimación del idioma). `DEBUG=gladys-integration-sdk` muestra los registros del SDK. Sin máquina, el backend emulado oficial reproduce un shot grabado: la imagen `ghcr.io/meticuloushome/meticulous-backend` (ejecútela como lo hace el `docker-compose.yml` de [meticulous-backend](https://github.com/MeticulousHome/meticulous-backend)), luego escriba `127.0.0.1:8080` en «Direcciones de las máquinas».

Las pruebas cubren el cliente REST (direcciones, errores, rechazos, tiempos de espera), el modelo de una máquina (estados, un shot completo, una sesión sin extracción, el shot guardado), los dispositivos (campos que exige el descubrimiento, pares categoría / tipo, unidades, estados), el cliente Socket.IO real contra un servidor Socket.IO real en 127.0.0.1 (eventos, notificaciones, reconexión), los widgets (`validateWidgetContent`), el manifiesto, los cuatro idiomas, el script de release y toda la integración contra el Gladys falso del SDK, una máquina ficticia y sockets falsos (búsqueda, estados, disparadores, acciones, el interruptor de inicio, botones, una máquina perdida, reinicio). `test/structure.test.js` fija todas las claves que guardan los usuarios.

## Proceso de release

![Pipeline de release (ilustración)](docs/assets/release-pipeline.svg)

Cada fusión en `main` lanza la CI y después calcula la versión a partir de los [Conventional Commits](https://www.conventionalcommits.org/es/) desde la última etiqueta: `feat` → menor, `fix` / `perf` → parche, `!` o `BREAKING CHANGE` → mayor (una menor por debajo de 1.0.0); `docs`, `chore`, `ci`, `test`, `style`, `refactor`, `build` solos no publican nada. Se genera la sección del changelog, se sube la etiqueta, se construye la imagen multiarquitectura, luego `main` recibe el commit de release, se crea la GitHub Release y un último job comprueba la imagen pública, el validador de la tienda y el topic.

- El título de la pull request se convierte en el commit squash y luego en la línea del changelog: escríbalo en inglés, para el usuario (`pr-title.yml` lo comprueba). No edite nunca `CHANGELOG.md` a mano.
- La 1.0.0 es una decisión: Actions → Release → Run workflow con `release-as: 1.0.0`. `dry-run` muestra la versión y las notas sin publicar nada.
- **Rama protegida**: unos rulesets exigen una pull request en `main` y bloquean las etiquetas `v*`; solo pasan el mantenedor y las deploy keys. La release sube con la deploy key del entorno `release` (secreto `RELEASE_DEPLOY_KEY`, solo `main`): una ejecución desde otra rama nunca la obtiene. `build.yml` y `github-release.yml` no arrancan con una etiqueta: la release los llama, o láncelos a mano (Actions → Run workflow, con `version` para la imagen) para terminar una release.
- Tras la primera release, haga público el paquete `ghcr.io` (Package settings → Change visibility), o Gladys no podrá descargarlo.

## Solución de problemas

Vea [docs/es.md](docs/es.md#solución-de-problemas). Informe de los problemas con las versiones de Gladys y de la integración, la versión de software de la máquina, el resultado de «Probar la conexión» y los registros de la integración.

## Contribuir

Las issues y pull requests son bienvenidas. Ejecute `npm run format:check && npm run lint && npm test` antes de abrir una pull request, y mantenga sin cambios todos los identificadores externos y las claves guardadas (vea [CLAUDE.md](CLAUDE.md)).

## Seguridad

Vea [SECURITY.md](SECURITY.md): informe de las vulnerabilidades en privado. La API de la máquina no tiene contraseña: cualquiera en su red puede manejarla, con o sin Gladys. Mantenga la máquina en su red local y no abra nunca su puerto a Internet. Iniciar un shot desde Gladys está desactivado por defecto.

## Próximas capturas

Las imágenes de arriba son ilustraciones, no capturas de pantalla. Las capturas reales irán en `docs/assets/screenshots/` (PNG, 1280 × 800): `configuration.png` (búsqueda, interruptor de inicio y «Probar la conexión»), `discovery.png` (la máquina encontrada), `device.png` (sus funciones durante un shot), `scene.png` (el precalentamiento de la mañana).

## Licencia

[Licencia Apache 2.0](LICENSE) — vea también [NOTICE](NOTICE). Los datos del protocolo vienen del backend de código abierto de la máquina (GPL-3.0); no se copió ningún código. Meticulous es una marca de su titular, citada aquí solo para decir con qué máquina funciona la integración. Gracias a la documentación y al SDK de Gladys.
