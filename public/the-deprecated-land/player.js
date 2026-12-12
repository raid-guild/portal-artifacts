(() => {
  'use strict';
  const cues = window.poemReadingCues;
  const button = document.querySelector('#listen');
  const seek = document.querySelector('#listen-seek');
  const clock = document.querySelector('#listen-time');
  const status = document.querySelector('#listen-status');
  const shareButton = document.querySelector('#share-line');
  const shareDialog = document.querySelector('#share-line-dialog');
  const shareInput = document.querySelector('#share-line-url');
  const followButton = document.querySelector('#follow-reading');
  const sections = [...document.querySelectorAll('#poem .movement')];
  const lines = sections.map(section => [...section.querySelectorAll('.poem-line')]);
  const links = [...document.querySelectorAll('nav a[href^="#"]')];
  const motion = document.querySelector('.movement-atmosphere');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const audio = new Audio();
  audio.preload = 'metadata';
  audio.src = './reading.mp3';
  const lineNumber = Number(new URL(location.href).searchParams.get('line'));
  const linkedCue = Number.isInteger(lineNumber) && lineNumber > 0 && lineNumber <= cues?.length ? lineNumber - 1 : -1;
  let activeCue = -1;
  let pendingCue = linkedCue;
  let shareFeedback;
  let follow = true;
  let context;
  let music;
  let frame = 0;
  let starting = false;
  let buffering = false;
  let hasStarted = false;

  if (!Array.isArray(cues) || cues.length !== 400 || lines.flat().length !== cues.length) {
    button.disabled = true;
    status.textContent = 'The recording and poem are out of sync.';
    return;
  }

  function formatTime(seconds) {
    const time = Math.floor(seconds || 0);
    return `${String(Math.floor(time / 60)).padStart(2, '0')}:${String(time % 60).padStart(2, '0')}`;
  }

  function cueIndex(time) {
    let lo = 0;
    let hi = cues.length;
    while (lo < hi) {
      const mid = (lo + hi) >>> 1;
      if (cues[mid][0] <= time) lo = mid + 1;
      else hi = mid;
    }
    return Math.max(0, lo - 1);
  }

  function showCue(index = cueIndex(audio.currentTime)) {
    if (index === activeCue) return;
    if (activeCue >= 0) {
      const [, oldMovement, oldLine] = cues[activeCue];
      lines[oldMovement][oldLine].removeAttribute('aria-current');
      lines[oldMovement][oldLine].classList.remove('spoken-line');
    }
    activeCue = index;
    shareButton.disabled = false;
    const [, movement, line] = cues[index];
    const target = lines[movement][line];
    target.setAttribute('aria-current', 'true');
    target.classList.add('spoken-line');
    document.documentElement.dataset.listeningMovement = String(movement);
    if (follow && !audio.paused) {
      const rect = target.getBoundingClientRect();
      if (rect.top < innerHeight * .3 || rect.bottom > innerHeight * .68) {
        target.scrollIntoView({ block: 'center', behavior: reduced.matches || document.documentElement.classList.contains('calm') ? 'instant' : 'smooth' });
      }
    }
  }

  function update() {
    if (pendingCue < 0 && (hasStarted || audio.currentTime > 0)) showCue();
    clock.textContent = `${formatTime(audio.currentTime)} / ${formatTime(audio.duration)}`;
    seek.value = audio.duration ? String(Math.round(audio.currentTime / audio.duration * 1000)) : '0';
  }

  function tick() {
    update();
    if (!audio.paused && !audio.ended && !buffering) frame = requestAnimationFrame(tick);
  }

  function setFollow(value) {
    follow = value;
    followButton.hidden = value || audio.paused;
    if (value && activeCue >= 0) {
      const [, movement, line] = cues[activeCue];
      lines[movement][line].scrollIntoView({ block: 'center', behavior: reduced.matches ? 'instant' : 'smooth' });
    }
  }

  function setButton() {
    button.textContent = !audio.paused && !audio.ended ? 'Pause' : hasStarted && !audio.ended ? 'Resume' : 'Listen';
    button.setAttribute('aria-label', button.textContent + (button.textContent === 'Listen' ? ' to poem and music' : ' poem and music'));
    motion.classList.toggle('is-playing', !audio.paused && !audio.ended && !buffering);
    followButton.hidden = follow || audio.paused;
  }

  const chords = [[0, 7, 15, 19, 24], [3, 10, 15, 22, 27], [5, 12, 17, 24, 29], [7, 14, 19, 26, 31]];
  function tuneMusic() {
    if (!music || context.state !== 'running' || buffering || audio.paused) return;
    const [, movement] = cues[cueIndex(audio.currentTime)];
    const root = [0, 2, 0, -2, 0][movement];
    const notes = chords[Math.floor(audio.currentTime / 13.2) % chords.length];
    music.tones.forEach((tone, i) => tone.frequency.setTargetAtTime(55 * 2 ** ((notes[i] + root) / 12), context.currentTime, 1.7));
    const phase = Math.floor(audio.currentTime / 2.6);
    if (phase === music.phase || audio.paused) return;
    music.phase = phase;
    const note = notes[2 + phase % 3] + root + 12;
    const tone = context.createOscillator();
    const envelope = context.createGain();
    tone.type = 'sine';
    tone.frequency.value = 55 * 2 ** (note / 12);
    const now = context.currentTime;
    envelope.gain.setValueAtTime(0, now);
    envelope.gain.linearRampToValueAtTime(.06, now + 2.2);
    envelope.gain.linearRampToValueAtTime(0, now + 10.5);
    tone.connect(envelope).connect(music.gain);
    tone.start(now);
    tone.stop(now + 10.55);
  }

  async function prepareMusic() {
    const AudioEngine = window.AudioContext || window.webkitAudioContext;
    if (!AudioEngine) return;
    context ||= new AudioEngine();
    if (!music) {
      const gain = context.createGain();
      gain.gain.value = 0;
      gain.connect(context.destination);
      const filter = context.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 420;
      filter.connect(gain);
      const tones = [0, 1, 2, 3, 4].map((i) => {
        const tone = context.createOscillator();
        const mix = context.createGain();
        tone.type = i === 0 ? 'sine' : 'triangle';
        tone.detune.value = [0, -5, 4, -3, 6][i];
        mix.gain.value = [.44, .24, .16, .1, .07][i];
        tone.connect(mix).connect(filter);
        tone.start();
        return tone;
      });
      const swell = context.createOscillator();
      const depth = context.createGain();
      swell.frequency.value = .13;
      depth.gain.value = 140;
      swell.connect(depth).connect(filter.frequency);
      swell.start();
      music = { gain, tones, swell, phase: -1 };
    }
    await context.resume();
    return context.state === 'running';
  }

  function startMusic() {
    if (!music || context.state !== 'running' || audio.paused || buffering) return;
    music.gain.gain.setTargetAtTime(.09, context.currentTime, .5);
    tuneMusic();
  }

  function pauseMusic() {
    if (!context || !music) return;
    music.gain.gain.setTargetAtTime(0, context.currentTime, .2);
    setTimeout(() => { if (audio.paused) context.suspend(); }, 850);
  }

  button.addEventListener('click', async () => {
    if (starting) return;
    if (!audio.paused) { audio.pause(); return; }
    starting = true;
    const musicReady = prepareMusic().catch(() => false);
    if (audio.ended) audio.currentTime = 0;
    try {
      await audio.play();
      status.textContent = 'Playing poem.';
      musicReady.then(ready => {
        if (audio.paused) { pauseMusic(); return; }
        if (ready) startMusic();
        else status.textContent = 'Playing poem. Background music is unavailable.';
      });
    } catch {
      pauseMusic();
      status.textContent = 'Playback could not start. Please try again.';
    } finally {
      starting = false;
      setButton();
    }
  });

  function jumpTo(index, reveal = false) {
    if (audio.readyState) {
      pendingCue = -1;
      audio.currentTime = cues[index][0];
    } else pendingCue = index;
    showCue(index);
    if (reveal) {
      const [, movement, line] = cues[index];
      lines[movement][line].scrollIntoView({ block: 'center', behavior: 'instant' });
    }
  }

  audio.addEventListener('loadedmetadata', () => {
    seek.disabled = false;
    if (pendingCue >= 0) jumpTo(pendingCue);
    update();
  });
  if (linkedCue >= 0) {
    showCue(linkedCue);
    addEventListener('load', () => {
      if (activeCue === linkedCue && !hasStarted) jumpTo(linkedCue, true);
    }, { once: true });
  }

  const cueByLine = new Map(cues.map(([, movement, line], index) => [lines[movement][line], index]));
  document.querySelector('#poem').addEventListener('click', event => {
    const line = event.target.closest('.poem-line');
    if (!cueByLine.has(line) || window.getSelection()?.toString()) return;
    jumpTo(cueByLine.get(line));
  });
  shareButton.addEventListener('click', async () => {
    if (activeCue < 0) return;
    const url = new URL(location.protocol === 'file:' ? document.querySelector('link[rel="canonical"]').href : location.href);
    url.hash = '';
    url.searchParams.set('line', activeCue + 1);
    try {
      await navigator.clipboard.writeText(url.href);
      shareButton.textContent = 'Link copied';
      status.textContent = 'Line link copied.';
      clearTimeout(shareFeedback);
      shareFeedback = setTimeout(() => { shareButton.textContent = 'Share line'; }, 1600);
    } catch {
      shareInput.value = url.href;
      shareDialog.showModal();
      shareInput.select();
    }
  });
  audio.addEventListener('pause', () => { cancelAnimationFrame(frame); pauseMusic(); setButton(); update(); });
  audio.addEventListener('ended', () => { cancelAnimationFrame(frame); pauseMusic(); setButton(); status.textContent = 'End of poem.'; });
  audio.addEventListener('error', () => { cancelAnimationFrame(frame); pauseMusic(); setButton(); status.textContent = 'The narration could not load.'; });
  audio.addEventListener('waiting', () => { buffering = true; cancelAnimationFrame(frame); pauseMusic(); setButton(); });
  audio.addEventListener('playing', () => {
    buffering = false;
    hasStarted = true;
    startMusic();
    setButton();
    cancelAnimationFrame(frame);
    tick();
  });
  seek.addEventListener('input', () => { if (audio.duration) { audio.currentTime = Number(seek.value) / 1000 * audio.duration; update(); tuneMusic(); } });
  links.forEach((link, i) => link.addEventListener('click', () => {
    audio.currentTime = cues.find(cue => cue[1] === i)[0];
    update();
    tuneMusic();
  }));
  followButton.addEventListener('click', () => setFollow(true));
  addEventListener('wheel', () => { if (!audio.paused) setFollow(false); }, { passive: true });
  addEventListener('touchmove', () => { if (!audio.paused) setFollow(false); }, { passive: true });
  addEventListener('keydown', event => { if (event.target.matches?.('input, button, select, textarea')) return; if (['PageDown', 'PageUp', 'ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) setFollow(false); });
  setInterval(() => { if (!audio.paused) tuneMusic(); }, 500);
  setButton();
})();
