// The hosted shell captures the install offer before the game bundle loads.
if (window.isSecureContext && window.top === window) {
  window.addEventListener('beforeinstallprompt', event => {
    event.preventDefault();
    window.walkerInstallPrompt = event;
    window.dispatchEvent(new Event('walker-install-offer'));
  });
  window.addEventListener('appinstalled', () => {
    delete window.walkerInstallPrompt;
  });
}
