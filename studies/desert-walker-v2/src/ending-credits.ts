import { supportPass } from './support-pass';
import { afternoonLink } from './afternoon-link';
import { loadCreditPhotos, type CreditPhoto } from './photos';
import type { Voyage } from './voyage';
import { endingStyles, renderReport } from './expedition-report';
import type { Slot } from './saves';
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

export function playEndingCredits(
  ctx: Voyage, stats: EndingStats, onContinue: () => void, onTitle: () => void, ending: Ending,
  snapshot?: Slot, replay = false,
): void {
  const reportSlot = snapshot ?? {
    name: 'Field survey',
    journey: { pose: ctx.pose, route: [], distance: stats.distance / 1.5, fieldLog: ctx.fieldLog },
  };
  const album = loadCreditPhotos(ctx);
  const dialog = element('dialog', '', 'ending-credits');
  dialog.dataset.stage = 'credits';
  dialog.dataset.ending = ending;
  dialog.style.setProperty('--expedition-art', 'url("' + endingStyles[ending].image + '")');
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
  const links = element('div', '', 'ending-credit-links');
  links.append(supportPass(), afternoonLink());
  copy.append(copyTitle, credit, number, button('Skip credits', 'ending-skip-credits', showCompletion), links);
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
  const reportHost = element('div', '', 'ending-report-host');
  const actions = element('div', '', 'ending-completion-actions');
  const explore = button(replay ? 'Return to Journey Archive' : 'Continue exploring',
    'ending-continue', () => leave(onContinue));
  actions.append(explore);
  if (!replay) actions.append(button('Return to title', 'ending-return-title', () => leave(onTitle)));
  completion.append(particles, reportHost, actions);
  dialog.append(roll, completion);

  const events = new AbortController();
  let photos: CreditPhoto[] = [];
  let elapsed = 0;
  let previous = performance.now();
  let frame = 0;
  let index = -1;
  let imageUrl = '';
  let disposeReport: (() => void) | undefined;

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
    if (dialog.dataset.stage !== 'credits') return;
    photos = album;
    dialog.dataset.album = photos.length ? 'photos' : 'scenery';
    if (photos.length) {
      elapsed = 0;
      index = -1;
      showSlide(0);
    }
  }

  function advance(now: number) {
    elapsed += Math.max(0, now - previous);
    previous = now;
    // Show the scenic fallback while a slow read is still pending. The real
    // album can take over until the roll finishes or the player skips it.
    if (dialog.dataset.album === 'loading' && elapsed >= albumTimeout) dialog.dataset.album = 'scenery';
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
    disposeReport = renderReport(reportHost, reportSlot, ending, album, { stats, downloadHost: actions });
    dialog.setAttribute('aria-labelledby', 'ending-completion-title');
    photos = [];
    dialog.scrollTop = 0;
    explore.focus({ preventScroll: true });
  }

  function leave(action: () => void) {
    disposeReport?.();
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
  void album.then(useAlbum, () => useAlbum([]));
}
