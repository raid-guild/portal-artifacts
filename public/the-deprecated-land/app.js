(() => {
  'use strict';
  const root = document.documentElement;
  const calm = document.querySelector('#calm');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let manualCalm = false;
  const setCalm = value => {
    root.classList.toggle('calm', value);
    calm.setAttribute('aria-pressed', String(value));
    calm.querySelector('span').textContent = value ? '●' : '○';
  };
  setCalm(reduced.matches);
  reduced.addEventListener('change', e => { if (!manualCalm) setCalm(e.matches); });
  calm.hidden = false;
  calm.addEventListener('click', () => {
    manualCalm = true;
    setCalm(!root.classList.contains('calm'));
  });

  const progress = document.querySelector('#reading-progress');
  const label = document.querySelector('#progress-label');
  const poem = document.querySelector('#poem');
  const sections = [...poem.querySelectorAll('h2')];
  const links = [...document.querySelectorAll('nav a')];
  document.querySelector('.progress-wrap').hidden = false;
  let pending = false;
  function updateReading() {
    pending = false;
    const top = poem.getBoundingClientRect().top + scrollY;
    const end = poem.getBoundingClientRect().bottom + scrollY - innerHeight;
    const percent = Math.max(0, Math.min(100, Math.round((scrollY - top + 110) / Math.max(1, end - top + 110) * 100)));
    progress.value = percent;
    label.textContent = `${percent}%`;
    let active = sections[0];
    for (const heading of sections) if (heading.getBoundingClientRect().top <= 160) active = heading;
    links.forEach(link => {
      if (link.hash === `#${active.id}`) link.setAttribute('aria-current', 'true');
      else link.removeAttribute('aria-current');
    });
  }
  function scheduleUpdate() {
    if (!pending) { pending = true; requestAnimationFrame(updateReading); }
  }
  addEventListener('scroll', scheduleUpdate, { passive: true });
  addEventListener('resize', scheduleUpdate);
  document.fonts.ready.then(updateReading);
  updateReading();

  // Native anchors keep deep links, browser history, and no-script reading intact.
  document.querySelectorAll('a[href^="#"]').forEach(link => {
    link.addEventListener('click', () => {
      const target = document.getElementById(link.hash.slice(1));
      if (target?.hasAttribute('tabindex')) target.focus({ preventScroll: true });
    });
  });

  const copy = document.querySelector('#copy');
  const dialog = document.querySelector('#copy-dialog');
  const textarea = document.querySelector('#copy-text');
  const status = document.querySelector('#copy-status');
  // Match poem.txt, including its canonical section spacing; no decorative copy.
  function poemText() {
    const blocks = [...poem.querySelectorAll('.movement')].map((section, i) => {
      const heading = section.querySelector('h2').textContent;
      const lines = [...section.querySelectorAll('.poem-line')].map(line => line.textContent).join('\n');
      return `${heading}\n${i === 0 ? '\n' : ''}${lines}`;
    });
    return `THE DEPRECATED LAND\n\n${blocks.join('\n\n')}`;
  }
  copy.hidden = false;
  copy.addEventListener('click', async () => {
    const text = poemText();
    try {
      const policy = document.permissionsPolicy || document.featurePolicy;
      if (window.origin === 'null' || (policy && !policy.allowsFeature('clipboard-write'))) {
        throw Error('Clipboard restricted by the embedding page');
      }
      if (!navigator.clipboard?.writeText) throw Error('Clipboard unavailable');
      await navigator.clipboard.writeText(text);
      status.textContent = 'Poem copied.';
    } catch {
      textarea.value = text;
      dialog.showModal();
      textarea.focus();
      textarea.select();
      status.textContent = '';
    }
  });
  document.querySelector('#close-dialog').addEventListener('click', () => dialog.close());
})();
