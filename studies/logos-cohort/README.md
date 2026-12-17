# RaidGuild x Logos cohort planning preview

Canonical editable source is `../../public/logos-cohort/index.html`. It follows the single-document, no-build pattern of `hyperlocal-ai-pilot`, using current Louchi tokens and fonts. CSS is inline; the page has no JavaScript, remote font dependency, forms, analytics, cookies, or storage. Font and unchanged logo files are local assets. `partnership.svg` is a standalone export of the original surrounding composition with both original logo files embedded unchanged.

This is an unapproved three-month proposal, not a recruitment launch. Applications remain disabled. The preview is noindex, nofollow, and noarchive. There is no production canonical URL, launcher, or published-event structured data. No production release or merge to main is authorized until Logos partner and legal copy approval and Dekan's explicit go are recorded. An automated review does not satisfy that hold.

## Run and inspect

Serve the repository's `public` directory with any static HTTP server and open `/logos-cohort/`. No app build is required. Opening `index.html` directly also displays the document with its adjacent assets.

The repository's optional packaging path is `node scripts/build-artifacts.mjs public <temporary-output>`. It generates the shared directory and injects the existing shared analytics/link scripts into the served copy. It does not change editable source. It is not a preview deployment command. This branch must not be uploaded to the shared production service while the approval hold remains.

Run the acceptance smoke check with the runtime-provided Playwright paths:

```sh
node studies/logos-cohort/check-preview.cjs
```

`PRISM_PLAYWRIGHT_MODULE` and `PRISM_CHROMIUM_EXECUTABLE` select the runtime browser. Alternatively provide a local Playwright module. `COHORT_CHECK_OUTPUT` selects the screenshot/report directory. Optional `COHORT_AXE_MODULE` points to `@axe-core/playwright` for WCAG 2.1 AA checks. The script runs its own temporary local server, uses the existing Caddy CSP, and always closes the browser and server. It covers 320/390/768/1440px, keyboard FAQ and skip link, disabled CTAs, assets, reduced motion, and a sandboxed iframe with `allow-scripts allow-same-origin`. It does not deploy anything.

## Sources and assets

The canonical RaidGuild brand source is commit `0297d22bacce901b8e77b4e68c6b02fdd79f8036` in [raid-guild/brand](https://github.com/raid-guild/brand/tree/0297d22bacce901b8e77b4e68c6b02fdd79f8036). `AGENTS.md`, generated brand tokens, and package font faces were read. This static document uses the Louchi palette, Venture Beyond Extended / Retalic / native Italic, Ubuntu, and Ubuntu Mono; it does not add a React runtime. The font licenses and upstream Venture Beyond checksums are bundled.

RaidGuild's black crossed-swords master mark comes from `public/assets/logos/symbol-black.svg`. Logos' primary dark mark comes from `Digital/SVG/Logos - Primary Logo - Black.svg` in the [official brand-mark archive](https://logos.co/brand-kit/brand-marks.zip), linked by the [Logos design guide](https://logos.co/design-guide). Its actual fill is `#152521`; it has not been changed to black. Both files retain their original viewBox, paths, colors, proportions, and internal space. There are no CSS filters, rotation, cropping, logo shadows, or stretched image dimensions. The page uses `object-fit: contain` and separate cream fields with extra margins. Connecting lines stop beneath these fields. The SVG export embeds the original bytes as data URIs and uses `preserveAspectRatio="xMidYMid meet"`.

`asset-provenance.json` records source URLs, archive entry, and SHA-256 for every vendored file. Current claim and link audits, screenshots, public-output safety review, SEO/AEO review, and the complete decision inventory are saved as request artifacts for the exact implementation head. Source checking does not constitute partner approval.
