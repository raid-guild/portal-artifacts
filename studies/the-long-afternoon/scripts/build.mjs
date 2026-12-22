import {
  readFileSync,
  writeFileSync,
  mkdirSync,
  copyFileSync,
  existsSync,
} from 'node:fs'
import { fileURLToPath } from 'node:url'
process.chdir(fileURLToPath(new URL('../', import.meta.url)))
const out = '../../public/the-long-afternoon'
mkdirSync(out, { recursive: true })
const read = (file) => readFileSync(file, 'utf8')
const embed = (file) =>
  'data:image/webp;base64,' +
  readFileSync('src/packed/' + file + '.webp').toString('base64')
const code = [
  'water',
  'sound',
  'scene',
  'weather',
  'framing',
  'fish',
  'fishing',
  'bait',
  'nap',
  'angler',
  'walk',
  'dune',
  'light',
  'ambient',
  'walker',
  'guidance',
  'main',
  'arrival',
]
  .map((f) => read('src/' + f + '.js'))
  .join('\n')
const html = read('src/index.html')
  .replace('/*SCRIPT*/', () => code)
  .replace('/*CONTROLS*/', () => read('src/controls.css'))
  .replace('/*ARRIVAL*/', () => read('src/arrival.css'))
  .replace('<!--WORDMARK-->', () => read('src/wordmark.svg'))
  .replace('TITLE_IMAGE', () => embed('arrival'))
  .replace('BANK_IMAGE', () => embed('open-bank'))
  .replace('REST_IMAGE', () => embed('07-rest'))
  .replace('CEL_IMAGE', () => embed('gear'))
  .replace('BALLOON_IMAGE', () => embed('balloon'))
  .replace('RIDGE_IMAGE', () => embed('ridge'))
  .replace('LOOKOUT_IMAGE', () => embed('lookout'))
writeFileSync(out + '/index.html', html)
if (existsSync('public/artifact-social-v5.jpg'))
  copyFileSync('public/artifact-social-v5.jpg', out + '/artifact-social-v5.jpg')
