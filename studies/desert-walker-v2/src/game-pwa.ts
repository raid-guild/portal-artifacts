interface InstallPrompt extends Event {
  prompt(): Promise<unknown>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

declare global {
  interface Window {
    walkerInstallPrompt?: InstallPrompt;
  }
}

interface PwaState {
  canInstall: boolean;
  hasUpdate: boolean;
  status: string;
}

interface PwaTitle {
  isIdle(): boolean;
  showInstallHelp(): void;
  render(state: PwaState): void;
}

export function connectGamePwa(title: PwaTitle) {
  const manifest = document.querySelector<HTMLLinkElement>('link[rel="manifest"]');
  if (!window.isSecureContext || window.top !== window || !manifest ||
      !['https:', 'http:'].includes(location.protocol) || !('serviceWorker' in navigator)) return;

  const workers = navigator.serviceWorker;
  const scope = new URL('./', manifest.href);
  const displayMode = matchMedia('(display-mode: standalone)');
  const device = navigator as Navigator & { standalone?: boolean };
  const appleTouch = /iPhone|iPad|iPod/i.test(device.userAgent) ||
    (device.platform === 'MacIntel' && device.maxTouchPoints > 1);
  let installedHere = false;
  let registering = false;
  let registration: ServiceWorkerRegistration | undefined;
  let requestedUpdate: ServiceWorker | undefined;
  let updateTimer = 0;
  let readied = false;
  let status = 'Preparing offline play…';
  let readyCheck = 0;

  function render() {
    const installed = installedHere || displayMode.matches || device.standalone === true;
    title.render({
      canInstall: !installed && (!!window.walkerInstallPrompt || appleTouch),
      hasUpdate: !!registration?.waiting && !!workers.controller,
      status: status || (readied ? 'Available offline' : ''),
    });
  }

  function checkOffline() {
    const controller = workers.controller;
    if (!controller) return;
    const query = ++readyCheck;
    const channel = new MessageChannel();
    const update = (available: boolean) => {
      channel.port1.close();
      if (query !== readyCheck) return;
      readied = available;
      if (!requestedUpdate) status = '';
      render();
    };
    const timer = window.setTimeout(() => update(false), 4000);
    channel.port1.onmessage = event => {
      window.clearTimeout(timer);
      update(event.data?.ready === true);
    };
    try {
      controller.postMessage({ type: 'CHECK_OFFLINE' }, [channel.port2]);
    } catch {
      window.clearTimeout(timer);
      update(false);
    }
  }

  function watch(worker: ServiceWorker) {
    worker.addEventListener('statechange', () => {
      if (worker.state === 'redundant' && !workers.controller) status = 'Offline download unavailable';
      render();
    });
  }

  workers.addEventListener('controllerchange', () => {
    const apply = requestedUpdate !== undefined && workers.controller === requestedUpdate;
    requestedUpdate = undefined;
    window.clearTimeout(updateTimer);
    if (apply && title.isIdle()) {
      location.reload();
      return;
    }
    status = '';
    checkOffline();
    render();
  });
  window.addEventListener('walker-install-offer', render);
  window.addEventListener('appinstalled', () => {
    installedHere = true;
    render();
  });
  displayMode.addEventListener('change', render);
  window.addEventListener('pageshow', checkOffline);
  window.addEventListener('online', () => {
    if (workers.controller && registration) void registration.update().catch(() => {});
    else void register();
    checkOffline();
  });

  async function register() {
    if (registering) return;
    registering = true;
    if (!workers.controller) status = 'Preparing offline play…';
    render();
    try {
      const registered = await workers.register(new URL('sw.js', scope), {
        scope: scope.href,
        updateViaCache: 'none',
      });
      if (registered !== registration) {
        registered.addEventListener('updatefound', () => {
          if (registered.installing) watch(registered.installing);
          render();
        });
      }
      registration = registered;
      if (registered.installing) watch(registered.installing);
      if (workers.controller) checkOffline();
    } catch {
      status = 'Offline download unavailable';
    } finally {
      registering = false;
    }
    render();
  }

  void register();
  return {
    async install() {
      if (!title.isIdle()) return;
      const offer = window.walkerInstallPrompt;
      if (!offer) {
        if (appleTouch) title.showInstallHelp();
        return;
      }
      delete window.walkerInstallPrompt;
      try {
        await offer.prompt();
        installedHere = (await offer.userChoice).outcome === 'accepted';
      } catch {
        status = 'Use your browser menu to install the game.';
      }
      render();
    },
    update() {
      if (!title.isIdle() || requestedUpdate || !registration?.waiting) return;
      requestedUpdate = registration.waiting;
      status = 'Applying update…';
      updateTimer = window.setTimeout(() => {
        requestedUpdate = undefined;
        status = 'Update could not start. Try again.';
        render();
      }, 8000);
      requestedUpdate.postMessage({ type: 'SKIP_WAITING' });
      render();
    },
  };
}
