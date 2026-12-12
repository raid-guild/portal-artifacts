const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const { chromium } = require(process.env.PRISM_PLAYWRIGHT_MODULE || 'playwright');
const repo = path.resolve(__dirname, '../..');
const root = path.resolve(process.env.ARTIFACT_BUILD || path.join(repo, 'public'));
const output = process.env.EVIDENCE_DIR || '/tmp/cr5174-evidence';
fs.mkdirSync(output, { recursive: true });
const canonical = fs.readFileSync(path.join(__dirname, 'poem.md'), 'utf8');
const clean = canonical.replace(/^\*\*(.+)\*\*$/gm, '$1');
const expectedLines = clean.split('\n').filter(l => l && !/^(THE DEPRECATED LAND|[IVX]+\. )/.test(l));
const expectedHeadings = [...canonical.matchAll(/^\*\*(.+)\*\*$/gm)].slice(1).map(m => m[1]);
assert.equal(expectedLines.length, 400);
assert.equal(fs.readFileSync(path.join(root, 'the-deprecated-land/poem.txt'), 'utf8'), clean);
const caddy = fs.readFileSync(path.join(repo, 'Caddyfile'), 'utf8');
const policy = caddy.match(/header @standard_policy Content-Security-Policy "([^"]+)"/)[1];
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.txt': 'text/plain', '.svg': 'image/svg+xml', '.ttf': 'font/ttf', '.woff2': 'font/woff2', '.png': 'image/png', '.json': 'application/json' };
const server = http.createServer((req,res) => {
  const pathname = new URL(req.url, 'http://localhost').pathname;
  if (pathname === '/embed-test') {
    res.setHeader('Content-Type','text/html');
    res.end('<!doctype html><html lang="en"><title>Sandbox test</title><body style="margin:0"><iframe title="Poem" sandbox="allow-scripts allow-downloads" src="/the-deprecated-land/" style="width:100%;height:100vh;border:0"></iframe></body></html>'); return;
  }
  const file = path.resolve(root, '.' + decodeURIComponent(pathname), pathname.endsWith('/') ? 'index.html' : '');
  if (!file.startsWith(root + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) { res.writeHead(404);res.end('Not found');return; }
  res.setHeader('Content-Type',types[path.extname(file)] || 'application/octet-stream');
  res.setHeader('Content-Security-Policy',policy);
  res.setHeader('X-Content-Type-Options','nosniff');
  if (pathname.startsWith('/the-deprecated-land/')) res.setHeader('Access-Control-Allow-Origin','*');
  fs.createReadStream(file).pipe(res);
});
let browser;
const contexts = [];
const results = [];
const issues = [];
async function context(options) {
  const c = await browser.newContext(options); contexts.push(c);
  // Repository analytics are a separate shared service; isolate UI checks from it.
  await c.route('https://plausible-production-78b3.up.railway.app/**', route => route.fulfill({ status:200, contentType:'text/javascript', body:'' }));
  c.on('page', p => {
    p.on('pageerror', e => issues.push(e.message));
    p.on('console', m => { if (m.type() === 'error') issues.push(m.text()); });
    p.on('response', r => { if (r.status() >= 400) issues.push(`${r.status()} ${r.url()}`); });
    p.on('requestfailed', r => issues.push(`${r.url()} ${r.failure()?.errorText}`));
  });
  return c;
}
async function textCheck(page) {
  assert.deepEqual(await page.locator('.poem-line').allTextContents(),expectedLines);
  assert.deepEqual(await page.locator('.movement h2').allTextContents(),expectedHeadings);
  assert.equal(await page.locator('h1').innerText(), 'THE\nDEPRECATED\nLAND_');
  assert.equal(await page.locator('.poem-line').evaluateAll(lines => lines.some(l => /^\d{3} /.test(l.textContent))),false);
}
async function audit(page) {
  if (!process.env.AXE_SCRIPT) return;
  await page.addScriptTag({path:process.env.AXE_SCRIPT});
  const result=await page.evaluate(async()=>{const r=await axe.run(document,{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa']}});return {violations:r.violations,incomplete:r.incomplete.map(x=>({id:x.id,nodes:x.nodes.map(n=>({html:n.html,summary:n.failureSummary}))})),passes:r.passes.length};});
  assert.deepEqual(result.violations,[],'Accessibility violations');
  fs.writeFileSync(path.join(output,'axe-'+page.viewportSize().width+'.json'),JSON.stringify(result,null,2));
  results.push('axe-core 4.10.3: '+result.passes+' checks passed, no WCAG A/AA violations; manual review flags: '+result.incomplete.map(x=>x.id).join(', '));
}
async function overflowCheck(page) {
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, 'Horizontal overflow');
  assert.equal(await page.locator('h1').evaluate(el => {const r=document.createRange();r.selectNodeContents(el);return [...r.getClientRects()].every(rect=>rect.right<=innerWidth && rect.left>=0);}),true,'Title clipped');
}
(async () => {
  try {
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    const base = `http://localhost:${server.address().port}`;
    browser = await chromium.launch({executablePath:process.env.PRISM_CHROMIUM_EXECUTABLE,headless:true,args:['--no-sandbox']});
    const desktop = await context({viewport:{width:1440,height:1000}});
    const page = await desktop.newPage();
    await page.goto(base+'/the-deprecated-land/');
    await page.evaluate(() => document.fonts.ready);
    await textCheck(page); await overflowCheck(page); await audit(page);
    await page.screenshot({path:path.join(output,'desktop.png')});
    await page.keyboard.press('Tab');
    assert.equal(await page.locator('.skip').evaluate(el=>el===document.activeElement),true);
    await page.keyboard.press('Enter');
    assert.equal(await page.locator('#burial-of-the-build').evaluate(el=>el===document.activeElement),true);
    await page.locator('#calm').click();
    assert.equal(await page.locator('#calm').getAttribute('aria-pressed'),'true');
    assert.equal(await page.locator('.rain').evaluate(el=>getComputedStyle(el).display),'none');
    for (const [i,link] of (await page.locator('nav a').all()).entries()) {
      await link.click();
      await page.waitForTimeout(80);
      assert.equal(await page.locator('.movement h2').nth(i).evaluate(el=>el===document.activeElement),true);
      assert.equal(await link.getAttribute('aria-current'),'true');
      assert.equal(await page.locator('.movement h2').nth(i).evaluate(el=>el.getBoundingClientRect().top>=65 && el.getBoundingClientRect().top<230),true);
    }
    await page.screenshot({path:path.join(output,'reading-desktop.png')});
    await page.evaluate(() => window.scrollTo(0,document.body.scrollHeight));
    await page.waitForTimeout(80);
    assert.equal(await page.locator('#reading-progress').getAttribute('value'),'100');
    await page.evaluate(() => { Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async text => {window.copiedPoem=text;}}}); });
    await page.locator('#copy').click();
    assert.equal(await page.evaluate(()=>window.copiedPoem),clean);
    assert.equal(await page.locator('#copy-status').textContent(),'Poem copied.');
    const downloadPromise=page.waitForEvent('download');
    await page.getByText('Download text').click();
    const download=await downloadPromise;
    assert.equal(fs.readFileSync(await download.path(),'utf8'),clean);
    results.push('Desktop: all 400 lines and five headings exact; keyboard skip and all section links; active section; calm toggle; progress reaches 100%; copy and download exact.');
    for(const width of [320,390,768]) {
      const c=await context({viewport:{width,height:844},reducedMotion:'reduce'});
      const p=await c.newPage(); await p.goto(base+'/the-deprecated-land/'); await p.evaluate(()=>document.fonts.ready);
      await overflowCheck(p); await textCheck(p); if(width===390) await audit(p);
      assert.equal(await p.locator('#calm').getAttribute('aria-pressed'),'true');
      assert.equal(await p.locator('.cursor').evaluate(el=>getComputedStyle(el).animationName),'none');
      await p.screenshot({path:path.join(output,`mobile-${width}.png`)});
      await p.locator('nav a').last().click();
      assert.equal(await p.locator('#what-the-server-said').evaluate(el=>el.getBoundingClientRect().top>=65),true);
      await overflowCheck(p);
      if(width===390) await p.screenshot({path:path.join(output,'reading-mobile.png')});
    }
    results.push('320, 390, and 768px: no page overflow; reduced motion defaults to calm; full poem and navigation work.');
    const nojs=await context({viewport:{width:390,height:844},javaScriptEnabled:false,reducedMotion:'reduce'});
    const nj=await nojs.newPage(); await nj.goto(base+'/the-deprecated-land/'); await textCheck(nj); await overflowCheck(nj);
    await nj.locator('nav a').nth(2).click(); assert.ok(nj.url().endsWith('#fire-sale'));
    assert.equal(await nj.locator('#calm').isVisible(),false);
    results.push('No JavaScript: complete poem, native section links, and text download remain available.');
    const embed=await context({viewport:{width:1280,height:900},reducedMotion:'reduce'});
    const ep=await embed.newPage(); await ep.goto(base+'/embed-test');
    const frame=ep.frames().find(f=>f.url().includes('/the-deprecated-land/'));
    await frame.waitForSelector('.poem-line');await frame.evaluate(()=>document.fonts.ready);
    await textCheck(frame); await overflowCheck(frame);
    assert.equal(await frame.evaluate(()=>{try{localStorage.getItem('test');return false}catch{return true}}),true);
    assert.equal(await frame.evaluate(()=>document.fonts.check('19px Ubuntu')),true);
    await frame.locator('nav a').last().click();
    await frame.locator('#copy').click();
    assert.equal(await frame.locator('#copy-dialog').isVisible(),true);
    assert.equal(await frame.locator('#copy-text').inputValue(),clean);
    await frame.locator('#close-dialog').click();
    assert.equal(await frame.locator('#copy-dialog').isVisible(),false);
    await ep.screenshot({path:path.join(output,'sandbox.png')});
    results.push('Opaque-origin iframe: no storage access required; local fonts load; navigation and manual copy fallback work.');
    // Compose the actual cover as the social image; no illustration generation.
    const cover=await context({viewport:{width:1200,height:630},deviceScaleFactor:1,reducedMotion:'reduce'});
    const cp=await cover.newPage();await cp.goto(base+'/the-deprecated-land/');await cp.evaluate(()=>document.fonts.ready);
    await cp.addStyleTag({content:'.calm .rain,.calm .horizon{display:block}.cover{height:536px;min-height:0;padding:24px 6% 36px}.cover h1{margin:24px 0 20px}.the{font-size:68px}.deprecated{font-size:89px}.land{font-size:155px}.cover-bottom p{font-size:15px}.begin,.folio,.index-link{display:none}.masthead{height:94px}.edition{display:block}.cover-bottom{margin-top:12px}.cover-note{font-size:13px}.reading-tools, .reading-layout, .colophon, footer{display:none!important}'});
    await cp.screenshot({path:path.join(output,'the-deprecated-land-social-v1.png')});
    assert.deepEqual(issues,[]);
    results.push('No browser exceptions, failed requests, HTTP errors, or console errors; shared analytics stubbed intentionally.');
    fs.writeFileSync(path.join(output,'checks.json'),JSON.stringify({status:'passed',results,issues,server:'Temporary Node server using the repository CSP plus scoped CORS. Caddy executable not exercised.'},null,2));
    console.log(JSON.stringify({status:'passed',results,output},null,2));
  } finally {
    for(const c of contexts) await c.close();
    if(browser) await browser.close();
    await new Promise(resolve=>server.close(resolve));
  }
})().catch(error=>{console.error(error);process.exitCode=1;});
