import { archiveTransmissions, playArchiveTransmission } from './archive-replay';
import { createRouteMap, earnedEndings, endingStyles, renderReport } from './expedition-report';
import { exportArchive, importArchive, MAX_ARCHIVE_BYTES } from './archive-transfer';
import { fixedSite, type SampleId } from './chapter';
import type { Ending } from './ending-credits';
import { walker17Log, walker17Reverse } from './field-evidence';
import { graftObservation, labPhotoInscription, labShutdownNotes } from './lab-evidence';
import { asCreditPhoto, downloadPhoto, readAlbum } from './photos';
import { listSaves, MAX_SAVES, type Slot } from './saves';
import { dialTime } from './voyage';
import './journey-archive.css';

type Options = {
  slots: Slot[];
  initial?: Slot;
  newId: () => string;
  changed: (slot: Slot) => void;
  replay?: (slot: Slot, ending: Ending) => void;
  startOnEndings?: boolean;
};

const sampleNames: Record<SampleId, string> = {
  glass: 'Windshield glass', flower: 'Blood blossom', worm: 'Black dune worm', mineral: 'Mineral rosette',
  foil: 'Survey foil', water: 'Sirocco water', root: 'Rooted cutting', wheel: 'Timing wheel',
};

function el<K extends keyof HTMLElementTagNameMap>(tag: K, content = '', className = '') {
  const element = document.createElement(tag);
  if (content) element.textContent = content;
  if (className) element.className = className;
  return element;
}

function action(label: string, run: () => void, id?: string) {
  const button = el('button', label);
  button.type = 'button';
  if (id) button.id = id;
  button.addEventListener('click', run);
  return button;
}

function documentRecord(title: string, ...paragraphs: string[]) {
  const details = el('details', '', 'archive-record');
  details.append(el('summary', title), ...paragraphs.map(paragraph => el('p', paragraph)));
  return details;
}

function savedReadings(slot: Slot) {
  const { journey } = slot;
  const log = journey.fieldLog;
  const area = el('div', '', 'archive-route');
  area.append(el('h3', 'Crossing chart'), createRouteMap(journey));
  if (log?.notes.trim()) {
    area.append(el('h3', 'Field notes'), el('p', log.notes, 'archive-notes'));
  }
  if (log?.pins?.length) {
    const marks = el('ul', '', 'archive-pins');
    for (const pin of log.pins) {
      const mark = el('li');
      mark.append(el('strong', pin.name));
      if (pin.notes.trim()) mark.append(el('p', pin.notes, 'archive-notes'));
      marks.append(mark);
    }
    area.append(el('h3', 'Chart pins'), marks);
  }
  return area;
}

function fieldRecords(slot: Slot) {
  const log = slot.journey.fieldLog;
  const folio = el('div', '', 'archive-records');
  const papers = el('section');
  papers.append(el('h3', 'Filed papers'));
  if (log?.recovered) papers.append(documentRecord('Walker 17 · Pilot’s last log',
    ...walker17Log,
    ...(log.chapter?.pumpLead ? [walker17Reverse] : []),
  ));
  for (const id of log?.chapter?.papers ?? []) {
    const site = fixedSite(id);
    if (site?.note) papers.append(documentRecord(site.name, site.note));
  }
  if (log?.labPhoto) papers.append(documentRecord('Lab 7 · Team photograph', labPhotoInscription));
  if (log?.labShutdown) papers.append(documentRecord('Lab 7 · Shutdown record', ...labShutdownNotes));
  if (log?.graftSeen) papers.append(documentRecord('Lab 7 · Hangar observation', graftObservation));
  if (papers.childElementCount === 1) papers.append(el('p', 'No papers filed on this journey.'));
  const specimens = el('section');
  specimens.append(el('h3', 'Field specimens'));
  if (log?.samples?.length) {
    const list = el('ul');
    for (const sample of log.samples) list.append(el('li', sampleNames[sample]));
    specimens.append(list);
  } else specimens.append(el('p', 'No specimens catalogued.'));
  folio.append(papers, specimens);
  return folio;
}

function saveFile(blob: Blob, slot: Slot) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  const name = slot.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'journey';
  link.href = url;
  link.download = 'walker-' + name + '.walker-archive.json';
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

export function openJourneyArchive(host: HTMLElement, options: Options) {
  const archive = el('section', '', 'journey-archive');
  archive.setAttribute('aria-label', 'Journey archive');
  const heading = el('div', '', 'archive-heading');
  const controls = el('div', '', 'archive-controls');
  const body = el('div', '', 'archive-body');
  const status = el('p', '', 'archive-status');
  status.setAttribute('role', 'status');
  const selector = el('select');
  selector.id = 'archive-journey';
  selector.setAttribute('aria-label', 'Journey');
  const input = el('input');
  input.id = 'archive-import';
  input.type = 'file';
  input.accept = 'application/json,.json';
  input.hidden = true;
  let active = true;
  let cleanup: (() => void) | undefined;
  let transferBusy = false;
  let slot: Slot | undefined;
  let photoRead: ReturnType<typeof readAlbum> | undefined;
  let remembered: View = options.startOnEndings ? 'reports' : 'route';

  const exportButton = action('Export journey with photos', () => void exportSelected(), 'archive-export');
  const importButton = action('Import journey with photos', () => input.click(), 'archive-open-import');
  controls.append(exportButton, input, importButton);
  archive.append(heading, body, controls, status);
  host.append(archive);

  type View = 'route' | 'photos' | 'records' | 'reports';
  const views: [View, string][] = [['route', 'Route'], ['photos', 'Photographs'], ['records', 'Records'], ['reports', 'Endings']];

  function announce(copy: string) { if (active) status.textContent = copy; }

  function setBusy(busy: boolean) {
    transferBusy = busy;
    exportButton.disabled = busy || !slot;
    importButton.disabled = busy;
    selector.disabled = busy;
  }

  async function exportSelected() {
    if (transferBusy || !slot) return;
    const selected = slot;
    setBusy(true);
    announce('Packing the journey and its photographs…');
    try {
      const file = await exportArchive(selected);
      if (!active) return;
      saveFile(file, selected);
      announce('Journey and photographs exported.');
    } catch {
      announce('The archive could not be exported. The save and photographs are still on this device.');
    } finally {
      setBusy(false);
    }
  }

  input.addEventListener('change', async () => {
    const file = input.files?.[0];
    input.value = '';
    if (!file || transferBusy) return;
    if (file.size > MAX_ARCHIVE_BYTES) {
      announce('This archive is larger than ' + MAX_ARCHIVE_BYTES / (1024 * 1024) + ' MiB.');
      return;
    }
    if (listSaves().length >= MAX_SAVES) {
      announce('The save list is full. Export and delete a journey to make room.');
      return;
    }
    setBusy(true);
    announce('Restoring this journey and its photographs…');
    try {
      const imported = await importArchive(file, options.newId);
      options.changed(imported);
      if (!active) return;
      const current = options.slots.findIndex(existing => existing.id === imported.id);
      if (current === -1) options.slots = [imported, ...options.slots];
      select(imported);
      announce('A separate copy was imported with its photographs.');
    } catch {
      announce('The archive could not be imported. Check the file and available browser storage.');
    } finally {
      setBusy(false);
    }
  });

  function select(selected?: Slot) {
    slot = selected;
    photoRead = undefined;
    const columns = el('div', '', 'archive-name');
    columns.append(el('span', 'AdaCol2 · Basin survey', 'archive-kicker'));
    if (slot) {
      selector.replaceChildren();
      for (const save of options.slots) {
        const option = el('option', save.name);
        option.value = save.id;
        selector.append(option);
      }
      selector.value = slot.id;
      columns.append(selector);
    }
    selector.setAttribute('data-initial-focus', '');
    const navigation = el('nav', '', 'archive-nav');
    navigation.setAttribute('aria-label', 'Journey records');
    if (slot) {
      for (const [id, label] of views) {
        const tab = action(label, () => show(id));
        tab.dataset.archiveView = id;
        navigation.append(tab);
      }
    }
    heading.replaceChildren(columns, navigation);
    setBusy(transferBusy);
    show(remembered);
  }

  selector.addEventListener('change', () => select(options.slots.find(save => save.id === selector.value)));

  function album() { return photoRead ??= readAlbum(slot!.id); }

  function show(view: View) {
    remembered = view;
    cleanup?.();
    cleanup = undefined;
    for (const tab of heading.querySelectorAll<HTMLButtonElement>('[data-archive-view]')) {
      tab.setAttribute('aria-pressed', String(view === tab.dataset.archiveView));
    }
    body.replaceChildren();
    host.scrollTop = 0;
    if (!slot) {
      body.append(el('p', 'Your route and records will appear here after your first crossing.'));
      return;
    }
    switch (view) {
      case 'route': body.append(savedReadings(slot)); break;
      case 'records': body.append(fieldRecords(slot)); break;
      case 'photos': showAlbum(); break;
      case 'reports': showEndings(slot); break;
    }
  }

  function showAlbum() {
    const gallery = el('section', '', 'archive-gallery');
    const feedback = el('p', 'Opening photographs…');
    feedback.setAttribute('role', 'status');
    const image = el('img');
    const caption = el('figcaption');
    const figure = el('figure');
    figure.hidden = true;
    figure.append(image, caption);
    const actions = el('div', '', 'archive-photo-actions');
    actions.hidden = true;
    let images: Awaited<ReturnType<typeof readAlbum>> = [];
    let index = 0;
    let url: string | undefined;
    const release = () => { if (url) URL.revokeObjectURL(url); url = undefined; };
    cleanup = release;
    const previous = action('Previous', () => display(index - 1));
    const next = action('Next', () => display(index + 1));
    const amount = el('span');
    const download = action('Download photo', () => downloadPhoto(images[index]));
    actions.append(previous, amount, next, download);
    gallery.append(figure, actions, feedback);
    body.append(gallery);

    function display(wanted: number) {
      const photo = images[wanted];
      if (!photo) return;
      index = wanted;
      release();
      const credit = asCreditPhoto(photo);
      figure.hidden = false;
      actions.hidden = false;
      feedback.textContent = '';
      image.alt = credit.caption || 'Field photograph from the ' + credit.lens.toLowerCase();
      image.onerror = () => { feedback.textContent = 'This photograph could not be opened.'; };
      url = URL.createObjectURL(photo.image);
      image.src = url;
      caption.replaceChildren(el('span', credit.lens + ' · ' + credit.time, 'archive-kicker'));
      if (credit.caption) caption.append(el('p', credit.caption, 'archive-notes'));
      amount.textContent = (index + 1) + ' / ' + images.length;
      previous.disabled = index === 0;
      next.disabled = index === images.length - 1;
    }

    void album().then(records => {
      if (!gallery.isConnected) return;
      images = records;
      feedback.textContent = 'No photographs saved for this journey.';
      display(0);
    }, () => {
      if (gallery.isConnected) feedback.textContent = 'Photo storage is unavailable.';
    });
  }

  function showEndings(selected: Slot) {
    const endings = earnedEndings(selected.journey);
    const list = el('div', '', 'archive-endings');
    const transmission = el('div', '', 'archive-transmission');
    const reports = el('div', '', 'archive-report');
    let clearDetail: (() => void) | undefined;
    cleanup = () => clearDetail?.();
    if (!endings.length) list.append(el('p', 'Expedition reports are filed as you discover endings.'));
    for (const ending of endings) {
      const style = endingStyles[ending];
      const row = el('section', '', 'archive-ending');
      row.style.setProperty('--archive-seal', style.ink);
      const label = el('div');
      label.append(el('h3', style.name), el('span', style.stamp, 'archive-kicker'));
      const buttons = el('div', '', 'archive-ending-actions');
      buttons.append(action('Read report', () => {
        clearDetail?.();
        transmission.replaceChildren();
        reports.replaceChildren();
        clearDetail = renderReport(reports, selected, ending, album().then(photos => photos.map(asCreditPhoto)));
        const title = reports.querySelector('h2');
        if (title) {
          title.tabIndex = -1;
          title.focus({ preventScroll: true });
        }
        reports.scrollIntoView({ block: 'start' });
      }, 'archive-report-' + ending));
      if (options.replay) buttons.append(action('Replay cinematic', () => options.replay?.(selected, ending), 'archive-replay-' + ending));
      row.append(label, buttons);
      list.append(row);
    }
    if (endings.length && !options.replay) list.append(el('p', 'Revisit the Journey Archive from the title screen to replay a cinematic.', 'archive-caption'));
    const signals = archiveTransmissions(selected);
    if (signals.length) {
      const group = el('section', '', 'archive-signals');
      group.append(el('h3', 'Recorded transmissions'));
      for (const signal of signals) group.append(action(signal.title, () => {
        clearDetail?.();
        reports.replaceChildren();
        transmission.replaceChildren();
        clearDetail = playArchiveTransmission(transmission, selected, signal.id);
        transmission.scrollIntoView({ block: 'nearest' });
      }));
      list.append(group);
    }
    body.append(list, transmission, reports);
  }

  select(options.initial ?? options.slots[0]);

  return () => {
    active = false;
    cleanup?.();
    archive.remove();
  };
}
