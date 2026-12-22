import type { Action } from './voyage';
import { clickToLook, setClickToLook } from './control-preferences';
import './look-controls.css';

type LookAccess = {
  look(horizontal: number, vertical: number): void;
  actions(): Action[];
  hit(event: PointerEvent): Action | undefined;
  empty(event: PointerEvent): boolean;
  render(): void;
};

export function installLookControls(canvas: HTMLCanvasElement, access: LookAccess) {
  let started: { id: number; x: number; y: number } | undefined;
  const inspect = document.querySelector<HTMLButtonElement>('#inspect')!;
  let menuOrigin: HTMLElement = canvas;
  let inspectHold: { id: number; x: number; y: number; timer: number } | undefined;
  let discardInspectClick = false;
  const menu = document.createElement('div');
  menu.id = 'context-wheel';
  menu.role = 'menu';
  menu.setAttribute('aria-label', 'Nearby actions');
  menu.hidden = true;
  const holdLabel = document.createElement('span');
  holdLabel.className = 'inspect-hold-label';
  holdLabel.textContent = 'Hold for wheel';
  inspect.setAttribute('aria-label', inspect.textContent!.trim());
  inspect.append(holdLabel);
  inspect.setAttribute('aria-description', 'Tap for the list. Hold on a touchscreen for the action wheel.');
  inspect.setAttribute('aria-controls', `instrument ${menu.id}`);
  inspect.setAttribute('aria-expanded', 'false');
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
  function close(restoreFocus = true) {
    if (menu.hidden) return;
    menu.hidden = true;
    inspect.setAttribute('aria-expanded', 'false');
    if (restoreFocus) menuOrigin.focus({ preventScroll: true });
  }
  function centered() {
    const rect = canvas.getBoundingClientRect();
    return new PointerEvent('pointerup', {
      pointerType: 'mouse', clientX: rect.left + rect.width / 2, clientY: rect.top + rect.height / 2,
    });
  }
  function menuAt(x: number, y: number, target?: Action, origin?: HTMLButtonElement) {
    release();
    menuOrigin = origin ?? canvas;
    const nearby = access.actions();
    const actions = target
      ? [target, ...nearby.filter(action => action.label !== target.label)]
      : nearby;
    menu.style.setProperty('--wheel-x', x + 'px');
    menu.style.setProperty('--wheel-y', y + 'px');
    menu.hidden = false;
    if (origin) inspect.setAttribute('aria-expanded', 'true');
    function button(label: string, run: () => void) {
      const button = document.createElement('button');
      button.type = 'button';
      button.role = 'menuitem';
      button.textContent = label;
      button.onclick = run;
      menu.append(button);
      return button;
    }
    const pageSize = 6;
    const pageCount = Math.ceil(actions.length / pageSize);
    function page(index: number, paging = false) {
      menu.replaceChildren();
      actions.slice(index * pageSize, (index + 1) * pageSize).forEach((action, spot) => {
        const angle = (spot * 60 - 90) * Math.PI / 180;
        const item = button(action.label, () => { close(); action.run(); access.render(); });
        item.style.left = 50 + 35.5 * Math.cos(angle) + '%';
        item.style.top = 50 + 40 * Math.sin(angle) + '%';
      });
      if (available() && !origin) button(clickToLook() ? 'Use drag to look' : 'Enable click-to-look', () => {
        const enabled = !clickToLook();
        setClickToLook(enabled);
        close();
        hint(enabled ? 'Click empty space to look · Esc releases the cursor' : 'Drag to look around');
      }).className = 'wheel-aim-mode';
      const next = pageCount > 1
        ? button(`More · ${index + 1}/${pageCount}`, () => page((index + 1) % pageCount, true))
        : undefined;
      if (next) {
        next.className = 'wheel-more';
        next.setAttribute('aria-label', `More actions, page ${index + 1} of ${pageCount}`);
      }
      button('Close', () => close()).className = 'wheel-close';
      (paging ? next : menu.querySelector('button'))?.focus({ preventScroll: true });
    }
    page(0);
  }

  function cancelHold() {
    if (!inspectHold) return;
    clearTimeout(inspectHold.timer);
    inspectHold = undefined;
  }
  inspect.addEventListener('pointerdown', event => {
    if (!event.isPrimary) return;
    discardInspectClick = false;
    if (event.pointerType !== 'touch' || !contextAllowed()) return;
    const { pointerId, clientX, clientY } = event;
    inspectHold = { id: pointerId, x: clientX, y: clientY, timer: window.setTimeout(() => {
      cancelHold();
      if (!contextAllowed()) return;
      discardInspectClick = true;
      const point = centered();
      menuAt(clientX, clientY, access.hit(point), inspect);
    }, 520) };
  });
  document.addEventListener('pointerdown', event => {
    if (inspectHold && event.pointerId !== inspectHold.id) {
      discardInspectClick = true;
      cancelHold();
    }
  }, true);
  document.addEventListener('pointermove', event => {
    if (inspectHold?.id === event.pointerId &&
      Math.hypot(inspectHold.x - event.clientX, inspectHold.y - event.clientY) > 10) {
      discardInspectClick = true;
      cancelHold();
    }
  }, true);
  for (const name of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) {
    document.addEventListener(name, event => {
      if (inspectHold?.id === event.pointerId) cancelHold();
    }, true);
  }
  inspect.addEventListener('contextmenu', event => event.preventDefault());
  inspect.addEventListener('click', event => {
    if (!discardInspectClick || event.detail === 0) return;
    discardInspectClick = false;
    event.preventDefault();
    event.stopImmediatePropagation();
  }, true);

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
    if (!clickToLook() || !available() || event.pointerType !== 'mouse' || event.button !== 0) return;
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
    if (event.target instanceof HTMLElement && event.target.closest('dialog')) { release(); close(false); }
  });
  document.addEventListener('pointerdown', event => {
    if (!menu.hidden && event.target instanceof Node && !menu.contains(event.target) && event.target !== canvas) close(false);
  });
  document.addEventListener('visibilitychange', () => { if (document.hidden) { cancelHold(); release(); close(false); } });
  window.addEventListener('blur', () => { cancelHold(); release(); close(false); });
  new MutationObserver(() => {
    if (!available()) release();
    if (!contextAllowed()) { cancelHold(); close(false); }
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
    } else if (contextAllowed() && (event.key === 'ContextMenu' || (event.shiftKey && event.key === 'F10')) &&
      !(event.target instanceof HTMLElement && event.target.closest('input, select, textarea, [contenteditable]'))) {
      event.preventDefault();
      event.stopImmediatePropagation();
      const point = centered();
      menuAt(point.clientX, point.clientY, access.hit(point));
    } else if (!menu.hidden && event.key.length === 1 && event.key !== ' ' &&
      !event.ctrlKey && !event.metaKey && !event.altKey) {
      event.preventDefault();
      event.stopImmediatePropagation();
    }
  }, true);
}
