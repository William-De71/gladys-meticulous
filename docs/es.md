# Meticulous

## Presentación

Esta integración lleva su **cafetera espresso Meticulous** a Gladys. Sigue la máquina en directo (estado, temperatura del agua, presión, báscula, perfil cargado, calentador), guarda el último shot (rendimiento, tiempo, presión máxima, curva) y permite que sus escenas precalienten la máquina, carguen un perfil, taren la báscula, la detengan y, si usted lo autoriza, inicien un shot.

Usos típicos: precalentar la máquina cuando suena el despertador, recibir un aviso de voz cuando está caliente y le espera, registrar cada shot, mostrar la curva del último shot en el panel.

Todo se queda en su red: Gladys habla directamente con la máquina, con la misma API que la aplicación Meticulous. Sin cuenta ni nube.

## Requisitos previos

- Gladys Assistant 5.3.0 o posterior.
- Una cafetera espresso Meticulous conectada a la misma red que Gladys (Wi-Fi configurado en la aplicación Meticulous).
- Opcional: su dirección (`meticulous.local`, o la dirección IP de los ajustes Wi-Fi de la máquina) si la búsqueda no la encuentra.

## Configuración

1. **Buscar las máquinas en la red**: activado por defecto. Gladys recorre la red local (mDNS, servicio `_meticulous._tcp`) al arrancar y en cada búsqueda.
2. **Direcciones de las máquinas**: opcional con la búsqueda. Direcciones separadas por comas, por ejemplo `meticulous.local` o `192.168.1.40` (puerto 80 si no lo indica).
3. **Permitir iniciar un shot**: desactivado por defecto. Gladys siempre puede precalentar, detener, tarar y cargar un perfil; iniciar un shot o una purga hace salir agua, de ahí este interruptor. Actívelo solo si prepara la taza y el café antes de que sus escenas inicien la máquina.
4. **Idioma de los textos**: el idioma de los nombres de las funciones y de los textos pasados a las escenas. Automático sigue el idioma del último widget mostrado.
5. Pulse **Probar la conexión**: la integración busca las máquinas y muestra lo que responde cada una (estado, perfiles, shots).

## Uso

### Dispositivos

Abra **Descubrir**: cada máquina se convierte en un dispositivo de Gladys, con el nombre de la aplicación Meticulous. Todas las funciones son de solo lectura; la máquina se maneja con escenas y con los botones de los widgets.

| Función                  | Significado                                                                                            |
| ------------------------ | ------------------------------------------------------------------------------------------------------ |
| Estado                   | En reposo, Precalentando, Calentando, Lista para extraer, Extrayendo, Terminando, Purga, Sin conexión… |
| Perfil cargado           | El perfil que usará el próximo shot                                                                    |
| Temperatura del agua     | °C                                                                                                     |
| Presión                  | bar, en directo durante un shot                                                                        |
| Báscula (g)              | El peso sobre la báscula, al gramo                                                                     |
| Calentador apagado en    | Segundos hasta que el calentador se apaga solo tras un precalentamiento (0: apagado)                   |
| Último shot (g)          | El rendimiento del último shot                                                                         |
| Duración del último shot | Segundos                                                                                               |
| Shots realizados         | El número de shots guardados por la máquina                                                            |

Durante un shot los valores se envían cada 5 segundos; en reposo, cada minuto. Un cambio de estado se envía al momento.

### Widgets del panel

![Ilustración generada de los tres widgets: la cafetera con sus mosaicos, su estado y sus botones, la curva del último shot y los perfiles de la máquina — no es una captura de pantalla](https://raw.githubusercontent.com/William-De71/gladys-meticulous/main/docs/assets/widgets.es.png)

- **Cafetera espresso**: temperatura del agua, presión y báscula, el estado, el perfil cargado, el calentador y el último shot; botones **Precalentar**, **Tarar**, **Cargar perfil** (elegido en una lista) e **Iniciar** (si está permitido, con confirmación) o **Detener** durante un shot.
- **Último shot**: la curva del último shot (presión, caudal y peso; el peso se divide entre 10 para compartir la escala), su rendimiento, tiempo y presión máxima.
- **Perfiles de espresso**: los perfiles de la máquina, el cargado primero, con su temperatura, peso objetivo y número de shots, y un botón **Cargar perfil**.

Cada widget puede vincularse a una máquina (ajuste «Máquina»); vacío, muestra la primera.

### Escenas

Disparadores:

- **Shot iniciado**: la extracción empieza.
- **Lista para extraer**: el agua está caliente y la máquina espera una pulsación en el dial.
- **Shot terminado**: el shot ha acabado y se ha guardado, con su perfil, rendimiento (g), tiempo (s), presión máxima (bar) y un resumen listo («Italian: 36,2 g en 28 s, hasta 9,1 bar.»).
- **Mensaje de la máquina**: la máquina muestra un mensaje en su pantalla.
- **Conexión perdida o recuperada**: la máquina deja de responder durante 90 segundos (apagada, Wi-Fi) o vuelve a responder.

Acciones: **Precalentar**, **Cargar un perfil** (por su nombre, o su comienzo), **Iniciar un shot** (requiere «Permitir iniciar un shot»; cuando la máquina espera la pulsación, confirma el inicio), **Detener**, **Tarar la báscula**, **Purgar** (requiere «Permitir iniciar un shot») y **Leer el último shot** (para un mensaje o una respuesta de voz).

Ejemplos:

- Entre semana a las 6:45 → Precalentar → Cargar el perfil «Italian».
- Cuando la máquina está lista para extraer → decir «Su cafetera está lista» en la cocina.
- Cuando termina un shot → enviar `{{triggerEvent.data.summary}}` a su teléfono.

### Transporte

Solo local: la integración llega a la máquina por el puerto 80 de su red, la lee con su API REST y recibe sus eventos en directo por Socket.IO (WebSocket). Gladys hace la búsqueda mDNS, que el contenedor de la integración no puede hacer. La API de la máquina no tiene contraseña: cualquiera en su red puede manejarla, con o sin Gladys.

## Solución de problemas

- **«No se encontró ninguna máquina»**: la búsqueda no encontró nada. Compruebe que la máquina está encendida y en la misma red, o escriba su dirección en «Direcciones de las máquinas».
- **«ninguna responde ahora»**: la máquina está apagada o en reposo; la integración se reconecta sola cuando vuelve.
- **«El inicio desde Gladys está desactivado»**: active «Permitir iniciar un shot» en la configuración.
- **«La máquina lo rechazó»**: la máquina está ocupada (no carga un perfil durante un shot) o hay una alarma (un motor sobrecargado debe descansar): mire su pantalla.
- **El peso parece incorrecto**: tare la báscula (botón **Tarar**) con una taza vacía.
- Para informar de un problema: las versiones de Gladys y de la integración, el resultado de «Probar la conexión» y los registros de la integración (Integraciones → Meticulous).
