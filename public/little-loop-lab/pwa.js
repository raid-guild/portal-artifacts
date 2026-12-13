(() => {
  if (location.protocol !== 'https:' && location.hostname !== 'localhost' && location.hostname !== '127.0.0.1') return;

  const header = document.querySelector('header');
  if (!header) return;
  const actions = document.createElement('div');
  actions.className = 'pwa-actions';
  actions.style.cssText = 'display:flex;flex-wrap:wrap;gap:.5rem;align-items:center';
  const showActions = () => {
    if (!actions.isConnected) header.append(actions);
  };

  const button = (label, action) => {
    const control = document.createElement('button');
    control.type = 'button';
    control.textContent = label;
    control.style.cssText = 'border:1.5px solid currentColor;border-radius:9px;background:var(--panel);color:var(--ink);padding:7px 10px;font-weight:750';
    control.addEventListener('click', action);
    showActions();
    actions.append(control);
    return control;
  };

  if (window.self !== window.top) {
    const link = document.createElement('a');
    link.href = new URL('./', location.href).href;
    link.target = '_blank';
    link.rel = 'noopener';
    link.textContent = 'Open app';
    link.style.cssText = 'color:var(--ink);font-weight:750';
    showActions();
    actions.append(link);
    return;
  }

  let prompt;
  let installButton;
  window.addEventListener('beforeinstallprompt', event => {
    event.preventDefault();
    prompt = event;
    if (window.matchMedia('(display-mode: standalone)').matches) return;
    installButton ||= button('Install app', async () => {
      if (!prompt) return;
      const currentPrompt = prompt;
      prompt = null;
      installButton.remove();
      installButton = null;
      try {
        await currentPrompt.prompt();
      } catch {
        const status = document.querySelector('#status');
        if (status) status.textContent = 'Installation could not start. Try the browser’s install menu.';
      }
    });
  });
  window.addEventListener('appinstalled', () => {
    prompt = null;
    installButton?.remove();
    installButton = null;
  });

  const isAppleMobile = /iPad|iPhone|iPod/.test(navigator.userAgent);
  if (isAppleMobile && window.self === window.top && !window.matchMedia('(display-mode: standalone)').matches) {
    button('Install help', () => {
      const status = document.querySelector('#status');
      if (status) status.textContent = 'To install, tap Share, then Add to Home Screen.';
    });
  }

  if (!('serviceWorker' in navigator) || !isSecureContext) return;
  let updateButton;
  let acceptedUpdate = false;
  const showUpdate = registration => {
    if (!registration.waiting || updateButton) return;
    updateButton = button('Update ready', () => {
      acceptedUpdate = true;
      registration.waiting?.postMessage({ type: 'SKIP_WAITING' });
    });
  };
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (acceptedUpdate) location.reload();
  });

  navigator.serviceWorker.register('./sw.js', { scope: './', updateViaCache: 'none' })
    .then(registration => {
      showUpdate(registration);
      const watchInstalling = () => {
        const worker = registration.installing;
        worker?.addEventListener('statechange', () => {
          if (worker.state === 'installed' && navigator.serviceWorker.controller) showUpdate(registration);
        });
        if (worker?.state === 'installed' && navigator.serviceWorker.controller) showUpdate(registration);
      };
      watchInstalling();
      registration.addEventListener('updatefound', watchInstalling);
    })
    .catch(() => {
      const status = document.querySelector('#status');
      if (status) status.textContent = 'Offline installation could not be prepared. The mixer remains available here.';
    });
})();
