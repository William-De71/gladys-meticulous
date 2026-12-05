// -----------------------------------------------------------------------------
// Texts of the integration, in English, French, German and Spanish (English
// fallback).
//
// The manifest carries its own labels; these are the texts the code writes at
// runtime: feature names, statuses, widget contents, toasts, scene texts,
// messages of the Configuration screen. Vocabulary of the Gladys interface
// (appareil / Gerät / dispositivo) and of espresso lovers (shot, extraction,
// préinfusion, tarer / tarieren / tarar, purge / Spülen / purga).
// -----------------------------------------------------------------------------

const LANGUAGES = ['en', 'fr', 'de', 'es'];

const TEXTS = {
  // Statuses (machine.js STATUSES).
  status_offline: { en: 'Offline', fr: 'Hors ligne', de: 'Offline', es: 'Sin conexión' },
  status_idle: { en: 'Idle', fr: 'Au repos', de: 'Bereit', es: 'En reposo' },
  status_preheating: { en: 'Preheating', fr: 'Préchauffage', de: 'Vorheizen', es: 'Precalentando' },
  status_heating: { en: 'Heating', fr: 'Chauffe', de: 'Heizt auf', es: 'Calentando' },
  status_ready: {
    en: 'Ready to brew',
    fr: 'Prête à extraire',
    de: 'Bereit zum Bezug',
    es: 'Lista para extraer',
  },
  status_pour_water: {
    en: 'Pour water',
    fr: 'Versez l’eau',
    de: 'Wasser eingießen',
    es: 'Vierta el agua',
  },
  status_extracting: { en: 'Extracting', fr: 'Extraction', de: 'Bezug läuft', es: 'Extrayendo' },
  status_finishing: { en: 'Finishing', fr: 'Fin du shot', de: 'Abschluss', es: 'Terminando' },
  status_brewing: { en: 'Brewing', fr: 'En cours', de: 'Läuft', es: 'En curso' },
  status_purging: { en: 'Purging', fr: 'Purge', de: 'Spülen', es: 'Purga' },
  status_homing: {
    en: 'Homing',
    fr: 'Retour au repos',
    de: 'Referenzfahrt',
    es: 'Volviendo a origen',
  },

  // Feature names (the machine name comes first: "Meticulous – Pressure").
  feature_status: { en: 'Status', fr: 'État', de: 'Status', es: 'Estado' },
  feature_profile: {
    en: 'Loaded profile',
    fr: 'Profil chargé',
    de: 'Geladenes Profil',
    es: 'Perfil cargado',
  },
  feature_temperature: {
    en: 'Water temperature',
    fr: 'Température de l’eau',
    de: 'Wassertemperatur',
    es: 'Temperatura del agua',
  },
  feature_pressure: { en: 'Pressure', fr: 'Pression', de: 'Druck', es: 'Presión' },
  feature_weight: {
    en: 'Scale (g)',
    fr: 'Balance (g)',
    de: 'Waage (g)',
    es: 'Báscula (g)',
  },
  feature_preheat_remaining: {
    en: 'Heater off in',
    fr: 'Arrêt de la chauffe dans',
    de: 'Heizung aus in',
    es: 'Calentador apagado en',
  },
  feature_last_shot_weight: {
    en: 'Last shot (g)',
    fr: 'Dernier shot (g)',
    de: 'Letzter Bezug (g)',
    es: 'Último shot (g)',
  },
  feature_last_shot_duration: {
    en: 'Last shot duration',
    fr: 'Durée du dernier shot',
    de: 'Dauer des letzten Bezugs',
    es: 'Duración del último shot',
  },
  feature_total_shots: {
    en: 'Shots made',
    fr: 'Shots réalisés',
    de: 'Bezüge gesamt',
    es: 'Shots realizados',
  },

  // Widgets.
  rowStatus: { en: 'Status', fr: 'État', de: 'Status', es: 'Estado' },
  rowProfile: { en: 'Profile', fr: 'Profil', de: 'Profil', es: 'Perfil' },
  rowHeater: { en: 'Heater off in', fr: 'Arrêt chauffe', de: 'Heizung aus in', es: 'Apagado en' },
  rowLastShot: { en: 'Last shot', fr: 'Dernier shot', de: 'Letzter Bezug', es: 'Último shot' },
  tileTemperature: { en: 'Water', fr: 'Eau', de: 'Wasser', es: 'Agua' },
  tilePressure: { en: 'Pressure', fr: 'Pression', de: 'Druck', es: 'Presión' },
  tileWeight: { en: 'Scale', fr: 'Balance', de: 'Waage', es: 'Báscula' },
  tileFlow: { en: 'Flow', fr: 'Débit', de: 'Durchfluss', es: 'Caudal' },
  tileYield: { en: 'Yield', fr: 'Rendement', de: 'Ertrag', es: 'Rendimiento' },
  tileTime: { en: 'Time', fr: 'Durée', de: 'Zeit', es: 'Tiempo' },
  tilePeak: { en: 'Peak', fr: 'Pic', de: 'Spitze', es: 'Pico' },
  seriesPressure: {
    en: 'Pressure (bar)',
    fr: 'Pression (bar)',
    de: 'Druck (bar)',
    es: 'Presión (bar)',
  },
  seriesFlow: { en: 'Flow (ml/s)', fr: 'Débit (ml/s)', de: 'Fluss (ml/s)', es: 'Caudal (ml/s)' },
  seriesWeight: {
    en: 'Weight (g ÷ 10)',
    fr: 'Poids (g ÷ 10)',
    de: 'Gewicht (g ÷ 10)',
    es: 'Peso (g ÷ 10)',
  },
  buttonPreheat: { en: 'Preheat', fr: 'Préchauffer', de: 'Vorheizen', es: 'Precalentar' },
  buttonTare: { en: 'Tare', fr: 'Tarer', de: 'Tarieren', es: 'Tarar' },
  buttonStart: { en: 'Start', fr: 'Démarrer', de: 'Starten', es: 'Iniciar' },
  buttonStop: { en: 'Stop', fr: 'Arrêter', de: 'Stoppen', es: 'Detener' },
  buttonLoad: {
    en: 'Load a profile',
    fr: 'Charger un profil',
    de: 'Profil laden',
    es: 'Cargar perfil',
  },
  fieldProfile: { en: 'Profile', fr: 'Profil', de: 'Profil', es: 'Perfil' },
  noMachine: {
    en: 'No Meticulous machine yet: check the configuration of the integration.',
    fr: 'Aucune machine Meticulous pour l’instant : vérifiez la configuration de l’intégration.',
    de: 'Noch keine Meticulous-Maschine: prüfe die Konfiguration der Integration.',
    es: 'Todavía no hay ninguna máquina Meticulous: compruebe la configuración de la integración.',
  },
  noShot: {
    en: 'No shot yet on this machine.',
    fr: 'Aucun shot sur cette machine pour l’instant.',
    de: 'Noch kein Bezug auf dieser Maschine.',
    es: 'Todavía no hay ningún shot en esta máquina.',
  },
  noProfile: {
    en: 'No profile saved on this machine.',
    fr: 'Aucun profil enregistré sur cette machine.',
    de: 'Kein Profil auf dieser Maschine gespeichert.',
    es: 'No hay ningún perfil guardado en esta máquina.',
  },
  offlineBody: {
    en: '{machine} does not answer: is it on and on the network?',
    fr: '{machine} ne répond pas : est-elle allumée et sur le réseau ?',
    de: '{machine} antwortet nicht: Ist sie eingeschaltet und im Netzwerk?',
    es: '{machine} no responde: ¿está encendida y en la red?',
  },
  shotCaption: {
    en: '{profile} · {when}',
    fr: '{profile} · {when}',
    de: '{profile} · {when}',
    es: '{profile} · {when}',
  },
  profileSubtitle: {
    en: '{temperature} °C · {weight} g',
    fr: '{temperature} °C · {weight} g',
    de: '{temperature} °C · {weight} g',
    es: '{temperature} °C · {weight} g',
  },
  profileBy: { en: 'By {author}', fr: 'Par {author}', de: 'Von {author}', es: 'Por {author}' },
  badgeLoaded: { en: 'Loaded', fr: 'Chargé', de: 'Geladen', es: 'Cargado' },
  shotsCount: { en: '{n} shots', fr: '{n} shots', de: '{n} Bezüge', es: '{n} shots' },

  // Toasts and action results.
  toastPreheat: {
    en: 'Preheating {machine}.',
    fr: 'Préchauffage de {machine}.',
    de: '{machine} heizt vor.',
    es: 'Precalentando {machine}.',
  },
  toastTare: {
    en: 'Scale of {machine} tared.',
    fr: 'Balance de {machine} tarée.',
    de: 'Waage von {machine} tariert.',
    es: 'Báscula de {machine} tarada.',
  },
  toastStart: {
    en: 'Shot started on {machine}.',
    fr: 'Shot lancé sur {machine}.',
    de: 'Bezug auf {machine} gestartet.',
    es: 'Shot iniciado en {machine}.',
  },
  toastStop: {
    en: '{machine} stopped.',
    fr: '{machine} arrêtée.',
    de: '{machine} gestoppt.',
    es: '{machine} detenida.',
  },
  toastPurge: {
    en: 'Purge started on {machine}.',
    fr: 'Purge lancée sur {machine}.',
    de: 'Spülen auf {machine} gestartet.',
    es: 'Purga iniciada en {machine}.',
  },
  toastLoaded: {
    en: '“{profile}” loaded on {machine}.',
    fr: '« {profile} » chargé sur {machine}.',
    de: '„{profile}“ auf {machine} geladen.',
    es: '«{profile}» cargado en {machine}.',
  },
  toastBrewingOff: {
    en: 'Starting from Gladys is off: turn on “Allow starting a shot” in the configuration.',
    fr: 'Démarrage depuis Gladys désactivé : activez « Autoriser le lancement d’un shot » dans la configuration.',
    de: 'Start aus Gladys ist aus: aktiviere „Start eines Bezugs erlauben“ in der Konfiguration.',
    es: 'El inicio desde Gladys está desactivado: active «Permitir iniciar un shot» en la configuración.',
  },
  toastFailed: {
    en: 'The machine refused: {error}',
    fr: 'La machine a refusé : {error}',
    de: 'Die Maschine hat abgelehnt: {error}',
    es: 'La máquina lo rechazó: {error}',
  },
  toastUnknownProfile: {
    en: 'No profile “{profile}” on {machine}.',
    fr: 'Aucun profil « {profile} » sur {machine}.',
    de: 'Kein Profil „{profile}“ auf {machine}.',
    es: 'No hay ningún perfil «{profile}» en {machine}.',
  },

  // Scene texts.
  shotSummary: {
    en: '{profile}: {weight} g in {duration} s, up to {pressure} bar.',
    fr: '{profile} : {weight} g en {duration} s, jusqu’à {pressure} bar.',
    de: '{profile}: {weight} g in {duration} s, bis {pressure} bar.',
    es: '{profile}: {weight} g en {duration} s, hasta {pressure} bar.',
  },

  // Configuration screen.
  statusNoMachine: {
    en: 'No machine found: type its address (meticulous.local or its IP address) or check that discovery is on.',
    fr: 'Aucune machine trouvée : saisissez son adresse (meticulous.local ou son adresse IP) ou vérifiez que la découverte est activée.',
    de: 'Keine Maschine gefunden: Gib ihre Adresse ein (meticulous.local oder ihre IP-Adresse) oder prüfe, ob die Suche aktiv ist.',
    es: 'No se encontró ninguna máquina: escriba su dirección (meticulous.local o su dirección IP) o compruebe que la búsqueda está activada.',
  },
  statusOk: {
    en: '{connected} of {machines} machine(s) connected.',
    fr: '{connected} machine(s) connectée(s) sur {machines}.',
    de: '{connected} von {machines} Maschine(n) verbunden.',
    es: '{connected} de {machines} máquina(s) conectada(s).',
  },
  statusNoneConnected: {
    en: '{machines} machine(s) known, none answers right now (switched off?).',
    fr: '{machines} machine(s) connue(s), aucune ne répond pour l’instant (éteinte ?).',
    de: '{machines} Maschine(n) bekannt, keine antwortet gerade (ausgeschaltet?).',
    es: '{machines} máquina(s) conocida(s), ninguna responde ahora (¿apagada?).',
  },
  testLine: {
    en: '{machine} ({address}): {status}, {profiles} profile(s), {shots} shot(s).',
    fr: '{machine} ({address}) : {status}, {profiles} profil(s), {shots} shot(s).',
    de: '{machine} ({address}): {status}, {profiles} Profil(e), {shots} Bezug/Bezüge.',
    es: '{machine} ({address}): {status}, {profiles} perfil(es), {shots} shot(s).',
  },
  testUnreachable: {
    en: '{address}: no answer ({error}).',
    fr: '{address} : pas de réponse ({error}).',
    de: '{address}: keine Antwort ({error}).',
    es: '{address}: sin respuesta ({error}).',
  },

  never: { en: 'never', fr: 'jamais', de: 'nie', es: 'nunca' },
  justNow: { en: 'just now', fr: "à l'instant", de: 'gerade eben', es: 'ahora mismo' },
  minutesAgo: { en: '{n} min ago', fr: 'il y a {n} min', de: 'vor {n} Min.', es: 'hace {n} min' },
  hoursAgo: { en: '{n} h ago', fr: 'il y a {n} h', de: 'vor {n} Std.', es: 'hace {n} h' },
  daysAgo: { en: '{n} d ago', fr: 'il y a {n} j', de: 'vor {n} T.', es: 'hace {n} d' },
};

/**
 * @description Whether a value is one of the languages of the integration.
 * @param {unknown} language - The value.
 * @returns {boolean} A language.
 */
const isLanguage = (language) => LANGUAGES.includes(language);

/**
 * @description A text in a language (English fallback), with its
 * substitutions.
 * @param {string} key - The TEXTS key.
 * @param {string} language - The language.
 * @param {object} [values] - The substitutions.
 * @returns {string} The text.
 * @example
 * t('minutesAgo', 'fr', { n: 3 }); // -> 'il y a 3 min'
 */
function t(key, language, values = {}) {
  const entry = TEXTS[key];
  if (!entry) return key;
  const template = entry[language] ?? entry.en;
  return template.replace(/\{(\w+)\}/g, (_, name) => String(values[name] ?? ''));
}

/**
 * @description The text in every language, for a multi-language message.
 * @param {string|Function} key - The TEXTS key, or `(language) => string`.
 * @param {object} [values] - The substitutions.
 * @returns {{ en: string, fr: string, de: string, es: string }} The message.
 */
function all(key, values = {}) {
  return Object.fromEntries(
    LANGUAGES.map((language) => [
      language,
      typeof key === 'function' ? key(language) : t(key, language, values),
    ]),
  );
}

const locale = (language) => (isLanguage(language) ? language : 'en');

/**
 * @description A number written in a language ("20,5", "20.5").
 * @param {number} n - The number.
 * @param {string} language - The language.
 * @param {number} [digits] - The fraction digits at most.
 * @returns {string} The text.
 */
const formatNumber = (n, language, digits = 1) =>
  new Intl.NumberFormat(locale(language), { maximumFractionDigits: digits }).format(n);

/**
 * @description How long ago an instant was: "just now", "12 min ago".
 * @param {number|null} at - The instant, in ms (null: never).
 * @param {number} now - Now, in ms.
 * @param {string} language - The language.
 * @returns {string} The text.
 */
function ago(at, now, language) {
  if (!at) return t('never', language);
  const minutes = Math.floor((now - at) / 60000);
  if (minutes < 1) return t('justNow', language);
  if (minutes < 60) return t('minutesAgo', language, { n: minutes });
  const hours = Math.floor(minutes / 60);
  if (hours < 48) return t('hoursAgo', language, { n: hours });
  return t('daysAgo', language, { n: Math.floor(hours / 24) });
}

export { LANGUAGES, TEXTS, isLanguage, t, all, formatNumber, ago };
