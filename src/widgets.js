// -----------------------------------------------------------------------------
// Dashboard widgets, built from what the integration already knows (no
// request to the machine while building):
//
//   - machine:   the status and the loaded profile, the live tiles (water
//                temperature, pressure, scale), the heater and the last
//                shot; buttons Preheat, Tare, Load a profile (a list of the
//                profiles behind a tap), Start (when allowed) or Stop;
//   - last_shot: the curve of the last shot (pressure, flow, weight), its
//                yield, time and peak pressure;
//   - profiles:  the profiles saved on the machine, the loaded one first,
//                with their temperature, target weight and number of shots.
//
// Each widget may be tied to one machine (setting `machine`); empty, it shows
// the first one. The content stays within the budget of the core (8
// components, 1 focal, 6 tiles, 2 texts, 1 status, 4 buttons) and every text
// exists in the four languages (test/widgets.test.js runs
// validateWidgetContent on them).
// -----------------------------------------------------------------------------

import { WIDGET_COLORS } from '@gladysassistant/integration-sdk';
import { statusOf } from './machine.js';
import { machineName } from './device.js';
import { t, all, ago, formatNumber } from './i18n.js';

const WIDGETS = { MACHINE: 'machine', LAST_SHOT: 'last_shot', PROFILES: 'profiles' };
const WIDGET_ACTIONS = {
  PREHEAT: 'preheat',
  TARE: 'tare',
  LOAD_PROFILE: 'load_profile',
  START: 'start',
  STOP: 'stop',
};
const TTL = { MACHINE: 10, LAST_SHOT: 300, PROFILES: 600 };
const MAX_POINTS = 300;
const MAX_CARDS = 8;
const MAX_OPTIONS = 50;

const STATUS_COLOR = {
  offline: WIDGET_COLORS.DANGER,
  idle: WIDGET_COLORS.NEUTRAL,
  preheating: WIDGET_COLORS.WARNING,
  heating: WIDGET_COLORS.WARNING,
  ready: WIDGET_COLORS.SUCCESS,
  pour_water: WIDGET_COLORS.INFO,
  extracting: WIDGET_COLORS.PRIMARY,
  finishing: WIDGET_COLORS.INFO,
  brewing: WIDGET_COLORS.PRIMARY,
  purging: WIDGET_COLORS.INFO,
  homing: WIDGET_COLORS.INFO,
};
// The statuses during which "Stop" makes sense.
const STOPPABLE = ['heating', 'ready', 'pour_water', 'extracting', 'brewing', 'purging'];

const isFahrenheit = (units) => units === 'us' || units === 'imperial';
const round1 = (value) => Math.round(value * 10) / 10;

/**
 * @description A text-only content.
 * @param {string} text - The text.
 * @param {number} [ttl] - Its lifetime, in seconds.
 * @returns {object} The content.
 */
const messageContent = (text, ttl = 30) => ({
  ttl_seconds: ttl,
  components: [{ type: 'text', variant: 'body', text }],
});

/**
 * @description The button that loads a profile, with the list behind a tap.
 * @param {object} model - The machine.
 * @param {string} language - The language.
 * @returns {object|null} The button, null without profiles.
 */
function loadButton(model, language) {
  const options = model.profiles.slice(0, MAX_OPTIONS).map((profile) => ({
    value: profile.id,
    label: all(() => String(profile.name || profile.id).slice(0, 60)),
  }));
  if (options.length === 0) return null;
  return {
    type: 'button',
    label: t('buttonLoad', language),
    icon: 'list',
    style: 'secondary',
    action: {
      key: WIDGET_ACTIONS.LOAD_PROFILE,
      params: { machine: model.key },
      fields: [
        {
          key: 'profile',
          type: 'select',
          required: true,
          label: all('fieldProfile'),
          options,
          default: options.find((o) => o.value === model.profileId)?.value ?? options[0].value,
        },
      ],
    },
  };
}

/**
 * @description The machine widget.
 * @param {object} options - Options.
 * @param {object|null} options.model - The machine.
 * @param {boolean} options.allowBrewing - Starting a shot is allowed.
 * @param {string} options.language - The language.
 * @param {string} [options.units] - metric or us.
 * @param {number} options.now - Now, in ms.
 * @returns {object} The content.
 */
function buildMachineWidget({ model, allowBrewing, language, units = 'metric', now }) {
  if (!model) return messageContent(t('noMachine', language), TTL.MACHINE);
  const status = statusOf(model);
  if (status === 'offline') {
    return {
      ttl_seconds: TTL.MACHINE,
      components: [
        {
          type: 'status',
          items: [
            {
              label: machineName(model).slice(0, 40),
              value: t('status_offline', language),
              color: WIDGET_COLORS.DANGER,
            },
          ],
        },
        {
          type: 'text',
          variant: 'caption',
          text: t('offlineBody', language, { machine: machineName(model) }).slice(0, 80),
        },
      ],
    };
  }
  const components = [];
  if (Number.isFinite(model.temperature)) {
    const value = isFahrenheit(units) ? (model.temperature * 9) / 5 + 32 : model.temperature;
    components.push({
      type: 'value',
      value: round1(value),
      unit: isFahrenheit(units) ? '°F' : '°C',
      label: t('tileTemperature', language),
      icon: 'thermometer',
    });
  }
  components.push({
    type: 'value',
    value: round1(Math.max(0, model.pressure ?? 0)),
    unit: 'bar',
    label: t('tilePressure', language),
    icon: 'activity',
    color: status === 'extracting' ? WIDGET_COLORS.PRIMARY : WIDGET_COLORS.NEUTRAL,
  });
  if (Number.isFinite(model.weight)) {
    components.push({
      type: 'value',
      value: round1(model.weight),
      unit: 'g',
      label: t('tileWeight', language),
      icon: 'disc',
    });
  }
  const rows = [
    {
      label: t('rowStatus', language),
      value: t(`status_${status}`, language),
      color: STATUS_COLOR[status],
    },
  ];
  if (model.profileName) {
    rows.push({
      label: t('rowProfile', language),
      value: model.profileName.slice(0, 40),
      icon: 'coffee',
    });
  }
  if (model.preheatRemaining > 0) {
    rows.push({
      label: t('rowHeater', language),
      value: `${Math.ceil(model.preheatRemaining / 60)} min`,
      icon: 'clock',
      color: WIDGET_COLORS.WARNING,
    });
  }
  if (model.lastShot) {
    const weight = Number.isFinite(model.lastShot.weight)
      ? `${formatNumber(model.lastShot.weight, language)} g · `
      : '';
    rows.push({
      label: t('rowLastShot', language),
      value: `${weight}${ago(model.lastShot.at, now, language)}`.slice(0, 40),
      icon: 'coffee',
    });
  }
  components.push({ type: 'status', items: rows });

  const buttons = [];
  if (status === 'idle' || status === 'preheating') {
    buttons.push({
      type: 'button',
      label: t('buttonPreheat', language),
      icon: 'thermometer',
      style: 'secondary',
      action: { key: WIDGET_ACTIONS.PREHEAT, params: { machine: model.key } },
    });
  }
  buttons.push({
    type: 'button',
    label: t('buttonTare', language),
    icon: 'disc',
    style: 'secondary',
    action: { key: WIDGET_ACTIONS.TARE, params: { machine: model.key } },
  });
  if (status === 'idle' || status === 'preheating') {
    const load = loadButton(model, language);
    if (load) buttons.push(load);
  }
  if (STOPPABLE.includes(status)) {
    buttons.push({
      type: 'button',
      label: t('buttonStop', language),
      icon: 'square',
      style: 'danger',
      action: { key: WIDGET_ACTIONS.STOP, params: { machine: model.key } },
    });
  } else if (allowBrewing && ['idle', 'preheating', 'ready'].includes(status)) {
    buttons.push({
      type: 'button',
      label: t('buttonStart', language),
      icon: 'play',
      style: 'primary',
      action: { key: WIDGET_ACTIONS.START, params: { machine: model.key }, confirm: true },
    });
  }
  if (
    allowBrewing &&
    status === 'ready' &&
    !buttons.some((b) => b.action.key === WIDGET_ACTIONS.START)
  ) {
    buttons.splice(-1, 0, {
      type: 'button',
      label: t('buttonStart', language),
      icon: 'play',
      style: 'primary',
      action: { key: WIDGET_ACTIONS.START, params: { machine: model.key }, confirm: true },
    });
  }
  components.push(...buttons.slice(0, 4));
  return { ttl_seconds: TTL.MACHINE, components };
}

/**
 * @description At most `max` points, evenly picked, the last one kept.
 * @param {object[]} points - The points.
 * @param {number} max - The limit.
 * @returns {object[]} The points.
 */
function thin(points, max) {
  if (points.length <= max) return points;
  const step = (points.length - 1) / (max - 1);
  return Array.from({ length: max }, (_, i) => points[Math.round(i * step)]);
}

/**
 * @description The last shot widget.
 * @param {object} options - Options.
 * @param {object|null} options.model - The machine.
 * @param {string} options.language - The language.
 * @param {number} options.now - Now, in ms.
 * @returns {object} The content.
 */
function buildLastShotWidget({ model, language, now }) {
  if (!model) return messageContent(t('noMachine', language), TTL.LAST_SHOT);
  const shot = model.lastShot;
  if (!shot) return messageContent(t('noShot', language), TTL.LAST_SHOT);
  const components = [
    {
      type: 'text',
      variant: 'caption',
      text: t('shotCaption', language, {
        profile: shot.profile || machineName(model),
        when: ago(shot.at, now, language),
      }).slice(0, 80),
    },
  ];
  if (Number.isFinite(shot.weight)) {
    components.push({
      type: 'value',
      value: round1(shot.weight),
      unit: 'g',
      label: t('tileYield', language),
      icon: 'coffee',
      color:
        Number.isFinite(shot.targetWeight) && Math.abs(shot.weight - shot.targetWeight) > 3
          ? WIDGET_COLORS.WARNING
          : WIDGET_COLORS.NEUTRAL,
    });
  }
  if (Number.isFinite(shot.duration)) {
    components.push({
      type: 'value',
      value: round1(shot.duration),
      unit: 's',
      label: t('tileTime', language),
      icon: 'clock',
    });
  }
  if (Number.isFinite(shot.maxPressure)) {
    components.push({
      type: 'value',
      value: round1(shot.maxPressure),
      unit: 'bar',
      label: t('tilePeak', language),
      icon: 'activity',
    });
  }
  // The curve is placed at the time of the shot: the core wants dates.
  const start = shot.at ?? now;
  const points = thin(shot.curve, MAX_POINTS);
  const series = [
    ['seriesPressure', (p) => p.pressure],
    ['seriesFlow', (p) => p.flow],
    // Grams divided by ten share the axis of the bars and ml/s.
    ['seriesWeight', (p) => (p.weight === null ? null : p.weight / 10)],
  ]
    .map(([name, pick]) => ({
      name: t(name, language),
      points: points
        .filter((p) => Number.isFinite(pick(p)))
        .map((p) => ({ t: new Date(start + p.ms).toISOString(), v: round1(Math.max(0, pick(p))) })),
    }))
    .filter((serie) => serie.points.length > 1);
  if (series.length > 0) components.push({ type: 'chart', chart_type: 'line', series });
  return { ttl_seconds: TTL.LAST_SHOT, components };
}

/**
 * @description The profiles widget.
 * @param {object} options - Options.
 * @param {object|null} options.model - The machine.
 * @param {string} options.language - The language.
 * @returns {object} The content.
 */
function buildProfilesWidget({ model, language }) {
  if (!model) return messageContent(t('noMachine', language), TTL.PROFILES);
  if (model.profiles.length === 0) return messageContent(t('noProfile', language), TTL.PROFILES);
  const counts = new Map((model.shotsByProfile ?? []).map((entry) => [entry.name, entry.count]));
  const ordered = [
    ...model.profiles.filter((p) => p.id === model.profileId),
    ...model.profiles.filter((p) => p.id !== model.profileId),
  ].slice(0, MAX_CARDS);
  const items = ordered.map((profile) => {
    const count = counts.get(profile.name);
    const subtitle = [
      Number.isFinite(profile.temperature)
        ? `${formatNumber(profile.temperature, language)} °C`
        : '',
      Number.isFinite(profile.final_weight)
        ? `${formatNumber(profile.final_weight, language)} g`
        : '',
    ]
      .filter(Boolean)
      .join(' · ');
    return {
      title: String(profile.name || profile.id).slice(0, 60),
      ...(subtitle ? { subtitle } : {}),
      ...(profile.id === model.profileId
        ? { badge: { text: t('badgeLoaded', language).slice(0, 16), color: WIDGET_COLORS.SUCCESS } }
        : Number.isFinite(count)
          ? {
              badge: {
                text: t('shotsCount', language, { n: count }).slice(0, 16),
                color: WIDGET_COLORS.NEUTRAL,
              },
            }
          : {}),
      ...(profile.author
        ? { description: t('profileBy', language, { author: profile.author }).slice(0, 2000) }
        : {}),
    };
  });
  const components = [{ type: 'card-list', display: 'list', items }];
  if (statusOf(model) === 'idle' || statusOf(model) === 'preheating') {
    const load = loadButton(model, language);
    if (load) components.push(load);
  }
  return { ttl_seconds: TTL.PROFILES, components };
}

export {
  WIDGETS,
  WIDGET_ACTIONS,
  TTL,
  messageContent,
  buildMachineWidget,
  buildLastShotWidget,
  buildProfilesWidget,
};
