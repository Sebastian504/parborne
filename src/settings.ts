import { FIELD_SIZES } from './fieldLayout';
import { normalizeFields } from './fields';
import { BIKE_CASSETTES, CHAINRINGS, isGearPreset } from './gearing';
import { DEFAULT_SETTINGS, HISTORY_WINDOWS_MIN, type Settings } from './types';
import { isMaxHr, normalizeZones } from './zones';

const KEY = 'trainer-app.settings';

export function loadSettings(): Settings {
  try {
    const s: Settings = { ...DEFAULT_SETTINGS, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') };
    if (!HISTORY_WINDOWS_MIN.includes(s.historyWindowMin)) {
      s.historyWindowMin = DEFAULT_SETTINGS.historyWindowMin;
    }
    s.fields = normalizeFields(s.fields);
    if (!FIELD_SIZES.includes(s.fieldSize)) s.fieldSize = DEFAULT_SETTINGS.fieldSize;
    s.zones = normalizeZones(s.zones);
    if (!isMaxHr(s.maxHr)) delete s.maxHr;
    // no longer settings; drop them from older saved copies
    delete (s as unknown as Record<string, unknown>).wheelCircumference;
    delete (s as unknown as Record<string, unknown>).gearingMode;
    delete (s as unknown as Record<string, unknown>).fitSubSport;
    delete (s as unknown as Record<string, unknown>).bikeMass;
    delete (s as unknown as Record<string, unknown>).cda;
    delete (s as unknown as Record<string, unknown>).crr;
    // was off by default; `yourGhost` replaces it, on by default (FR-37.5)
    delete (s as unknown as Record<string, unknown>).bestGhost;
    if (s.gearing !== 'virtual' && s.gearing !== 'physical') s.gearing = DEFAULT_SETTINGS.gearing;
    if (!isGearPreset(s.gearPreset)) s.gearPreset = DEFAULT_SETTINGS.gearPreset;
    // only Z1 to Z5 are offered
    if (![1, 2, 3, 4, 5].includes(s.rideZone)) s.rideZone = DEFAULT_SETTINGS.rideZone;
    if (!Object.hasOwn(CHAINRINGS, s.bikeChainrings)) {
      s.bikeChainrings = DEFAULT_SETTINGS.bikeChainrings;
    }
    if (!Object.hasOwn(BIKE_CASSETTES, s.bikeCassette)) {
      s.bikeCassette = DEFAULT_SETTINGS.bikeCassette;
    }
    return s;
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(s: Settings): void {
  localStorage.setItem(KEY, JSON.stringify(s));
}

const KEY_ONBOARDED = 'trainer-app.onboarded';

/**
 * First run: no saved settings and the welcome dialog not seen yet (FR-8.3).
 * `?onboarding` in the address shows it again, for testing.
 */
export function needsOnboarding(): boolean {
  try {
    if (new URLSearchParams(location.search).has('onboarding')) return true;
    return !localStorage.getItem(KEY_ONBOARDED) && !localStorage.getItem(KEY);
  } catch {
    return false;
  }
}

/** The welcome dialog was seen or the settings saved before: the rider has chosen a gearing */
export function wasOnboarded(): boolean {
  try {
    return !!localStorage.getItem(KEY_ONBOARDED) || !!localStorage.getItem(KEY);
  } catch {
    return false;
  }
}

export function markOnboarded(): void {
  try {
    localStorage.setItem(KEY_ONBOARDED, '1');
  } catch {
    // the dialog may show again next time
  }
}
