import { expect, type Page } from '@playwright/test';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';

const url = pathToFileURL(resolve('dist-game/Walker-Game.html')).href + '?export&measure';


export async function clock(page: Page) {
  await page.evaluate(() => {
    const pending = new Map<number, FrameRequestCallback>();
    let next = 0;
    let now = performance.now();
    Object.defineProperty(performance, 'now', { value: () => now });
    window.requestAnimationFrame = callback => {
      pending.set(++next, callback);
      return next;
    };
    window.cancelAnimationFrame = id => { pending.delete(id); };
    window.addEventListener('land-advance', event => {
      now += (event as CustomEvent<number>).detail * 1000;
      const callbacks = [...pending.values()];
      pending.clear();
      callbacks.forEach(callback => callback(now));
    });
  });
  return async (seconds: number, iterations = 1) => page.evaluate(([dt, count]) => {
    const renderer = window.walkerGait!.renderer;
    const render = renderer.render;
    try {
      // Intermediate frames only advance movement and collision.
      for (let i = 0; i < count; i++) {
        renderer.render = i < count - 1 ? () => {} : render;
        window.dispatchEvent(new CustomEvent('land-advance', { detail: dt }));
      }
    } finally {
      renderer.render = render;
    }
  }, [seconds, iterations]);
}

export async function openHarvest(page: Page) {
  await page.keyboard.press('r');
  const unit = page.locator('#resonance-unit');
  await expect(unit).toBeVisible();
  await expect(unit).toHaveAttribute('data-target', 'harvest');
  await expect(page.locator('#resonance-target')).toHaveValue('harvest');
  return unit;
}

export async function strikeHarvest(page: Page, tick: Awaited<ReturnType<typeof clock>>, strikes = 3) {
  await page.locator('#resonance-assist').check({force:true});
  await page.locator('#resonance-strike').focus();
  for (let i = 0; i < strikes; i++) {
    await tick(.725, i ? 2 : 1);
    await page.keyboard.press('Space');
  }
}

export async function harvestBed(page: Page, tick: Awaited<ReturnType<typeof clock>>, vat: 'red' | 'black') {
  const unit = await openHarvest(page);
  await strikeHarvest(page, tick);
  await expect(unit).toHaveAttribute('data-state', 'charged');
  await tick(.45, 2);
  const result = page.locator('.resonance-toast');
  await expect(result).toBeVisible();
  await expect(result).toContainText('Load transferred to the ' + vat + ' vat.');
  return result;
}

export async function load(page: Page, name:string, slot?:unknown) {
  const errors:string[]=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.goto(url);
  await page.click('#saved-journeys');
  await page.locator('#import-journey').setInputFiles(slot ? { name:name+".json", mimeType:"application/json", buffer:Buffer.from(JSON.stringify(slot)) } : resolve('game-tests/fixtures/Walker-'+name+'.json'));
  await page.click('[data-save-action=load]');
  const canvas=page.locator('#walker');
  await expect(canvas).toHaveAttribute('data-ready','true',{timeout:60000});
  const tick=await clock(page);
  const click=(id:string)=>page.locator('#'+id).evaluate((b:HTMLButtonElement)=>b.click());
  // Request a redraw even when the idle clock has no animation queued.
  async function refresh(seconds:number) {
    await tick(seconds);
    const {width,height}=page.viewportSize()!; await page.setViewportSize({width:width%4===0 ? width-2 : width+2,height});
  }
  return {canvas,tick,click,refresh,errors};
}
