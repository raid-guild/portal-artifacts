type LivePreset = { name: string; source: string };

const defaults: readonly LivePreset[] = [
  { name: 'Chillsynth', source: 'https://stream.nightride.fm/chillsynth.mp3' },
  { name: 'Nightride', source: 'https://stream.nightride.fm/nightride.mp3' },
  { name: 'Darksynth', source: 'https://stream.nightride.fm/darksynth.mp3' },
];
const key = 'walker-live-radio-v1';

export function parseLivePreset(name: string, source: string): LivePreset | undefined {
  if (source.length > 2048) return;
  try {
    const url = new URL(source.trim());
    if (url.protocol !== 'https:' || url.username || url.password) return;
    return { name: name.trim().slice(0, 36) || url.hostname.slice(0, 36), source: url.href };
  } catch {
    return;
  }
}

export function defaultLivePreset(slot: number) {
  return defaults[slot];
}

export function loadLivePresets() {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(key) ?? 'null');
    if (Array.isArray(saved)) {
      return defaults.map((preset, index) => {
        const choice = saved[index];
        if (typeof choice?.name !== 'string' || typeof choice?.source !== 'string') return preset;
        return parseLivePreset(choice.name, choice.source) ?? preset;
      });
    }
  } catch { /* Storage can be disabled for local files. */ }
  return [...defaults];
}

export function saveLivePresets(presets: readonly LivePreset[]) {
  try {
    localStorage.setItem(key, JSON.stringify(presets));
    return true;
  } catch {
    return false;
  }
}
