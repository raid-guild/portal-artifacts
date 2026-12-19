import type { Action } from './voyage';
import './look-controls.css';

type LookAccess = {
  look(horizontal: number, vertical: number): void;
  actions(): Action[];
  hit(event: PointerEvent): Action | undefined;
  empty(event: PointerEvent): boolean;
  render(): void;
};

const preference = 'the-long-crossing.click-to-look';

export function installLookControls(canvas: HTMLCanvasElement, access: LookAccess) {
  let enabled = false;
  try { enabled = localStorage.getItem(preference) === 'on'; } catch { /* Session preference still works. */ }
  let started: { id: number; x: number; y: number } | undefined;
  const menu = document.createElement('div');
  menu.id = 'context-wheel';
  menu.role = 'menu';
  menu.setAttribute('aria-label', 'Nearby actions');
  menu.hidden = true;
  const aim = document.createElement('div');
  aim.id = 'look-reticle';
  aim.setAttribute('aria-hidden', 'true');
  aim.hidden = true;
  const note = document.createElement('div');
  note.id = 'look-note';
  note.role = 'status';
  canvas.after(aim, note);
  document.body.append(menu);
  let timeout = 0;

  function hint(message: string) {
    note.textContent = message;
    clearTimeout(timeout);
    timeout = window.setTimeout(() => { note.textContent = ''; }, 4200);
  }
  const locked = () => document.pointerLockElement === canvas;
  const contextAllowed = () => !canvas.inert && !document.hidden && !document.querySelector('dialog[open]') &&
    canvas.dataset.wreckScene !== 'playing' && ['cockpit', 'deck', 'outside', 'bunk', 'monitor', 'hatch', 'porthole', 'service', 'culture'].includes(canvas.dataset.camera ?? '') &&
    canvas.dataset.droneRemote !== 'true' && canvas.dataset.droneExpanded !== 'true' &&
    !['active', 'deploying'].includes(canvas.dataset.periscope ?? '');
  const available = () => contextAllowed() && ['cockpit', 'deck', 'outside', 'bunk'].includes(canvas.dataset.camera ?? '');
  function release() {
    started = undefined;
    if (locked()) document.exitPointerLock();
    aim.hidden = true;
  }
  function close() {
    if (menu.hidden) return;
    menu.hidden = true;
    canvas.focus({ preventScroll: true });
  }
  function centered() {
    const rect = canvas.getBoundingClientRect();
    return new PointerEvent('pointerup', {
      pointerType: 'mouse', clientX: rect.left + rect.width / 2, clientY: rect.top + rect.height / 2,
    });
  }
  function menuAt(x: number, y: number, target?: Action) {
    release();
    const actions = access.actions();
    if (target && !actions.some(action => action.label === target.label)) actions.unshift(target);
    const width = Math.min(338, window.innerWidth - 12);
    menu.style.setProperty('--wheel-width', width + 'px');
    menu.style.left = Math.max(6, Math.min(window.innerWidth - width - 6, x - width / 2)) + 'px';
    menu.style.top = Math.max(6, Math.min(window.innerHeight - 280, y - 138)) + 'px';
    menu.hidden = false;
    function button(label: string, run: () => void) {
      const button = document.createElement('button');
      button.type = 'button';
      button.role = 'menuitem';
      button.textContent = label;
      button.onclick = run;
      menu.append(button);
      return button;
    }
    function page(index: number) {
      menu.replaceChildren();
      actions.slice(index, index + 6).forEach((action, spot) => {
        const angle = (spot * 60 - 90) * Math.PI / 180;
        const item = button(action.label, () => { close(); action.run(); access.render(); });
        item.style.left = 50 + 32 * Math.cos(angle) + '%';
        item.style.top = 50 + 40 * Math.sin(angle) + '%';
      });
      if (available()) button(enabled ? 'Use drag to look' : 'Enable click-to-look', () => {
        enabled = !enabled;
        try { localStorage.setItem(preference, enabled ? 'on' : 'off'); } catch { /* Session preference still works. */ }
        close();
        hint(enabled ? 'Click empty space to look · Esc releases the cursor' : 'Drag to look around');
      }).className = 'wheel-aim-mode';
      if (actions.length > 6) button(index + 6 < actions.length ? 'More actions' : 'First actions',
        () => page(index + 6 < actions.length ? index + 6 : 0)).className = 'wheel-more';
      menu.querySelector('button')?.focus({ preventScroll: true });
    }
    page(0);
  }

  canvas.addEventListener('contextmenu', event => {
    if (!contextAllowed() || event.pointerType === 'touch') return;
    event.preventDefault();
    const point = locked() ? centered() : event;
    menuAt(point.clientX, point.clientY, access.hit(point));
  });
  canvas.addEventListener('pointerdown', event => {
    if (!menu.hidden) {
      close();
      event.stopImmediatePropagation();
      return;
    }
    if (!enabled || !available() || event.pointerType !== 'mouse' || event.button !== 0) return;
    if (locked()) {
      event.stopImmediatePropagation();
      started = { id: event.pointerId, x: 0, y: 0 };
    } else if (access.empty(event) && !access.hit(event)) {
      started = { id: event.pointerId, x: event.clientX, y: event.clientY };
    }
  }, true);
  canvas.addEventListener('pointermove', event => {
    if (locked()) {
      event.stopImmediatePropagation();
      if (!available()) { release(); return; }
      if (event.movementX || event.movementY) access.look(-event.movementX * .004, -event.movementY * .004);
      return;
    }
    if (started && Math.hypot(started.x - event.clientX, started.y - event.clientY) > 5) started = undefined;
  }, true);
  canvas.addEventListener('pointerup', event => {
    const click = started?.id === event.pointerId && event.button === 0;
    started = undefined;
    if (!click || !available()) return;
    if (locked()) {
      event.stopImmediatePropagation();
      access.hit(centered())?.run();
      access.render();
    } else if (access.empty(event) && !access.hit(event)) {
      const fallback = () => hint('Mouse capture unavailable · Drag to look around');
      try {
        if (canvas.requestPointerLock) {
          canvas.focus({ preventScroll: true });
          canvas.requestPointerLock()?.catch(fallback);
        } else fallback();
      } catch { fallback(); }
    }
  }, true);
  canvas.addEventListener('pointercancel', () => { started = undefined; });
  document.addEventListener('pointerlockchange', () => {
    if (locked() && (!available() || !menu.hidden)) { release(); return; }
    aim.hidden = !locked();
    if (locked()) hint('Esc releases the cursor');
  });
  document.addEventListener('pointerlockerror', () => hint('Mouse capture unavailable · Drag to look around'));
  document.addEventListener('focusin', event => {
    if (event.target instanceof HTMLElement && event.target.closest('dialog')) { release(); close(); }
  });
  document.addEventListener('pointerdown', event => {
    if (!menu.hidden && event.target instanceof Node && !menu.contains(event.target) && event.target !== canvas) close();
  });
  document.addEventListener('visibilitychange', () => { if (document.hidden) { release(); close(); } });
  window.addEventListener('blur', () => { release(); close(); });
  new MutationObserver(() => {
    if (!available()) release();
    if (!contextAllowed()) close();
  }).observe(canvas, {
    attributes: true, attributeFilter: ['inert', 'data-camera', 'data-wreck-scene', 'data-drone-remote', 'data-drone-expanded', 'data-periscope'],
  });
  window.addEventListener('keydown', event => {
    if (event.key === 'Escape' && (locked() || !menu.hidden)) {
      event.preventDefault();
      event.stopImmediatePropagation();
      release(); close();
    } else if (!menu.hidden && ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(event.key)) {
      const buttons = Array.from(menu.querySelectorAll('button'));
      const direction = event.shiftKey || event.key === 'ArrowUp' || event.key === 'ArrowLeft' ? -1 : 1;
      buttons[(buttons.indexOf(document.activeElement as HTMLButtonElement) + direction + buttons.length) % buttons.length]?.focus();
      event.preventDefault();
      event.stopImmediatePropagation();
    } else if (contextAllowed() && (event.key === 'ContextMenu' || (event.shiftKey && event.key === 'F10'))) {
      event.preventDefault();
      event.stopImmediatePropagation();
      const point = centered();
      menuAt(point.clientX, point.clientY, access.hit(point));
    }
  }, true);
}
