// Optional refresh from the portal's own typeface. Outlining just these
// two words and the article avoids a font request from a sandboxed frame.
import { execFileSync } from 'node:child_process'
import { writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
process.chdir(fileURLToPath(new URL('../', import.meta.url)))
const font =
  process.argv[2] || '../desert-walker-v2/src/assets/VentureBeyond-Latin.woff2'
const lines = ['The Long', 'Afternoon'].map((text, row) => {
  const xml = execFileSync(
    'hb-view',
    [
      '--face-loader=ft',
      '--font-funcs=ft',
      '--font-size=100',
      '--margin=0',
      '--variations=wght=750,wdth=125',
      '--output-format=svg',
      font,
      text,
    ],
    { encoding: 'utf8' },
  )
  const paths = new Map(
    Array.from(xml.matchAll(/<g id="(glyph-.*?)">([\s\S]*?)<\/g>/g), (m) => [
      m[1],
      m[2].trim(),
    ]),
  )
  return Array.from(
    xml.matchAll(/<use xlink:href="#([^"]+)" x="([^"]+)"/g),
    (m, i) => {
      const path = paths.get(m[1])
      if (!path) return ''
      return (
        '<g transform="translate(' +
        Number((Number(m[2]) - i * 5.3).toFixed(2)) +
        ' ' +
        (74 + 88 * row) +
        ')">' +
        path.replace(/(\d+\.\d{2})\d+/g, '$1') +
        '</g>'
      )
    },
  ).join('\n')
})
if (lines.some((l) => l.length < 500))
  throw Error('No outlines in HarfBuzz output')
writeFileSync(
  'src/wordmark.svg',
  '<svg aria-hidden="true" viewBox="0 0 574 165" fill="currentColor" xmlns="http://www.w3.org/2000/svg">\n' +
    lines.join('\n') +
    '\n</svg>\n',
)
