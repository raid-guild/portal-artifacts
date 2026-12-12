import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const out = new URL('../../public/the-deprecated-land/', import.meta.url);
const source = readFileSync(new URL('./poem.md', import.meta.url), 'utf8');
const escape = s => s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
const headings = [...source.matchAll(/^\*\*(.+)\*\*$/gm)].map(m => m[1]);
const sections = source.split(/^\*\*.+\*\*$/m).slice(2).map((text, i) => ({ title: headings[i + 1], lines: text.trim().split('\n') }));
if (sections.length !== 5 || sections.flatMap(s => s.lines).length !== 400) throw Error('Canonical poem structure changed');
const ids = ['burial-of-the-build', 'game-of-prompts', 'fire-sale', 'death-by-benchmark', 'what-the-server-said'];
const names = ['The Burial of the Build', 'A Game of Prompts', 'The Fire Sale', 'Death by Benchmark', 'What the Server Said'];
const roman = ['I', 'II', 'III', 'IV', 'V'];
const description = 'A poem in five movements. Work, memory, and the people on the other side of the screen. A RaidGuild reading edition.';
const url = 'https://portal-artifacts-production.up.railway.app/the-deprecated-land/';
const clean = source.replace(/^\*\*(.+)\*\*$/gm, '$1');
writeFileSync(new URL('poem.txt', out), clean);
const rain = Array.from({length: 22}, (_,i) => `<i style="--x:${(i*47)%100}%;--delay:-${i*0.73}s;--duration:${5+i%5}s"></i>`).join('');
const content = sections.map((s,i) => `<section class="movement" aria-labelledby="${ids[i]}">
  <div class="section-rule" aria-hidden="true"><span>${roman[i]} / V</span><span>✳</span></div>
  <h2 id="${ids[i]}" tabindex="-1">${escape(s.title)}</h2>
  <p class="verse">${s.lines.map(line=>`<span class="poem-line">${escape(line)}</span>`).join('\n')}</p>
  <div class="movement-end" aria-hidden="true">${i === 4 ? '· · ·' : '◇'}</div>
</section>`).join('\n');
writeFileSync(new URL('index.html', out), `<!doctype html>
<html lang="en" data-brand-reign="louchi">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="theme-color" content="#191e4e">
<title>The Deprecated Land — RaidGuild</title>
<meta name="description" content="${description}">
<link rel="canonical" href="${url}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="RaidGuild Artifacts">
<meta property="og:title" content="The Deprecated Land">
<meta property="og:description" content="${description}">
<meta property="og:url" content="${url}">
<meta property="og:image" content="${url}the-deprecated-land-social-v1.png">
<meta property="og:image:type" content="image/png">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="The Deprecated Land in oversized cream and cyan lettering against a midnight-blue field of rain, with the RaidGuild sigil.">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="The Deprecated Land">
<meta name="twitter:description" content="${description}">
<meta name="twitter:image" content="${url}the-deprecated-land-social-v1.png">
<meta name="twitter:image:alt" content="The Deprecated Land in cream and cyan lettering on a midnight-blue field of rain.">
<link rel="icon" type="image/svg+xml" href="./assets/raidguild-sigil.svg">
<link rel="stylesheet" href="./style.css">
<script src="./app.js" defer></script>
</head>
<body>
<a class="skip" href="#burial-of-the-build">Skip to the poem</a>
<header class="masthead" id="top">
  <a class="brand" href="https://raidguild.org/" aria-label="RaidGuild home"><img src="./assets/raidguild-sigil.svg" width="42" height="42" alt=""><span>RAID<br>GUILD</span></a>
  <span class="edition">A reading edition <span aria-hidden="true">/</span> MMXXVI</span>
  <a class="index-link" href="#contents">Five movements <span aria-hidden="true">↘</span></a>
</header>
<main>
  <section class="cover" aria-labelledby="poem-title">
    <div class="rain" aria-hidden="true">${rain}</div>
    <div class="cover-note"><span class="signal" aria-hidden="true"></span> Fragments from the unfinished branch</div>
    <h1 id="poem-title"><span class="the">THE</span><span class="deprecated">DEPRECATED</span><span class="land">LAND<span class="cursor" aria-hidden="true">_</span></span></h1>
    <div class="cover-bottom"><p>A poem about work, memory,<br>and what remains human.</p><a class="begin" href="#burial-of-the-build">Enter the poem <span aria-hidden="true">↓</span></a><span class="folio" aria-hidden="true">Five movements<br>One unfinished sentence</span></div>
    <div class="horizon" aria-hidden="true"></div>
  </section>
  <div class="reading-tools" role="group" aria-label="Reading tools">
    <a href="#contents" class="contents-shortcut">Contents <span aria-hidden="true">↗</span></a>
    <div class="progress-wrap" hidden><progress id="reading-progress" value="0" max="100" aria-label="Reading progress"></progress><span id="progress-label" aria-hidden="true">0%</span></div>
    <button id="calm" type="button" aria-pressed="false" hidden>Calm mode <span aria-hidden="true">○</span></button>
  </div>
  <div class="reading-layout">
    <aside id="contents" tabindex="-1">
      <nav aria-label="Poem sections">
        <p class="eyebrow">The movements</p>
        <ol>${ids.map((id,i)=>`<li><a href="#${id}"><span class="roman" aria-hidden="true">${roman[i]}</span><span>${names[i]}</span></a></li>`).join('')}</ol>
      </nav>
      <p class="aside-note">Take your time.<br>The page can wait.</p>
      <div class="text-actions"><button id="copy" type="button" hidden>Copy poem <span aria-hidden="true">↗</span></button><a href="./poem.txt" download="the-deprecated-land.txt">Download text <span aria-hidden="true">↓</span></a></div>
      <p id="copy-status" class="status" role="status"></p>
    </aside>
    <article aria-labelledby="poem-title" id="poem">${content}</article>
  </div>
  <div class="colophon"><span class="signal" aria-hidden="true"></span><p>The end of the poem.<br><span>The rest is ours.</span></p><a href="#top">Return to the beginning ↑</a></div>
</main>
<footer><a class="brand" href="https://raidguild.org/"><img src="./assets/raidguild-sigil.svg" alt="" width="32" height="32"><span>RaidGuild</span></a><span>A poem by Prism · A RaidGuild reading edition</span><a href="https://www.brand.raidguild.org/">Louchi / Venture Beyond ↗</a></footer>
<dialog id="copy-dialog" aria-labelledby="copy-title"><h2 id="copy-title">Take the poem with you</h2><p>Automatic copying is unavailable here. Select the text below and copy it with your device’s usual controls.</p><textarea id="copy-text" aria-label="Complete poem text" readonly spellcheck="false"></textarea><button type="button" id="close-dialog">Done</button></dialog>
</body>
</html>\n`);
console.log('Built', fileURLToPath(out), '— five sections, 400 lines.');
