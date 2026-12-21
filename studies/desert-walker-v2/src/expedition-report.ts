import contractArt from './assets/ending-contract.webp';
import gardenerArt from './assets/ending-gardener.webp';
import graftArt from './assets/ending-graft.webp';
import { fixedSite, type SampleId } from './chapter';
import { WRECK } from './discovery';
import type { Ending } from './ending-credits';
import type { CreditPhoto } from './photos';
import type { Journey, Slot } from './saves';
import './expedition-report.css';

export const endingStyles = {
  contract: {
    name: 'Contract Fulfilled', heading: 'TYRELL SURVEY DIVISION', stamp: 'APPROVED',
    summary: 'Survey approved. Retrieval authorized.', image: contractArt, ink: '#944829',
  },
  gardener: {
    name: 'The Gardener', heading: 'OPEN COLONIAL NETWORK', stamp: 'PUBLIC DOMAIN',
    summary: 'Research released to the Open Colonial Network.', image: gardenerArt, ink: '#446343',
  },
  graft: {
    name: 'Project Graft', heading: 'TYRELL TELEMETRY RECORD', stamp: 'QUARANTINED',
    summary: 'Retrieval cancelled. The basin is under quarantine.', image: graftArt, ink: '#713c67',
  },
} as const;

const specimenNames: Record<SampleId, string> = {
  glass: 'Windshield glass', flower: 'Blood blossom', worm: 'Black dune worm', mineral: 'Mineral rosette',
  foil: 'Survey foil', water: 'Sirocco water', root: 'Rooted cutting', wheel: 'Timing wheel',
};

const counts = new Intl.NumberFormat(undefined, { maximumFractionDigits: 0 });
const xml = 'http://www.w3.org/2000/svg';
type ReportJourney = Pick<Journey, 'fieldLog' | 'route' | 'pose' | 'distance'>;
type ReportSlot = Pick<Slot, 'name'> & { journey: ReportJourney };

const chartWidth = 520;
const chartHeight = 200;

function element<K extends keyof HTMLElementTagNameMap>(tag: K, text = '', className = '') {
  const node = document.createElement(tag);
  node.textContent = text;
  if (className) node.className = className;
  return node;
}

function svgElement<K extends keyof SVGElementTagNameMap>(
  tag: K, attributes: Record<string, string | number>, text?: string,
) {
  const node = document.createElementNS(xml, tag);
  for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, String(value));
  if (text) node.textContent = text;
  return node;
}

export function earnedEndings({ fieldLog }: Pick<Journey, 'fieldLog'>): Ending[] {
  const unlocked: Ending[] = [];
  if (fieldLog?.contractFulfilled) unlocked.push('contract');
  if (fieldLog?.chapter?.culture?.gardenerFrom !== undefined) unlocked.push('gardener');
  if (fieldLog?.grafted) unlocked.push('graft');
  return unlocked;
}

export function decorateTitle(title: HTMLElement, slot?: Slot) {
  const ending = slot && earnedEndings(slot.journey).at(-1);
  if (!ending) {
    delete title.dataset.expedition;
    title.style.removeProperty('--expedition-art');
    return;
  }
  title.dataset.expedition = ending;
  title.style.setProperty('--expedition-art', 'url("' + endingStyles[ending].image + '")');
}

function visitedSites({ fieldLog }: Pick<Journey, 'fieldLog'>) {
  const chapter = fieldLog?.chapter;
  const known = new Set([...(chapter?.visited ?? []), ...(chapter?.surveyed ?? []), ...(chapter?.papers ?? [])]);
  const landmarks = Array.from(known, fixedSite).filter(site => site !== undefined);
  return {
    count: known.size + Number(!!fieldLog?.seen) + Number(!!fieldLog?.roamerSurveyed),
    landmarks: fieldLog?.seen ? [{ ...WRECK, name: 'Walker 17' }, ...landmarks] : landmarks,
  };
}

/** Same survey-chart convention as the console: 000° points right. */
export function createRouteMap(journey: ReportJourney, color = '#944829'): SVGSVGElement {
  const { landmarks } = visitedSites(journey);
  const departure = { x: 0, z: 0 };
  const points = [departure, ...journey.route, journey.pose];
  const bounds = [...points, ...landmarks];
  const west = Math.max(40, ...bounds.map(p => p.x)) + 24;
  const east = Math.min(-40, ...bounds.map(p => p.x)) - 24;
  const north = Math.max(40, ...bounds.map(p => p.z)) + 24;
  const south = Math.min(-40, ...bounds.map(p => p.z)) - 24;
  const scale = Math.min(474 / (west - east), 130 / (north - south));
  const toX = (x: number) => Math.round(260 + ((west + east) / 2 - x) * scale);
  const toY = (z: number) => Math.round(93 + ((north + south) / 2 - z) * scale);
  const chart = svgElement('svg', {
    viewBox: '0 0 520 200', width: chartWidth, height: chartHeight, role: 'img',
    'aria-label': 'Basin chart with the recorded route, departure and last Walker position',
    class: 'expedition-chart',
  });
  chart.append(svgElement('rect', { width: chartWidth, height: chartHeight, fill: '#ead7b3' }),
    svgElement('rect', { x: 9, y: 9, width: 502, height: 182, fill: 'none', stroke: '#9c795733' }));
  let grid = '';
  for (let x = 24; x < 510; x += 28) grid += `M${x} 16v145`;
  for (let y = 19; y < 162; y += 23) grid += `M16 ${y}h488`;
  chart.append(svgElement('path', { d: grid, fill: 'none', stroke: '#8d6a433b', 'stroke-width': .65 }));
  const line = points.map((point, index) => (index ? 'L' : 'M') + toX(point.x) + ' ' + toY(point.z)).join(' ');
  chart.append(svgElement('path', { d: line, fill: 'none', stroke: color, opacity: .23,
    'stroke-linejoin': 'round', 'stroke-width': 2.5 }),
  svgElement('path', { d: line, fill: 'none', stroke: color, pathLength: 1, class: 'expedition-trace',
    'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'stroke-width': 2.5 }));
  for (const point of landmarks) {
    const marker = svgElement('circle', { cx: toX(point.x), cy: toY(point.z), r: 4, fill: '#725d43', stroke: '#ead7b3', 'stroke-width': 1.2 });
    marker.append(svgElement('title', {}, point.name));
    chart.append(marker);
  }
  chart.append(svgElement('circle', { cx: toX(0), cy: toY(0), r: 4, fill: '#ead7b3', stroke: color, 'stroke-width': 1.8 }),
    svgElement('circle', { cx: toX(journey.pose.x), cy: toY(journey.pose.z), r: 4.6, fill: color, stroke: '#f8edd6', 'stroke-width': 1.25 }));
  const label = (x: number, text: string, fill = '#5c4933') => svgElement('text', {
    x, y: 181, fill, 'font-size': 11.5, 'font-family': 'monospace',
  }, text);
  chart.append(label(20, '○  Departure'), label(128, '●  Walker', color), label(219, '•  Discovery'));
  const nominal = 120 / scale;
  const magnitude = 10 ** Math.floor(Math.log10(nominal));
  const units = Math.max(1, Math.floor(nominal / magnitude)) * magnitude;
  chart.append(svgElement('path', { d: `M${493 - units * scale} 164v4h${units * scale}v-4`,
    stroke: '#5c4933', 'stroke-width': 1.1, fill: 'none' }),
    svgElement('text', { x: 493, y: 181, fill: '#5c4933', 'font-family': 'monospace',
      'font-size': 11.5, 'text-anchor': 'end' }, counts.format(units * 1.5) + ' m'));
  return chart;
}

type DisplayStats = { distance: number; discoveries: number; specimens: number };
type ReportOptions = { stats?: DisplayStats; downloadHost?: HTMLElement };
const distanceText = (meters: number) => meters >= 1000 ? (meters / 1000).toFixed(2) + ' km' : counts.format(meters) + ' m';
const currentStats = (journey: ReportJourney) => ({
  distance: journey.distance * 1.5,
  discoveries: visitedSites(journey).count,
  specimens: journey.fieldLog?.samples?.length ?? 0,
});

function statRows(stats: DisplayStats, photos?: number) {
  return [
    ['Distance', distanceText(stats.distance)], ['Discoveries', counts.format(stats.discoveries)],
    ['Specimens', counts.format(stats.specimens)], ['Photographs', photos === undefined ? '—' : counts.format(photos)],
  ];
}

function choosePhotos(album: CreditPhoto[]) {
  return album.length <= 3 ? album : [album[0], album[Math.floor(album.length / 2)], album[album.length - 1]];
}

async function boundedAlbum(pending: Promise<CreditPhoto[]>) {
  let timer = 0;
  try {
    return await Promise.race([
      pending.catch(() => []),
      new Promise<CreditPhoto[]>(resolve => { timer = window.setTimeout(() => resolve([]), 3000); }),
    ]);
  } finally {
    window.clearTimeout(timer);
  }
}

export function renderReport(
  host: HTMLElement, slot: ReportSlot, ending: Ending, photos: Promise<CreditPhoto[]>, options: ReportOptions = {},
): () => void {
  const style = endingStyles[ending];
  const stats = options.stats ?? currentStats(slot.journey);
  const paper = element('article', '', 'expedition-report');
  paper.dataset.reportEnding = ending;
  paper.style.setProperty('--report-ink', style.ink);
  const hero = element('header', '', 'expedition-hero');
  hero.style.setProperty('--expedition-art', 'url("' + style.image + '")');
  const heading = element('div', '', 'expedition-heading');
  const title = element('h2', style.name);
  hero.append(heading);
  heading.append(element('p', style.heading, 'expedition-kicker'), title,
    element('p', 'Expedition report  ·  AdaCol2', 'expedition-edition'));
  const content = element('div', '', 'expedition-content');
  const masthead = element('div', '', 'expedition-masthead');
  const summary = element('p', style.summary, 'expedition-summary');
  const progress = element('p', earnedEndings(slot.journey).length + ' of 3 endings discovered', 'expedition-progress');
  const record = element('div', '', 'expedition-record');
  record.append(element('p', slot.name, 'expedition-name'), summary, progress);
  masthead.append(record, element('p', style.stamp, 'expedition-stamp'));
  if (options.downloadHost) {
    title.id = 'ending-completion-title';
    progress.id = 'ending-completion-progress';
    summary.id = 'ending-completion-report';
  }
  const readings = element('dl', '', 'expedition-readings');
  if (options.downloadHost) readings.id = 'ending-completion-stats';
  const photoCount = element('dd', '—');
  for (const [label, value] of statRows(stats)) {
    const row = element('div');
    row.append(element('dt', label), label === 'Photographs' ? photoCount : element('dd', value));
    readings.append(row);
  }

  const chart = element('section', '', 'expedition-route');
  chart.append(element('h3', 'Basin survey'), createRouteMap(slot.journey, style.ink));
  const { landmarks } = visitedSites(slot.journey);
  const ledger = element('div', '', 'expedition-notes');
  if (landmarks.length) {
    ledger.append(element('p', 'Sites recorded', 'expedition-kicker'),
      element('p', [...new Set(landmarks.map(site => site.name))].join(' · '), 'expedition-ledger'));
  }
  const samples = slot.journey.fieldLog?.samples;
  if (samples?.length) {
    ledger.append(element('p', 'Specimens logged', 'expedition-kicker'),
      element('p', samples.map(id => specimenNames[id]).join(' · '), 'expedition-ledger'));
  }

  const contactSheet = element('section', '', 'expedition-contact-sheet');
  const photosGrid = element('div', '', 'expedition-photos');
  contactSheet.append(element('h3', 'Field photographs'), photosGrid);
  contactSheet.hidden = true;
  const columns = element('div', '', 'expedition-columns');
  const evidence = element('div', '', 'expedition-evidence');
  if (ledger.childElementCount) {
    ledger.prepend(element('h3', 'Field inventory'));
    evidence.append(ledger);
  }
  evidence.append(contactSheet);
  columns.append(chart, evidence);
  paper.classList.toggle('has-evidence', !!ledger.childElementCount);
  const footer = element('div', '', 'expedition-download-row');
  const download = element('button', 'Download report', 'expedition-download');
  download.type = 'button';
  const status = element('p', '', 'expedition-export-status');
  status.setAttribute('role', 'status');
  footer.append(download, status);
  content.append(masthead, readings, columns);
  paper.append(hero, content);
  if (options.downloadHost) options.downloadHost.prepend(footer);
  else paper.append(footer);
  host.append(paper);

  if (options.downloadHost) download.id = 'ending-download-report';
  let disposed = false;
  const urls: string[] = [];
  let latestAlbum: CreditPhoto[] | undefined;
  const album = photos.catch(() => []);
  paper.dataset.album = 'loading';
  void album.then(records => {
    if (disposed) return;
    latestAlbum = records;
    paper.dataset.album = records.length ? 'photos' : 'empty';
    photoCount.textContent = counts.format(records.length);
    if (!download.disabled && status.dataset.earlyReport) {
      status.textContent = records.length ? 'Photographs are ready. Download again to include them.' : 'Report image ready.';
      delete status.dataset.earlyReport;
    }
    contactSheet.hidden = !records.length;
    paper.classList.toggle('has-photos', !!records.length);
    for (const photo of choosePhotos(records)) {
      const figure = element('figure');
      const url = URL.createObjectURL(photo.image);
      urls.push(url);
      const image = element('img');
      image.alt = photo.caption || 'Field photograph through the ' + photo.lens.toLowerCase();
      image.loading = 'lazy';
      image.decoding = 'async';
      image.src = url;
      image.addEventListener('error', () => {
        figure.remove();
        if (!photosGrid.children.length) {
          contactSheet.hidden = true;
          paper.classList.remove('has-photos');
        }
      }, { once: true });
      figure.append(image, element('figcaption', photo.caption || [photo.lens, photo.time].join(' · ')));
      photosGrid.append(figure);
    }
  });

  download.onclick = async () => {
    download.disabled = true;
    delete status.dataset.earlyReport;
    status.textContent = 'Preparing the report…';
    let blob: Blob | null = null;
    let early = false;
    try {
      if (latestAlbum === undefined) await boundedAlbum(album);
      if (disposed) return;
      early = latestAlbum === undefined;
      blob = await reportImage(slot, ending, stats, latestAlbum);
    } catch { /* A failed export still leaves the report readable on screen. */ }
    if (disposed) return;
    download.disabled = false;
    if (!blob) {
      status.textContent = 'Could not make the image. Try again.';
      return;
    }
    const url = URL.createObjectURL(blob);
    const link = element('a');
    link.href = url;
    link.download = 'the-long-crossing-' + ending + '-expedition-report.png';
    document.body.append(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 15_000);
    if (early && latestAlbum === undefined) {
      status.dataset.earlyReport = 'true';
      status.textContent = 'Report image ready. Photographs are still loading.';
    } else {
      status.textContent = early && latestAlbum?.length
        ? 'Photographs are ready. Download again to include them.' : 'Report image ready.';
    }
  };
  return () => {
    if (disposed) return;
    disposed = true;
    for (const url of urls) URL.revokeObjectURL(url);
    paper.remove();
    footer.remove();
  };
}

function decode(source: string | Blob): Promise<HTMLImageElement | undefined> {
  const url = typeof source === 'string' ? source : URL.createObjectURL(source);
  const image = new Image();
  return new Promise(resolve => {
    const finish = (value?: HTMLImageElement) => {
      clearTimeout(timer);
      image.onload = image.onerror = null;
      if (typeof source !== 'string') URL.revokeObjectURL(url);
      resolve(value);
    };
    const timer = window.setTimeout(() => finish(), 3000);
    image.onload = () => finish(image);
    image.onerror = () => finish();
    image.src = url;
  });
}

function paintFit(
  pen: CanvasRenderingContext2D, image: HTMLImageElement,
  x: number, y: number, width: number, height: number, cover = false,
) {
  const scale = (cover ? Math.max : Math.min)(width / image.naturalWidth, height / image.naturalHeight);
  const w = image.naturalWidth * scale;
  const h = image.naturalHeight * scale;
  pen.save();
  pen.beginPath();
  pen.rect(x, y, width, height);
  pen.clip();
  pen.drawImage(image, x + (width - w) / 2, y + (height - h) / 2, w, h);
  pen.restore();
}

function paintCaption(pen: CanvasRenderingContext2D, text: string, x: number, y: number, width: number) {
  const words = text.split(/\s+/);
  let line = '';
  const lines = [];
  for (const word of words) {
    const next = line ? line + ' ' + word : word;
    if (line && pen.measureText(next).width > width) {
      lines.push(line);
      line = word;
    } else line = next;
  }
  lines.push(line);
  for (const [index, value] of lines.slice(0, 2).entries()) {
    pen.fillText(value + (index === 1 && lines.length > 2 ? '…' : ''), x, y + index * 18, width);
  }
}

async function reportImage(slot: ReportSlot, ending: Ending, stats: DisplayStats, photos?: CreditPhoto[]) {
  const style = endingStyles[ending];
  const selection = choosePhotos(photos ?? []);
  const map = new XMLSerializer().serializeToString(createRouteMap(slot.journey, style.ink));
  const [art, chart, ...shots] = await Promise.all([
    decode(style.image), decode(new Blob([map], { type: 'image/svg+xml' })),
    ...selection.map(photo => decode(photo.image)),
  ]);
  const canvas = document.createElement('canvas');
  const width = 1440;
  canvas.width = width;
  const { landmarks } = visitedSites(slot.journey);
  const samples = slot.journey.fieldLog?.samples ?? [];
  const hasEvidence = !!(landmarks.length || samples.length);
  const evidenceHeight = hasEvidence ? 100 : 0;
  canvas.height = (selection.length ? 1190 : 893) + evidenceHeight;
  const pen = canvas.getContext('2d');
  if (!pen) return null;
  const paper = pen.createLinearGradient(0, 0, width, canvas.height);
  paper.addColorStop(0, '#f8edd4');
  paper.addColorStop(1, '#e4c89d');
  pen.fillStyle = paper;
  pen.fillRect(0, 0, width, canvas.height);
  // Faint paper fibres are deterministic across repeat downloads.
  for (let i = 0; i < 2600; i++) {
    pen.fillStyle = i % 2 ? '#6b503519' : '#fffbe735';
    pen.fillRect((i * 513.89) % width, (i * 229.79) % canvas.height, 1 + i % 6, .75);
  }
  pen.strokeStyle = '#97734c';
  pen.strokeRect(15, 15, width - 30, canvas.height - 30);
  pen.fillStyle = '#403426';
  pen.fillRect(42, 41, 1356, 396);
  if (art) paintFit(pen, art, 42, 41, 1356, 396, true);
  const cloud = pen.createLinearGradient(42, 0, width, 0);
  cloud.addColorStop(0, '#21180fed');
  cloud.addColorStop(.5, '#21180f55');
  cloud.addColorStop(.74, '#21180f00');
  pen.fillStyle = cloud;
  pen.fillRect(42, 41, 1356, 396);
  pen.fillStyle = '#fff0ce';
  pen.font = 'bold 19px monospace';
  pen.fillText(style.heading, 88, 108);
  pen.font = '72px Georgia, serif';
  pen.fillText(style.name, 86, 235);
  pen.font = '20px monospace';
  pen.fillText('EXPEDITION REPORT  /  ADACOL2', 88, 278);
  pen.font = 'italic 23px Georgia, serif';
  pen.fillText(slot.name, 88, 362, 635);
  if (chart) paintFit(pen, chart, 56, 497, 800, 307);
  pen.fillStyle = '#443625';
  pen.font = 'bold 18px monospace';
  pen.fillText('BASIN SURVEY', 56, 479);
  pen.save();
  pen.translate(1133, 495);
  pen.rotate(-.05);
  pen.strokeStyle = pen.fillStyle = style.ink;
  pen.lineWidth = 2;
  pen.strokeRect(-213, -30, 426, 61);
  pen.strokeRect(-208, -25, 416, 51);
  pen.font = 'bold 31px monospace';
  pen.textAlign = 'center';
  pen.fillText(style.stamp, 0, 11);
  pen.restore();
  let y = 577;
  for (const [label, value] of statRows(stats, photos?.length)) {
    pen.fillStyle = '#6b503b';
    pen.font = '19px monospace';
    pen.fillText(label, 930, y);
    pen.textAlign = 'right';
    pen.fillStyle = '#352b21';
    pen.font = 'bold 24px Georgia, serif';
    pen.fillText(value, 1341, y);
    pen.textAlign = 'left';
    pen.fillStyle = '#a7825b55';
    pen.fillRect(930, y + 12, 411, 1);
    y += 49;
  }
  pen.fillStyle = style.ink;
  pen.font = 'bold 17px monospace';
  pen.fillText(earnedEndings(slot.journey).length + ' OF 3 ENDINGS DISCOVERED', 930, 795);
  pen.font = 'italic 18px Georgia, serif';
  pen.fillText(style.summary, 56, 851, 1328);
  if (hasEvidence) {
    pen.fillStyle = '#503d2a';
    pen.font = 'bold 15px monospace';
    pen.fillText('SITES RECORDED', 56, 899);
    pen.fillText('SPECIMENS LOGGED', 730, 899);
    pen.font = '17px Georgia, serif';
    const siteNames = [...new Set(landmarks.map(site => site.name))];
    paintCaption(pen, siteNames.join(' · ') || 'None recorded', 56, 927, 632);
    paintCaption(pen, samples.map(id => specimenNames[id]).join(' · ') || 'None logged', 730, 927, 654);
  }
  if (selection.length) {
    const gap = 12;
    const photoWidth = Math.min(580, (1328 - gap * (selection.length - 1)) / selection.length);
    selection.forEach((photo, index) => {
      const x = 56 + index * (photoWidth + gap);
      pen.fillStyle = '#3d3428';
      pen.fillRect(x, 885 + evidenceHeight, photoWidth, 231);
      if (shots[index]) paintFit(pen, shots[index]!, x + 6, 891 + evidenceHeight, photoWidth - 12, 219);
      pen.fillStyle = '#4f3e2c';
      pen.font = 'italic 17px Georgia, serif';
      paintCaption(pen, photo.caption || [photo.lens, photo.time].join(' · '), x, 1141 + evidenceHeight, photoWidth);
    });
  }
  return new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/png'));
}
