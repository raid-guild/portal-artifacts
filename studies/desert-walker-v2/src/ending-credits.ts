import { loadCreditPhotos, type CreditPhoto } from './photos';
import type { Voyage } from './voyage';
import './ending-credits.css';

const creditCards = [
  ['Built by RaidGuild', 'A Desert Walker game'],
  ['AdaCol2 Field Survey', 'The Walker, Sirocco Oasis and the survey voyage were developed for this game.'],
  ['Sound and radio', 'Diesel recording by DAVESTALKER · CC0', 'Radio announcements by RaidGuild'],
] as const;
const sceneTime = 4800;
const albumTimeout = 2400;
export type Ending = 'contract' | 'gardener' | 'graft';
type EndingStats = { distance: number; discoveries: number; specimens: number };

function element<Tag extends keyof HTMLElementTagNameMap>(tag: Tag, text = '', id = '') {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (id) node.id = id;
  return node;
}

function button(text: string, id: string, action: () => void) {
  const control = element('button', text, id);
  control.type = 'button';
  control.onclick = action;
  return control;
}

function stat(value: string, label: string) {
  const pair = element('div');
  pair.append(element('dt', label), element('dd', value));
  return pair;
}

const count = new Intl.NumberFormat(undefined, { maximumFractionDigits: 0 });

export function playEndingCredits(
  ctx: Voyage, stats: EndingStats, onContinue: () => void, onTitle: () => void, ending: Ending,
): void {
  const gardener = ending === 'gardener';
  const graft = ending === 'graft';
  const discovered = Number(!!ctx.fieldLog?.contractFulfilled) +
    Number(ctx.fieldLog?.chapter?.culture?.gardenerFrom !== undefined) + Number(!!ctx.fieldLog?.grafted);
  const dialog = element('dialog', '', 'ending-credits');
  dialog.dataset.stage = 'credits';
  dialog.dataset.ending = ending;
  dialog.dataset.album = 'loading';
  dialog.setAttribute('aria-labelledby', 'ending-credits-title');
  const roll = element('section', '', 'ending-credit-roll');
  const figure = element('figure', '', 'ending-credit-frame');
  const details = element('figcaption');
  const caption = element('span', '', 'ending-photo-caption');
  const metadata = element('span', '', 'ending-photo-meta');
  const imageSlot = element('div', '', 'ending-image-slot');
  details.append(caption, metadata);
  figure.append(imageSlot, details);
  const copy = element('div', '', 'ending-credit-copy');
  const copyTitle = element('h2', 'The Long Crossing', 'ending-credits-title');
  const number = element('p', '', 'ending-credit-position');
  const credit = element('div', '', 'ending-credit-name');
  copy.append(copyTitle, credit, number, button('Skip credits', 'ending-skip-credits', showCompletion));
  roll.append(figure, copy);

  const completion = element('section', '', 'ending-completion');
  completion.hidden = true;
  const particles = element('div');
  particles.className = 'ending-embers';
  particles.setAttribute('aria-hidden', 'true');
  for (let index = 0; index < 18; index++) {
    const ember = element('i');
    ember.style.setProperty('--x', (7 + (index * 31) % 86) + '%');
    ember.style.setProperty('--y', (12 + (index * 17) % 71) + '%');
    ember.style.setProperty('--delay', (index % 8) * .21 + 's');
    particles.append(ember);
  }
  const card = element('div', '', 'ending-completion-card');
  const seal = element('div', '', 'ending-completion-seal');
  seal.setAttribute('aria-hidden', 'true');
  const ordinal = element('p', 'Chapter One  ·  AdaCol2', 'ending-completion-ordinal');
  const title = element('h2', graft ? 'Project Graft' : gardener ? 'The Gardener' : 'Contract Fulfilled', 'ending-completion-title');
  const stamp = element('p', discovered + ' of 3 endings discovered', 'ending-completion-progress');
  const report = element('p', graft ? 'Retrieval cancelled. The basin is under quarantine.' : gardener ? 'The Walker is fitted. Arm Propagation to keep planting.'
    : 'Survey received. Retrieval available on request.', 'ending-completion-report');
  const readings = element('dl', '', 'ending-completion-stats');
  const route = stats.distance >= 1000 ? (stats.distance / 1000).toFixed(2) + ' km' : count.format(stats.distance) + ' m';
  readings.append(stat(route, 'Distance'), stat(count.format(stats.discoveries), 'Discoveries'), stat(count.format(stats.specimens), 'Specimens'));
  const actions = element('div', '', 'ending-completion-actions');
  const explore = button('Continue exploring', 'ending-continue', () => leave(onContinue));
  actions.append(explore, button('Return to title', 'ending-return-title', () => leave(onTitle)));
  card.append(seal, ordinal, title, stamp, report, readings, actions);
  completion.append(particles, card);
  dialog.append(roll, completion);

  const events = new AbortController();
  let photos: CreditPhoto[] = [];
  let pending = true;
  let elapsed = 0;
  let previous = performance.now();
  let frame = 0;
  let index = -1;
  let imageUrl = '';

  function releasePhoto() {
    imageSlot.replaceChildren();
    if (imageUrl) URL.revokeObjectURL(imageUrl);
    imageUrl = '';
  }

  function showSlide(slide: number) {
    if (slide === index) return;
    index = slide;
    releasePhoto();
    const portrait = photos[index];
    figure.dataset.view = String(index % 3);
    figure.dataset.photo = String(!!portrait);
    caption.textContent = '';
    metadata.textContent = '';
    if (portrait) {
      const image = element('img', '', 'ending-photo');
      image.alt = portrait.caption.trim() ? '' : 'Journey photograph through the ' + portrait.lens.toLowerCase();
      imageUrl = URL.createObjectURL(portrait.image);
      image.src = imageUrl;
      image.addEventListener('error', () => {
        if (image.parentElement !== imageSlot) return;
        releasePhoto();
        figure.dataset.photo = 'false';
        caption.textContent = '';
        metadata.textContent = '';
      }, { once: true });
      imageSlot.append(image);
      caption.textContent = portrait.caption;
      metadata.textContent = portrait.lens + ' · ' + portrait.time;
    }
    const length = Math.max(creditCards.length, photos.length);
    const lines = creditCards[Math.floor(slide * creditCards.length / length)];
    const heading = element('h3', lines[0]);
    if (lines === creditCards[0]) heading.className = 'guild-credit';
    credit.replaceChildren(heading, ...lines.slice(1).map(line => element('p', line)));
    number.textContent = photos.length && portrait ? String(index + 1) + ' / ' + photos.length : '';
  }

  function useAlbum(album: CreditPhoto[]) {
    if (!pending || dialog.dataset.stage !== 'credits') return;
    pending = false;
    photos = album;
    dialog.dataset.album = photos.length ? 'photos' : 'scenery';
    elapsed = 0;
    index = -1;
    showSlide(0);
  }

  function advance(now: number) {
    elapsed += Math.max(0, now - previous);
    previous = now;
    if (pending && elapsed >= albumTimeout) useAlbum([]);
    const slide = Math.floor(elapsed / sceneTime);
    if (slide >= Math.max(creditCards.length, photos.length)) {
      showCompletion();
      return;
    }
    showSlide(slide);
    frame = requestAnimationFrame(advance);
  }

  function showCompletion() {
    if (dialog.dataset.stage !== 'credits') return;
    cancelAnimationFrame(frame);
    events.abort();
    releasePhoto();
    roll.hidden = true;
    completion.hidden = false;
    dialog.dataset.stage = 'complete';
    dialog.setAttribute('aria-labelledby', title.id);
    if (!pending) readings.append(stat(count.format(photos.length), 'Photographs'));
    photos = [];
    explore.focus();
  }

  function leave(action: () => void) {
    dialog.close();
    dialog.remove();
    action();
  }

  dialog.addEventListener('cancel', event => {
    event.preventDefault();
    showCompletion();
  });
  document.addEventListener('visibilitychange', () => { previous = performance.now(); }, { signal: events.signal });
  document.body.append(dialog);
  dialog.showModal();
  showSlide(0);
  frame = requestAnimationFrame(advance);
  void loadCreditPhotos(ctx).then(useAlbum, () => useAlbum([]));
}
