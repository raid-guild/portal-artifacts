import { migratedPoint } from './saves';
import { dialTime, type Voyage } from './voyage';
import { cockpitPrint } from './cockpit-print';

export type PhotoCamera = 'survey' | 'drone' | 'scope' | 'goggles' | 'graft';
const lenses = { survey: 'Survey drone', drone: 'Drone', scope: 'Periscope', goggles: 'Survey goggles', graft: 'Graft' } as const;
export type Photo = {
  basinVersion?: 2;
  slot: string;
  id: string;
  takenAt: number;
  hour: number;
  bearing: number;
  x: number;
  z: number;
  source: PhotoCamera;
  caption: string;
  image: Blob;
};
type PhotoLocation = { x: number; z: number; name: string; notes: string };
export type CreditPhoto = Pick<Photo, 'image' | 'caption'> & { lens: string; time: string };

const albums = new WeakMap<Voyage, (back: () => void, mark: (location: PhotoLocation) => boolean) => void>();
const creditAlbums = new WeakMap<Voyage, () => Promise<CreditPhoto[]>>();
let connection: Promise<IDBDatabase> | undefined;
const printKey = (slot: string) => 'the-long-crossing.print.' + slot;

function database() {
  return connection ??= new Promise((resolve, reject) => {
    if (!globalThis.indexedDB) {
      reject(new Error('Photo storage unavailable'));
      return;
    }
    const request = indexedDB.open('the-long-crossing.photos', 1);
    request.onupgradeneeded = () => {
      const store = request.result.createObjectStore('photos', { keyPath: ['slot', 'id'] });
      store.createIndex('slot', 'slot');
    };
    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => { db.close(); connection = undefined; };
      resolve(db);
    };
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(new Error('Photo storage is busy'));
  });
}

async function transaction<T>(mode: IDBTransactionMode, run: (store: IDBObjectStore) => IDBRequest<T>) {
  const db = await database();
  return new Promise<T>((resolve, reject) => {
    const tx = db.transaction('photos', mode);
    const request = run(tx.objectStore('photos'));
    tx.oncomplete = () => resolve(request.result);
    tx.onabort = () => reject(tx.error ?? new Error('Photo storage interrupted'));
  });
}

export async function deleteAlbum(slot: string) {
  const db = await database();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction('photos', 'readwrite');
    const request = tx.objectStore('photos').index('slot').openCursor(IDBKeyRange.only(slot));
    request.onsuccess = () => {
      const cursor = request.result;
      if (!cursor) return;
      cursor.delete();
      cursor.continue();
    };
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(tx.error);
  });
  try { localStorage.removeItem(printKey(slot)); } catch { /* An inaccessible local preference is harmless. */ }
}

function node<K extends keyof HTMLElementTagNameMap>(tag: K, id = '', label = '') {
  const item = document.createElement(tag);
  if (id) item.id = id;
  if (label) item.textContent = label;
  return item;
}

function button(id: string, label: string) {
  const item = node('button', id, label);
  item.type = 'button';
  return item;
}

function heading(bearing: number) {
  return String(Math.round(bearing) % 360).padStart(3, '0') + '°';
}

function picture(frame: HTMLCanvasElement) {
  return new Promise<Blob>((resolve, reject) => frame.toBlob(result => {
    if (result) resolve(result);
    else reject(new Error('Photo could not be encoded'));
  }, 'image/jpeg', .91));
}

function attachImage(image: HTMLImageElement, blob: Blob) {
  const url = URL.createObjectURL(blob);
  const revoke = () => URL.revokeObjectURL(url);
  image.addEventListener('load', revoke, { once: true });
  image.addEventListener('error', revoke, { once: true });
  image.src = url;
}

export function downloadPhoto(photo: Pick<Photo, 'image' | 'source' | 'takenAt'>) {
  const link = node('a');
  const url = URL.createObjectURL(photo.image);
  link.href = url;
  link.download = 'walker-' + photo.source + '-' + new Date(photo.takenAt).toISOString().replace(/[.:]/g, '-') + '.jpg';
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 15_000);
}

export const albumLimit = 36;

export async function readAlbum(slot: string) {
  const records = await transaction<Photo[]>('readonly', store => store.index('slot').getAll(slot, albumLimit));
  return records.filter(photo => photo.slot === slot && photo.image instanceof Blob && photo.image.size > 0)
    .map(photo => photo.basinVersion === 2 ? photo : { ...migratedPoint(photo), basinVersion: 2 as const })
    .sort((a, b) => a.takenAt - b.takenAt || a.id.localeCompare(b.id));
}

export function asCreditPhoto({ image, caption, source, hour }: Photo): CreditPhoto {
  return { image, caption, lens: lenses[source] ?? 'Field photograph', time: dialTime(hour) };
}

export async function saveAlbum(slot: string, photos: readonly Omit<Photo, 'id' | 'slot'>[]) {
  if (photos.length > albumLimit) throw new Error('Too many photographs.');
  if (!photos.length) return;
  const db = await database();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction('photos', 'readwrite');
    const store = tx.objectStore('photos');
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(tx.error ?? new Error('Photo storage interrupted'));
    photos.forEach((photo, index) => store.add({ ...photo, slot, id: String(index).padStart(2, '0') }));
  });
}

const storageMessage = 'Photo storage is unavailable. Download pictures you want to keep.';

export function createPhotos(ctx: Voyage, slot: string, shoot: (mode: PhotoCamera) => HTMLCanvasElement | undefined) {
  const photos: Photo[] = [];
  const stored = new Set<string>();
  let storageOK = true;
  let exposing = false;
  let print: ReturnType<typeof cockpitPrint> | undefined;
  let pinned: string | undefined;
  let pinRevision = 0;
  let pinBusy = false;
  let refreshPrintLabel: (() => void) | undefined;

  async function updatePrint(photo: Photo, remember: boolean) {
    const revision = ++pinRevision;
    const image = await createImageBitmap(photo.image);
    try {
      if (revision !== pinRevision || !ctx.canvas.isConnected) return false;
      if (remember) localStorage.setItem(printKey(slot), photo.id);
      print ??= cockpitPrint(ctx.model);
      print.show(image);
      pinned = photo.id;
      refreshPrintLabel?.();
      ctx.render();
      return true;
    } finally {
      image.close();
    }
  }

  function removePrint(remember: boolean) {
    if (remember) localStorage.removeItem(printKey(slot));
    pinRevision++;
    pinned = undefined;
    print?.clear();
    ctx.render();
  }

  if (__GAME__ && slot && !ctx.fieldLog?.grafted) {
    let id: string | null = null;
    try { id = localStorage.getItem(printKey(slot)); } catch { /* Photo storage is optional. */ }
    if (id) {
      // Keep the selected ID available so a delete can invalidate a late decode.
      pinned = id;
      const revision = pinRevision;
      void transaction<Photo | undefined>('readonly', store => store.get([slot, id]))
        .then(photo => {
          if (revision !== pinRevision) return;
          if (photo?.image instanceof Blob && photo.image.size) return updatePrint(photo, false);
          removePrint(true);
          refreshPrintLabel?.();
          return;
        })
        .catch(() => {});
    }
  }
  // Read the full roll only when requested.
  let loading: Promise<void> | undefined;
  const load = () => loading ??= readAlbum(slot)
    .then(records => {
      photos.push(...records);
      for (const photo of records) stored.add(photo.id);
    })
    .catch(() => { storageOK = false; });

  if (__GAME__) creditAlbums.set(ctx, async () => {
    await load();
    return photos.filter(photo => photo.slot === slot && photo.image instanceof Blob && photo.image.size > 0)
      .sort((a, b) => a.takenAt - b.takenAt || a.id.localeCompare(b.id))
      .map(asCreditPhoto);
  });

  function save(photo: Photo) {
    if (!storageOK) return Promise.resolve();
    return transaction('readwrite', store => store.put(photo)).then(() => {
      stored.add(photo.id);
    }, () => { storageOK = false; });
  }

  function shutter(mode: PhotoCamera, target: Element | null) {
    if (!target) return;
    const trigger = button(mode === 'survey' ? 'survey-shutter' : mode + '-photo', 'Photo');
    trigger.className = 'photo-shutter';
    trigger.title = 'Take a photo through the ' + lenses[mode].toLowerCase();
    trigger.setAttribute('aria-label', trigger.title);
    const status = node('span', mode + '-photo-status');
    status.className = 'photo-feedback';
    status.setAttribute('role', 'status');
    if (mode === 'survey') target.querySelector('#skip-wreck-scene')!.before(trigger, status);
    else target.append(trigger, status);
    let idle: ReturnType<typeof setTimeout> | undefined;
    const report = (message: string) => {
      status.textContent = message;
      clearTimeout(idle);
      idle = setTimeout(() => { status.textContent = ''; }, 4000);
    };
    trigger.onclick = async () => {
      if (exposing) return;
      exposing = true;
      trigger.setAttribute('aria-busy', 'true');
      try {
        await load();
        if (photos.length >= albumLimit) {
          report('36 photos saved. Delete a photo on the clipboard to make room.');
          return;
        }
        const frame = shoot(mode);
        if (!frame) {
          report(mode === 'graft' ? 'Choose an exterior view to take a photo.' :
            mode === 'drone' ? 'Launch the drone to take a photo.' :
            mode === 'scope' ? 'Lower the scope to take a photo.' : 'Wear the goggles on foot to take a photo.');
          return;
        }
        const { x, z } = (mode === 'goggles' ? ctx.waypointPosition?.() : undefined) ?? ctx.pose;
        const reading = mode === 'survey' ? frame.dataset.bearing : mode === 'graft' ? ctx.canvas.dataset.graftBearing :
          mode === 'drone' ? ctx.canvas.dataset.droneHeading :
          mode === 'scope' ? ctx.canvas.dataset.scopeBearing : ctx.canvas.dataset.gogglesBearing;
        const bearing = Number(reading) || 0;
        const takenAt = Date.now();
        const hour = ctx.hour;
        const image = await picture(frame);
        const id = crypto.randomUUID?.() ?? Array.from(crypto.getRandomValues(new Uint32Array(3))).join('-');
        const photo: Photo = { basinVersion: 2, slot, id, takenAt, hour, x, z, bearing, image, source: mode, caption: '' };
        photos.push(photo);
        await save(photo);
        report(storageOK ? 'Photo saved to clipboard' : storageMessage);
      } catch {
        report('Photo could not be taken. Try again.');
      } finally {
        exposing = false;
        trigger.removeAttribute('aria-busy');
      }
    };
  }

  shutter('survey', document.querySelector('#wreck-scene'));
  shutter('drone', document.querySelector('#drone-panel .drone-command'));
  shutter('scope', document.querySelector('#pilot-periscope .scope-controls'));
  shutter('goggles', document.querySelector('#goggles-controls'));

  albums.set(ctx, (back, mark) => {
    const page = node('section', 'field-photos');
    const feedback = node('p', 'photo-album-status', 'Opening photographs…');
    feedback.setAttribute('role', 'status');
    const actions = node('div', 'photo-album-actions');
    const previous = button('photo-previous', 'Previous');
    const next = button('photo-next', 'Next');
    const count = node('span', 'photo-count');
    const returnToChart = button('photo-back', 'Back to clipboard');
    returnToChart.onclick = back;
    actions.append(returnToChart, previous, count, next);
    const figure = node('figure', 'photo-frame');
    const details = node('div', 'photo-details');
    const caption = node('textarea', 'photo-caption');
    caption.rows = 2;
    caption.maxLength = 240;
    const label = node('label', '', 'Caption');
    label.htmlFor = caption.id;
    const commands = node('div', 'photo-commands');
    const exportPhoto = button('photo-download', 'Download');
    const pin = button('photo-mark', 'Mark on chart');
    const remove = button('photo-delete', 'Delete');
    const cockpitPin = __GAME__ && !ctx.fieldLog?.grafted ? button('photo-pin-cockpit', 'Pin in cockpit') : undefined;
    commands.append(exportPhoto, pin);
    if (cockpitPin) commands.append(cockpitPin);
    commands.append(remove);
    details.append(label, caption, commands);
    const local = node('p', 'photo-storage-note', 'Your cockpit print stays on this device. Use Journey Archive to transfer the photo roll.');
    page.append(actions, figure, details, feedback, local);
    let index = -1;
    let selected: Photo | undefined;
    let confirming = false;
    let deleting = false;

    function syncPrintButton() {
      if (!cockpitPin) return;
      const isPinned = !!selected && selected.id === pinned;
      cockpitPin.disabled = pinBusy || deleting || !selected || !stored.has(selected.id);
      if (isPinned) cockpitPin.setAttribute('aria-pressed', 'true');
      else cockpitPin.removeAttribute('aria-pressed');
      cockpitPin.textContent = isPinned ? 'Remove cockpit print' : 'Pin in cockpit';
    }

    refreshPrintLabel = syncPrintButton;
    if (cockpitPin) cockpitPin.onclick = async () => {
      if (!selected || pinBusy || deleting || !stored.has(selected.id)) return;
      const photo = selected;
      pinBusy = true;
      syncPrintButton();
      try {
        const removing = photo.id === pinned;
        if (removing) removePrint(true);
        else if (!await updatePrint(photo, true)) return;
        feedback.textContent = removing ? 'Print removed from cockpit.' : 'Photo clipped in the cockpit.';
      } catch {
        feedback.textContent = 'Could not change the cockpit print. Your photo is still in the journal.';
      } finally {
        pinBusy = false;
        syncPrintButton();
      }
    };

    function selectPhoto(nextIndex: number) {
      index = nextIndex;
      selected = photos[index];
      figure.replaceChildren();
      figure.hidden = details.hidden = !selected;
      previous.disabled = index <= 0;
      next.disabled = index >= photos.length - 1;
      count.textContent = selected ? `${index + 1} / ${photos.length}` : '';
      confirming = false;
      remove.textContent = 'Delete';
      feedback.textContent = storageOK ? selected ? '' : 'No photos yet. Use Photo on the drone or periscope.' : storageMessage;
      syncPrintButton();
      if (!selected) return;
      const image = node('img');
      image.alt = selected.caption || 'Walker or desert seen through the ' + lenses[selected.source].toLowerCase();
      const north = Math.round(-selected.x * 1.5);
      const east = Math.round(-selected.z * 1.5);
      const position = `${north < 0 ? 'S' : 'N'} ${Math.abs(north)} m · ${east < 0 ? 'W' : 'E'} ${Math.abs(east)} m`;
      const source = lenses[selected.source];
      const metadata = node('figcaption', '', `${source} · ${dialTime(selected.hour)} · BRG ${heading(selected.bearing)} · ${position}`);
      attachImage(image, selected.image);
      figure.append(image, metadata);
      caption.value = selected.caption;
      pin.disabled = !!ctx.fieldLog?.pins?.some(p => p.x === selected!.x && p.z === selected!.z);
      pin.textContent = pin.disabled ? 'On chart' : 'Mark on chart';
    }

    previous.onclick = () => selectPhoto(index - 1);
    next.onclick = () => selectPhoto(index + 1);
    caption.oninput = () => {
      if (!selected) return;
      selected.caption = caption.value;
      void save(selected).then(() => {
        if (!storageOK) feedback.textContent = storageMessage;
      });
    };
    exportPhoto.onclick = () => { if (selected) downloadPhoto(selected); };
    pin.onclick = () => {
      if (!selected) return;
      const location = { x: selected.x, z: selected.z, name: 'Photo ' + dialTime(selected.hour), notes: selected.caption };
      pin.disabled = mark(location);
      if (pin.disabled) pin.textContent = 'On chart';
      feedback.textContent = pin.disabled ? 'Photo location marked on the chart.' : 'The chart has no open waypoint slots.';
    };
    remove.onclick = async () => {
      if (!selected || deleting || pinBusy) return;
      if (!confirming) {
        confirming = true;
        remove.textContent = 'Confirm delete';
        feedback.textContent = 'Press Confirm delete to remove this photo.';
        return;
      }
      deleting = true;
      syncPrintButton();
      const photo = selected;
      try {
        if (stored.has(photo.id)) await transaction('readwrite', store => store.delete([slot, photo.id]));
        stored.delete(photo.id);
        if (photo.id === pinned) {
          try { localStorage.removeItem(printKey(slot)); } catch { /* Missing prints are cleared on load. */ }
          removePrint(false);
        }
        photos.splice(photos.indexOf(photo), 1);
        selectPhoto(Math.min(index, photos.length - 1));
      } catch {
        feedback.textContent = 'Photo could not be removed. Try again.';
      } finally {
        deleting = false;
        syncPrintButton();
      }
    };

    figure.hidden = details.hidden = true;
    previous.disabled = next.disabled = true;
    ctx.panel('Photos', page);
    void load().then(() => selectPhoto(photos.length - 1));
  });
  return (target: HTMLElement) => shutter('graft', target);
}

export function openPhotoAlbum(ctx: Voyage, back: () => void, mark: (location: PhotoLocation) => boolean) {
  albums.get(ctx)?.(back, mark);
}

export function loadCreditPhotos(ctx: Voyage): Promise<CreditPhoto[]> {
  return creditAlbums.get(ctx)?.() ?? Promise.resolve([]);
}
