// -----------------------------------------------------------------------------
// Scene triggers and actions of the Meticulous integration.
//
// Triggers (one event per transition seen live on the socket of the machine;
// nothing is fired for what happened while the integration was not
// connected):
//   - shot_started        the extraction begins;
//   - ready_to_brew       the machine is hot and waits for a push on the dial;
//   - shot_finished       back to idle after an extraction, with the shot
//                         saved in the history (weight, time, peak pressure);
//   - machine_message     a message of the machine (an alarm, a reminder);
//   - connection_changed  the machine stops answering (lost, after a grace
//                         delay) or answers again (back).
// The status, pressure and weights are states: the device features already
// trigger the scenes ("when the pressure is above 10 bar").
//
// Actions: preheat, load a profile, start a shot, stop, tare, purge, read
// the last shot. The keys, fields, options, variables and outputs are forever.
// -----------------------------------------------------------------------------

import { t, formatNumber } from './i18n.js';

const TRIGGERS = {
  SHOT_STARTED: 'shot_started',
  READY: 'ready_to_brew',
  SHOT_FINISHED: 'shot_finished',
  MESSAGE: 'machine_message',
  CONNECTION_CHANGED: 'connection_changed',
};
const SCENE_ACTIONS = {
  PREHEAT: 'preheat',
  LOAD_PROFILE: 'load_profile',
  START: 'start_shot',
  STOP: 'stop',
  TARE: 'tare',
  PURGE: 'purge',
  LAST_SHOT: 'last_shot',
};
const CONNECTION = { LOST: 'lost', BACK: 'back' };

const clip = (value, max) => String(value ?? '').slice(0, max);
const round1 = (value) => (Number.isFinite(value) ? Math.round(value * 10) / 10 : null);

/**
 * @description The summary of a shot, in a language.
 * @param {object} shot - `{ profile, weight, duration, maxPressure }`.
 * @param {string} language - The language.
 * @returns {string} "Italian: 36 g in 28 s, up to 9 bar."
 */
function shotSummary(shot, language) {
  const number = (value) => (Number.isFinite(value) ? formatNumber(value, language) : '—');
  return t('shotSummary', language, {
    profile: shot.profile || 'Meticulous',
    weight: number(shot.weight),
    duration: number(shot.duration),
    pressure: number(shot.maxPressure),
  });
}

/**
 * @description The data of a shot for a trigger or an action output.
 * @param {object} shot - `{ profile, weight, duration, maxPressure, at }`.
 * @param {string} language - The language of the summary.
 * @returns {object} Flat scalar data.
 */
function shotData(shot, language) {
  return {
    profile: clip(shot.profile, 200),
    weight_g: round1(shot.weight),
    duration_s: round1(shot.duration),
    max_pressure_bar: round1(shot.maxPressure),
    summary: clip(shotSummary(shot, language), 300),
  };
}

/**
 * @description The common part of every event of a machine.
 * @param {string} device - The device external id.
 * @param {object} model - The machine.
 * @returns {{device: string, machine: string}} The data.
 */
const common = (device, model) => ({ device, machine: clip(model.name, 100) });

export { TRIGGERS, SCENE_ACTIONS, CONNECTION, shotSummary, shotData, common, clip };
