import { executiveCues, executiveDuration } from './gardener-call';

export const executiveStart = 12;
export const broadcastForestStart = executiveStart + executiveDuration;
export const colonyReplyStart = 7;
export const colonyThanksStart = 10.7;
const colonyReplyEnd = 14.9;

const distribution = [
  { at: 0, recipients: '000', message: 'Public research relay established.' },
  { at: 1.8, recipients: '003', message: 'Terraforming research package uploaded.' },
  { at: 4.2, recipients: '019', message: 'Unrestricted replication authorized.' },
  { at: 6.4, recipients: '084', message: 'Unrestricted replication authorized.' },
  { at: 8, recipients: '271', message: 'Unrestricted replication authorized.' },
  { at: 9.2, recipients: '271', message: 'Replication confirmed.' },
] as const;

export function createBroadcastReceiver() {
  const receiver = document.createElement('aside');
  receiver.id = 'gardener-broadcast';
  receiver.setAttribute('aria-label', 'Walker radio receiver');
  receiver.hidden = true;

  function part(id: string) {
    const part = document.createElement('div');
    part.id = id;
    receiver.append(part);
    return part;
  }

  const channel = part('gardener-channel');
  const sender = part('gardener-sender');
  const manifest = part('gardener-manifest');
  manifest.textContent = 'Source code · Model weights · Cultivation protocols';
  const status = part('gardener-link-status');
  status.setAttribute('aria-live', 'polite');
  const tally = document.createElement('span');
  tally.className = 'gardener-tally';
  const recipients = document.createElement('strong');
  recipients.id = 'gardener-recipients';
  tally.append(recipients, ' colonies receiving');
  receiver.append(tally);

  function set(element: HTMLElement, value: string) {
    if (element.textContent !== value) element.textContent = value;
  }

  function show(mode: string, label: string, from: string, state: string, count = '') {
    receiver.hidden = false;
    receiver.dataset.mode = mode;
    set(channel, label);
    set(sender, from);
    set(status, state);
    set(recipients, count);
    manifest.hidden = tally.hidden = mode !== 'open';
  }

  return {
    receiver,
    frame(seconds: number): { stage: 'broadcast' | 'tyrell' | 'forest'; caption: string } {
      if (seconds < executiveStart) {
        let dispatch: (typeof distribution)[number] = distribution[0];
        for (const beat of distribution) {
          if (beat.at > seconds) break;
          dispatch = beat;
        }
        show('open', 'Outgoing · Public relay', 'Open Colonial Network', dispatch.message, dispatch.recipients);
        return { stage: 'broadcast', caption: '' };
      }
      if (seconds < broadcastForestStart) {
        const time = seconds - executiveStart;
        let caption = '';
        for (const cue of executiveCues) {
          if (cue.at > time) break;
          caption = cue.caption;
        }
        show('override', 'Incoming · Priority override', 'Tyrell Corporation · Executive transmission', '');
        return { stage: 'tyrell', caption };
      }
      const time = seconds - broadcastForestStart;
      const reply = time >= colonyReplyStart && time < colonyReplyEnd;
      if (reply) show('reply', 'Incoming · Public relay', 'Independent Colony 043', '');
      else receiver.hidden = true;
      return {
        stage: 'forest',
        caption: reply ? time < colonyThanksStart ? 'We have been without rain for eleven years.' : 'Thank you.' : '',
      };
    },
  };
}
