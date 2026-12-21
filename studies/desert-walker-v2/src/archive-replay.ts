import type { Ending } from './ending-credits';
import { executiveCues } from './gardener-call';
import { graftCues } from './graft-call';
import { labRecordingSpeaker } from './lab-evidence';
import { labLines } from './lab-lines';
import type { Journey, Slot } from './saves';
import { oasisX, oasisZ, parkClearance, shorePoint } from './shore';
import gardenerCall from './gardener-call.mp3?url';
import graftCall from './graft-call.mp3?url';
import labCall from './lab-call.mp3?url';
import landingCall from './landing-call.mp3?url';
import retrievalCall from './retrieval-call.mp3?url';
import roamerCall from './roamer-call.mp3?url';
import relayCall from './survey-relay.mp3?url';
import labPortrait from './lab-signal.webp?url';
import './archive-replay.css';

export function hasEnding({ journey }: Slot, ending: Ending): boolean {
  const log = journey.fieldLog;
  if (ending === 'contract') return !!log?.contractFulfilled;
  if (ending === 'gardener') return log?.chapter?.culture?.gardenerFrom !== undefined;
  return ending === 'graft' && !!log?.grafted;
}

export function replayJourney(slot: Slot, ending: Ending): Journey | undefined {
  if (!hasEnding(slot, ending)) return;
  const journey = structuredClone(slot.journey);
  const log = journey.fieldLog!;
  journey.storm = 0;
  journey.flow = false;
  journey.radio.live = false;
  if (ending !== 'graft') {
    delete log.grafted;
    delete log.graftTrail;
  }
  if (ending === 'contract') {
    // The retrieval camera and airship keys are relative to the lake. Give
    // replays a shore berth regardless of where the real journey is parked.
    const point = shorePoint(0, parkClearance + 2);
    journey.pose = { x: oasisX + point.x, z: oasisZ + point.z, yaw: Math.PI };
    journey.arrived = true;
    if (log.chapter) delete log.chapter.culture;
  }
  return journey;
}

type Recording = { id: string; title: string; audio?: string; lines: readonly string[]; picture?: string };
const landing: Recording = { id: 'landing', title: 'Tyrell · Landing orders', audio: landingCall, lines: [
  'Contract surveyor, this is Tyrell Control.',
  'Your Survey Walker, model X19, has landed on AdaCol2.',
  'Chart the line to Sirocco Oasis. Verify surface water.',
  'Do not stray from your course.',
  'Your original nondisclosure agreement covers everything you see.',
] };
const plume: Recording = { id: 'plume', title: 'Survey Control · Smoke plume advisory', audio: relayCall, lines: [
  'Survey Control. Please disregard the smoke plume at bearing zero two five from the landing zone.',
  'Straying off course may result in early retrieval and termination.',
] };
const roamer: Recording = { id: 'roamer', title: 'Autonomous Walker · Route loop', audio: roamerCall, lines: [
  'Survey Walker X-19. Unit 23. Autonomous navigation engaged.',
  'Delivery authorization confirmed. Destination… Laboratory Seven.',
  'Awaiting clearance. Clearance not received. Repeating route.',
  'Cycle… forty-seven thousand, six hundred and twelve.',
] };
const lab: Recording = { id: 'lab', title: 'Lab 7 · ' + labRecordingSpeaker, audio: labCall,
  lines: labLines.map(line => line.text), picture: labPortrait };
const retrieval: Recording = { id: 'retrieval', title: 'Tyrell · Retrieval approval', audio: retrievalCall, lines: [
  'Survey received. Settlement window approved. Prepare for retrieval.',
] };
const enforcement: Recording = { id: 'enforcement', title: 'Tyrell · Executive transmission', audio: gardenerCall,
  lines: executiveCues.map(cue => cue.caption).filter(Boolean) };
const colony: Recording = { id: 'colony', title: 'Independent Colony 043 · Public relay reply', lines: [
  'We have been without rain for eleven years.',
  'Thank you.',
] };
const quarantine: Recording = { id: 'quarantine', title: 'Tyrell · Quarantine order', audio: graftCall,
  lines: graftCues.map(cue => cue.caption).filter(Boolean) };

function recordings(slot: Slot): Recording[] {
  const log = slot.journey.fieldLog;
  const entries = [landing];
  if (log?.relayReceived) entries.push(plume);
  if (log?.roamerSurveyed) entries.push(roamer);
  if (log?.labRecording) entries.push(lab);
  if (hasEnding(slot, 'contract')) entries.push(retrieval);
  if (hasEnding(slot, 'gardener')) entries.push(enforcement, colony);
  if (hasEnding(slot, 'graft')) entries.push(quarantine);
  return entries;
}

export function archiveTransmissions(slot: Slot): { id: string; title: string }[] {
  return recordings(slot).map(({ id, title }) => ({ id, title }));
}

export function playArchiveTransmission(host: HTMLElement, slot: Slot, id: string): () => void {
  const recording = recordings(slot).find(entry => entry.id === id);
  if (!recording) return () => {};
  const panel = document.createElement('section');
  panel.className = 'archive-recording';
  const title = document.createElement('h4');
  title.textContent = recording.title;
  const audio = recording.audio ? document.createElement('audio') : undefined;
  if (audio) {
    audio.src = recording.audio!;
    audio.controls = true;
    audio.preload = 'none';
    audio.setAttribute('aria-label', recording.title);
  }
  const transcript = document.createElement('details');
  const summary = document.createElement('summary');
  summary.textContent = 'Transcript';
  transcript.open = !audio;
  transcript.append(summary);
  for (const line of recording.lines) {
    const item = document.createElement('p');
    item.textContent = line;
    transcript.append(item);
  }
  panel.append(title);
  if (recording.picture) {
    const portrait = document.createElement('img');
    portrait.src = recording.picture;
    portrait.alt = labRecordingSpeaker + ' in front of the Laboratory Seven tanks.';
    panel.append(portrait);
  }
  if (audio) panel.append(audio);
  panel.append(transcript);
  host.append(panel);
  return () => {
    if (audio) {
      audio.pause();
      audio.removeAttribute('src');
      audio.load();
    }
    panel.remove();
  };
}
