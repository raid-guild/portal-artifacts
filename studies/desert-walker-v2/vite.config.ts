import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { defineConfig, type Plugin } from 'vite';

const outputBudgets = {
  javascript: 760_000,
  shaders: 120_000,
  radio: 5_000_000,
  horizon: 2_300_000,
  baseGlb: 10_000_000,
};

// The production viewer loads exactly one fixed model. Only register the
// optional loader plugins its GLB actually uses so Rollup can prune the rest.
function walkerLoader(): Plugin {
  return {
    name: 'walker-loader', apply: 'build', enforce: 'pre',
    transform(code, id) {
      if (!id.endsWith('/three/examples/jsm/loaders/GLTFLoader.js')) return;
      const path = fileURLToPath(new URL('../../public/desert-walker/assets/walker.glb', import.meta.url));
      this.addWatchFile(path);
      const glb = readFileSync(path);
      const manifest = JSON.parse(glb.toString('utf8', 20, 20 + glb.readUInt32LE(12)));
      for (const extension of [...(manifest.extensionsUsed ?? []), ...(manifest.extensionsRequired ?? [])]) {
        if (extension !== 'KHR_materials_transmission') this.error('Review Walker loader support for ' + extension);
      }
      return code.replace(/this\.register\( function \( parser \) \{\s*return new (GLTF\w+)\( parser[^;]*;\s*\} \);/g,
        (registration, name) => name === 'GLTFMaterialsTransmissionExtension' ? registration : '');
    },
  };
}

// Three ships its shader chunks as multiline string literals. Keep preprocessing
// directives and line boundaries intact for includes, unrolling and diagnostics.
function compactShaderWhitespace(): Plugin {
  return {
    name: 'walker-shader-whitespace',
    apply: 'build',
    enforce: 'pre',
    transform(code, id) {
      if (/\/src\/(ambience|shore-art|atmosphere|rear-camera|environment|world-quiet)\.ts$/.test(id)) {
        // Preserve shader includes on their own lines. These templates contain
        // only static GLSL, with no substitutions or JavaScript escapes.
        return code.replace(/((?:vertex|fragment)Shader: *)`([^`$]+)`/g,
          (_, key, shader: string) => key + JSON.stringify(shader.split('\n')
            .filter(line => !line.trimStart().startsWith('//'))
            .map(line => line.trimStart().startsWith('#') ? line.trim() : line.trim().replace(/ +([+-]) +/g, '$1').replace(/ *([<>?:(),;=*{}[\]\/]) */g, '$1'))
            .filter(Boolean).join('\n')));
      }
      if (!id.endsWith('/three/build/three.module.js')) return;
      // Keep the GLSL library as a single data resource shared by all materials.
      const shaders: string[] = [];
      const module = code.replace(/^(var \w+ = )(".*");$/gm, (line, prefix, literal) => {
        if (!literal.includes('\\n') || !/(?:vec[234]|#if)/.test(literal)) return line;
        const shader: string = JSON.parse(literal);
        const compact = shader.split('\n').map((source) => {
          const trimmed = source.trim();
          return trimmed.startsWith('#') ? trimmed : trimmed.replace(/ *([(),;=*{}[\]]) */g, '$1');
        });
        const index = shaders.push(compact.join('\n')) - 1;
        return prefix + 'walkerGLSL[' + index + '];';
      });
      if (!shaders.length) throw Error('Three shader library is missing');
      const ref = this.emitFile({ type: 'asset', name: 'shaders.json', source: JSON.stringify(shaders) });
      return 'const walkerGLSL = await (await fetch(import.meta.ROLLUP_FILE_URL_' + ref + ')).json();\n' + module;
    },
  };
}

function enforceOutputBudgets(game: boolean): Plugin {
  // The optional title, slot management and game-only simulation hooks have a
  // separate allowance. Reserve another 30 KB for the survey, wreck, tracking, arrival and flowers beyond
  // the shell allowance, plus 16 KB for pilot optics and adjustable rendering.
  // The journal, cabinet and bundled Resonance renderer have a separate game allowance.
  // Equipment, atmospheric hazards and the repair controls share 30 KB.
  // Chapter one adds 48 KB for the pump yard, archive, recurring wells, chart and recovery.
  // Game-only immersion controls, cabin signals, dispatch and return checkpoint add 16 KB.
  // Scope pins, staged contact discovery and survey recall add 3 KB in game mode.
  // The additional field records, seeded basin layout and portable harvest validation share 4 KB.
  // Reserve 24 KB in the game only for the three perimeter sites, moving carrier and surveys.
  // Game-only roaming route, fading tracks, moving obstacle and independent survey add 8 KB.
  // The game reserves 5 KB for the intercepted call, receiver fade and Signal page.
  // Long-range foliage, persistent Propagation controls and legacy save migration add 8 KB.
  // Lab 7 geometry, interior traversal, evidence and recording controls share 64 KB.
  // The game builds Lab 7’s tank membranes, cockpit fittings and worn surfaces
  // procedurally from 12 KB of code, without additional texture assets.
  // Survey perimeter navigation, weather, guidance and dispatch share 12 KB.
  // Sirocco shore machinery, assisted departure and water comparison add 8 KB.
  // Chapter closing film, album roll, transmission and milestone share 28 KB.
  // Gardener retrofit, procedural forest, light shafts and wildlife add 32 KB to the campaign.
  // The cultivation rig, five cinematic shots, score and independent ending stamp add 35 KB.
  // The study retains its original 760 KB limit.
  // The fused Walker, cinematic, live controls, heart and Witness share a game-only allowance.
  // Reports, journey archive, portable photos and read-only replays are campaign-only.
  const archiveBudget = 30_000;
  // Campaign only. Procedural basin detail, diegetic audio and the journal print.
  const quietBudget = 28_000;
  // Procedural fossil geometry, collision and the campaign's rendering optimizations.
  const fossilBudget = 6_000;
  // Campaign only. Input preferences, touch actions and the operator briefing.
  const operatorBudget = 10_000;
  // Three campaign discovery interiors and their shared printed props.
  const colonyBudget = 25_000;
  // Seven procedural Resonance instruments and shared Graft Heart feedback.
  const resonanceBudget = 10_000;
  // Installation, offline readiness and radio fallback in the campaign.
  const offlineBudget = 5_000;
  // Sirocco rod geometry and the save-before-fishing handoff use the remaining 3 KB plus 2 KB.
  const fishingBudget = 2_000;
  // Outdoor running controls, input reset and movement help.
  const runningBudget = 1_000;
  // Heart timing cues, Lab 7 cinematic clearance and merged Clipboard access.
  const graftPolishBudget = 1_000;
  const limits = { ...outputBudgets, javascript: outputBudgets.javascript + (game ? 36_000 + 30_000 + 16_000 + 56_000 + 30_000 + 48_000 + 16_000 + 3_000 + 4_000 + 24_000 + 5_000 + 24_000 + 8_000 + 5_000 + 8_000 + 64_000 + 12_000 + 12_000 + 8_000 + 28_000 + 32_000 + 35_000 + 84_000 + archiveBudget + quietBudget + fossilBudget + operatorBudget + colonyBudget + resonanceBudget + offlineBudget + fishingBudget + runningBudget + graftPolishBudget : 0) };
  return {
    name: 'walker-build-budgets',
    apply: 'build',
    generateBundle(_options, bundle) {
      const observed = { javascript: 0, shaders: 0, radio: 0, horizon: 0, baseGlb: 0 };
      let illustrations = 0;
      for (const output of Object.values(bundle)) {
        if (output.type === 'chunk') {
          observed.javascript += Buffer.byteLength(output.code);
        } else {
          const bytes = typeof output.source === 'string' ? Buffer.byteLength(output.source) : output.source.byteLength;
          if (/^assets\/colony-prints-[^/]+\.webp$/.test(output.fileName)) {
            if (!game || bytes > 120_000) this.error('Colony atlas exceeds the campaign allowance.');
          } else if (/^assets\/ending-(contract|gardener|graft)-[^/]+\.webp$/.test(output.fileName)) {
            illustrations += bytes;
            if (!game || illustrations > 900_000) this.error('Ending illustrations exceed the 900 KB campaign allowance.');
          } else if (/^assets\/lab-call-[^/]+\.mp3$/.test(output.fileName)) {
            if (!game || bytes > 320_000) this.error(`Lab recording has ${bytes} bytes. Game allowance is 320,000 bytes.`);
          } else if (/^assets\/gardener-call-[^/]+\.mp3$/.test(output.fileName)) {
            if (!game || bytes > 400_000) this.error(`Gardener transmission has ${bytes} bytes. Game allowance is 400,000 bytes.`);
          } else if (/^assets\/lab-(?:team|signal)-[^/]+\.webp$/.test(output.fileName)) {
            if (!game || bytes > 480_000) this.error(`Lab image exceeds the game-only 480 KB allowance.`);
          } else if (/^assets\/(?:landing|roamer|perimeter|retrieval|graft)-call-[^/]+\.mp3$/.test(output.fileName)) {
            if (!game || bytes > 96_000) this.error(`Dispatch recording has ${bytes} bytes. Game allowance is 96,000 bytes.`);
          } else if (output.fileName.endsWith('.mp3')) observed.radio += bytes;
          if (output.fileName.endsWith('.json')) observed.shaders += bytes;
          if (/^assets\/horizon-[^/]+\.png$/.test(output.fileName)) observed.horizon += bytes;
          if (/^assets\/walker-[^/]+\.glb$/.test(output.fileName)) observed.baseGlb += bytes;
        }
      }
      for (const kind of Object.keys(outputBudgets) as Array<keyof typeof outputBudgets>) {
        if (observed[kind] === 0 || observed[kind] > limits[kind]) {
          this.error(`${kind} build bytes: ${observed[kind]}. Expected 1–${limits[kind]} bytes.`);
        }
      }
    },
  };
}

function voyageEntry(game: boolean): Plugin {
  return {
    name: 'walker-voyage-entry',
    enforce: 'pre',
    transformIndexHtml(html) {
      if (!game) return html;
      const licenses = ['Venture-OFL.txt', 'Ubuntu-UFL.txt']
        .map(file => readFileSync(new URL('./src/assets/' + file, import.meta.url), 'utf8'))
        .join('\n\n');
      const notes = readFileSync(new URL('./src/playtest-notes.html', import.meta.url), 'utf8');
      const publication = readFileSync(new URL('./src/publication.html', import.meta.url), 'utf8');
      return html.replace('The Long Crossing · Walker study', 'The Long Crossing')
        .replace('</head>', '<!--\n' + licenses + '\n-->\n</head>')
        .replace('<body>', '<body class="game">' + notes + publication + '<style>body.game:not(:has(#game-title)):not(.voyage) main{visibility:hidden}</style>');
    },
    transform(code, id) {
      if (game && id.endsWith('/src/game-menu.ts')) return "import './game-type.css'; import './periscope.css'; import './photos.css'; import './specimens.css'; import './resonance.css'; import './cruise.css'; import './goggles.css'; import './advisory.css';\n" + code;
    },
    load(id) {
      if (!game && id.endsWith('/src/colony-print.ts')) return 'export function prepareColonyPrints() {}';
      if (!game && id.endsWith('/src/pump-layout.ts')) return 'export const pumpBounds = []; export function markPumpKnock() {}';
      if (!game && id.endsWith('/src/archive-layout.ts')) return 'export const archiveBounds = [];';
      if (!game && id.endsWith('/src/fossil-layout.ts')) return 'export const fossilSite = {}, fossilSolids = [];';
      if (!game && id.endsWith('/src/lab-layout.ts')) return 'export const labWalkBounds = []; export function labWalkable() { return true; } export function labFloor() {}';
      // Never load the game-only illustrated field journal or derelict in the study.
      if (!game && id.endsWith('/src/well-layout.ts')) return 'export const seededWellIds = []; export function wellLayout() { return []; }';
      if (!game && id.endsWith('/src/field-evidence.ts')) return 'export const fieldEvidence = {}';
      if (!game && id.endsWith('/src/landing-intro.ts')) return 'export function createLandingIntro() {}';
      if (!game && id.endsWith('/src/survey-relay.ts')) return 'export function createSurveyRelay() {}';
      if (!game && id.endsWith('/src/survey-boundary.ts')) return 'export function boundaryAt() { return { distance: 0, storm: 0, bearing: 0 }; } export function createSurveyBoundary() {} export const perimeterWarning = 0;';
      if (!game && id.endsWith('/src/retrieval.ts')) return 'export function playRetrieval() {} export function playGardener() {} export function playGraft() {} export function replayEnding() {}';
      if (!game && id.endsWith('/src/graft-campaign.ts')) return 'export function createGraftCampaign() {}';
      if (!game && id.endsWith('/src/roamer-call.ts')) return 'export function createRoamerCall() {}';
      if (!game && id.endsWith('/src/look-controls.ts')) return 'export function installLookControls() {}';
      if (!game && id.endsWith('/src/fieldwork.ts')) return 'export function createFieldwork() {}';
      if (!game && id.endsWith('/src/landmarks.ts')) return 'export function createLandmarks() {}';
      if (!game && id.endsWith('/src/goggles.ts')) return 'export function createGoggles() {}';
      if (!game && id.endsWith('/src/worms.ts')) return 'export const WORM_BED = {}; export function tintWormSand() {} export function createWormBed() {} export function onWormBed() {}';
      if (!game && id.endsWith('/src/photos.ts')) return 'export function createPhotos() {} export function deleteAlbum() {}';
      if (!game && id.endsWith('/src/culture-scene.ts')) return 'export function createCultureScene() {}';
      if (!game && id.endsWith('/src/culture-trail.ts')) return 'export function createCultureTrail() {}';
      if (!game && id.endsWith('/src/culture-bench.ts')) return 'export function createCultureBench() {}';
      if (!game && id.endsWith('/src/specimens.ts')) return 'export function createSpecimens() {}';
      if (!game && id.endsWith('/src/campaign-forest.ts')) return 'export function createCampaignForest() {}';
      if (!game && id.endsWith('/src/gardener-rig.ts')) return 'export function addCultivationRig() {}';
      if (!game && id.endsWith('/src/resonance.ts')) return 'export function createResonance() {}';
      if (!game && id.endsWith('/src/clipboard.ts')) return 'export function createClipboard() {} export function markWreck() {} export function showRecoveredPage() {}';
      if (!game && id.endsWith('/src/blossoms.ts')) return 'export function createBlossoms() {} export function nearestBlossoms() {}';
      if (!game && id.endsWith('/src/arrival.ts')) return 'export function createArrivalScene() {} export function surveyName() {}';
      if (!game && id.endsWith('/src/wreck.ts')) return 'export function createWreck() {} export function updateWreckSmoke() {}';
      if (!game && id.endsWith('/src/game-menu.ts')) {
        return 'export function bootGame() {}';
      }
    },
  };
}

export default defineConfig(({ mode }) => ({
  define: { __GAME__: JSON.stringify(mode === 'game') },
  build: { outDir: mode === 'game' ? 'dist-game' : 'dist' },
  publicDir: mode === 'game' ? 'public' : false,
  base: './',
  plugins: [voyageEntry(mode === 'game'), walkerLoader(), compactShaderWhitespace(), enforceOutputBudgets(mode === 'game')],
  server: {
    fs: {
      allow: ['.', fileURLToPath(new URL('../../public/desert-walker/assets/', import.meta.url))],
    },
  },
}));
