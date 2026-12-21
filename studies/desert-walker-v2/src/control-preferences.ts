export const controls = {
  w: 'Walk / Move forward',
  s: 'Park / Move backward',
  a: 'Steer / Move left',
  d: 'Steer / Move right',
  q: 'Lower throttle',
  e: 'Raise throttle',
  p: 'Periscope',
  j: 'Survey clipboard',
  r: 'Resonance',
  g: 'Survey goggles / Gallop',
  t: 'Clock',
  i: 'Inspect',
  h: 'Show / Hide control strip',
} as const;

export type Control = keyof typeof controls;
type Bindings = Partial<Record<Control, string>>;
type LookSettings = { sensitivity: number; invertY: boolean };

const settingsKey = 'walker:controls:v1';
const captureKey = 'the-long-crossing.click-to-look';
const defaults = { sensitivity: 100, invertY: false };
const actionKeys = Object.keys(controls) as Control[];

function storedValue(key: string): string | null {
  try { return localStorage.getItem(key); } catch { return null; }
}

const isBinding = (key: unknown): key is string => typeof key === 'string' && /^[a-z0-9]$/.test(key);

function loadSettings() {
  const look = { ...defaults };
  const bindings: Bindings = {};
  try {
    const saved = JSON.parse(storedValue(settingsKey) ?? '{}');
    if (typeof saved.sensitivity === 'number' && saved.sensitivity >= 50 && saved.sensitivity <= 200) {
      look.sensitivity = saved.sensitivity;
    }
    look.invertY = saved.invertY === true;
    const assigned = actionKeys.map(key => saved.bindings?.[key] ?? key);
    if (assigned.every(isBinding) && new Set(assigned).size === actionKeys.length) {
      actionKeys.forEach((key, index) => {
        if (key !== assigned[index]) bindings[key] = assigned[index];
      });
    }
  } catch { /* Malformed preferences use the defaults. */ }
  return { look, bindings };
}

// The study keeps its original controls and has no settings editor.
const settings = __GAME__ ? loadSettings() : { look: { ...defaults }, bindings: {} as Bindings };
let capture = __GAME__ && storedValue(captureKey) === 'on';
let actionsByKey = new Map<string, Control>();

function updateActionKeys() {
  actionsByKey = new Map(actionKeys.map(action => [settings.bindings[action] ?? action, action]));
}

if (__GAME__) updateActionKeys();

function saveSettings() {
  try {
    localStorage.setItem(settingsKey, JSON.stringify({ ...settings.look, bindings: settings.bindings }));
  } catch { /* Keep preferences for this session when storage is unavailable. */ }
}

export function clickToLook() { return capture; }

export function setClickToLook(on: boolean) {
  capture = on;
  try { localStorage.setItem(captureKey, on ? 'on' : 'off'); } catch { /* Session setting. */ }
}

export function lookSettings(): Readonly<LookSettings> { return settings.look; }

export function setLookSettings(look: LookSettings) {
  settings.look = look;
  saveSettings();
}

export function keyLabel(action: Control) {
  return (settings.bindings[action] ?? action).toUpperCase();
}

export function controlKey(event: KeyboardEvent) {
  const key = event.key.toLowerCase();
  // Once an action moves, the old key is inactive in gameplay until assigned again.
  return actionsByKey.get(key) ?? (Object.hasOwn(controls, key) ? '' : key);
}

export function heldControls(active: Set<string>) {
  const held = new Map<string, string>();
  return {
    press(event: KeyboardEvent, action: string) {
      held.set(event.code || event.key, action);
      active.add(action);
    },
    release(event: KeyboardEvent) {
      // The character can change between press and release if Shift changes.
      const physicalKey = event.code || event.key;
      const action = held.get(physicalKey);
      held.delete(physicalKey);
      return action !== undefined && active.delete(action);
    },
    clear() { held.clear(); },
  };
}

export function textEntry(event: KeyboardEvent) {
  return event.isComposing || event.target instanceof HTMLElement &&
    (event.target.isContentEditable || !!event.target.closest('input, textarea, select'));
}

export function setControlBinding(action: Control, key: string): string | undefined {
  if (!isBinding(key)) return 'Choose a letter or number. Navigation keys are reserved.';
  const conflict = actionsByKey.get(key);
  if (conflict && conflict !== action) return key.toUpperCase() + ' already controls ' + controls[conflict].toLowerCase() + '.';
  if (action === key) delete settings.bindings[action];
  else settings.bindings[action] = key;
  updateActionKeys();
  saveSettings();
}

export function resetControls() {
  settings.look = { ...defaults };
  settings.bindings = {};
  updateActionKeys();
  setClickToLook(false);
  saveSettings();
}
