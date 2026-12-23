import { expect, test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { parseSave } from '../src/saves';
import { load } from './field-trial';

function glint(page: Page, name = 'Shutdown record glint') {
  return page.evaluate(name => {
    const cue = window.walkerModel!.parent!.getObjectByName(name) as import('three').Points<
      import('three').BufferGeometry, import('three').ShaderMaterial
    >;
    return cue.visible ? Number(cue.material.uniforms.light.value) : 0;
  }, name);
}

const pilotCue = 'Graft pilot glint';

function fleckTime(page: Page) {
  return page.evaluate(() => {
    const lab = window.walkerModel!.parent!.getObjectByName('Lab 7')!;
    const flecks = lab.getObjectByName('Lab 7 · airborne flecks') as import('three').Points<
      import('three').BufferGeometry, import('three').ShaderMaterial
    >;
    if (!flecks.visible || !flecks.geometry.getAttribute('position').count) throw Error('Missing airborne flecks');
    return flecks.material.uniforms.drift.value as number;
  });
}

test('Lab 7 · walk from the hatch to the lower bay and back without goggles', async ({ page }, info) => {
  test.setTimeout(420_000);
  await page.addInitScript(() => localStorage.setItem('walker:game-settings:v1',JSON.stringify({sound:false,volume:.5})));
  await page.emulateMedia({reducedMotion:'no-preference'});
  await page.setViewportSize({width:960,height:640});
  await page.context().setOffline(true);
  const slot = JSON.parse(readFileSync('game-tests/fixtures/Walker-86-Lab.json','utf8'));
  slot.journey.fieldLog.condition.goggles = 'stored';
  const { click, canvas, tick, errors } = await load(page,'86-Lab',slot);
  const shot = (name:string) => page.screenshot({path:info.outputPath(name+'.jpg'),quality:91,timeout:60000});
  const escape = () => page.keyboard.press('Escape');
  await page.keyboard.press('w');
  await tick(50);
  await tick(.15,3);
  await expect(canvas).toHaveAttribute('data-drive','parked');
  await expect(page.locator('#wreck-scene')).toHaveAttribute('data-site','lab');
  await tick(8.8);
  await shot('dome');
  await tick(6);
  await expect(page.locator('#wreck-scene')).toHaveAttribute('data-shot','roof-breach');
  await escape();
  await tick(.25);
  await click('stabilize');
  await click('stand');
  await tick(.45);
  async function walk(key:string, seconds:number) {
    await page.keyboard.down(key);
    const count=Math.ceil(seconds/.2);
    await tick(seconds/count,count+1);
    await page.keyboard.up(key);
    await tick(.05);
  }
  await walk('w',2.4);
  await click('hatch-toggle');
  await tick(5);
  await click('descend');
  await tick(4);
  await expect(canvas).toHaveAttribute('data-camera','outside');
  // Resolve displacement into movement keys using the current camera basis.
  // Only the keyboard moves the player, so all collision and stair checks apply.
  const location = () => page.evaluate(()=>{
    const camera=window.walkerGait!.camera;
    const root=window.walkerModel!.parent!.getObjectByName('Lab 7')!;
    const p=root.worldToLocal(camera.position.clone());
    const q=root.worldToLocal(camera.getWorldDirection(p.clone()).add(camera.position)).sub(p);
    q.y=0;
    q.normalize();
    return {x:p.x,y:p.y,z:p.z,fx:q.x,fz:q.z};
  });
  async function go(x:number,z:number, run = false) {
    if (run) await page.keyboard.down('Shift');
    const speed = run ? 3.4 : 2;
    try {
      for(let i=0;i<5;i++) {
        const p=await location();
        const dx=x-p.x, dz=z-p.z;
        if(Math.hypot(dx,dz)<.22) return p;
        const f=dx*p.fx+dz*p.fz, r=dz*p.fx-dx*p.fz;
        if(Math.abs(f)>.1) await walk(f>0?'w':'s',Math.abs(f)/speed);
        if(Math.abs(r)>.1) await walk(r>0?'d':'a',Math.abs(r)/speed);
      }
      const p=await location();
      expect(Math.hypot(x-p.x,z-p.z),JSON.stringify({x,z,p})).toBeLessThan(.25);
      return p;
    } finally {
      if (run) await page.keyboard.up('Shift');
    }
  }
  async function inspect(label:string) {
    await click('inspect');
    await page.locator('.action-grid').getByText(label,{exact:true}).evaluate((el:HTMLElement)=>el.click());
  }
  async function look(name:string, x:number,y:number,z:number) {
    await page.evaluate(([x,y,z])=>{
      const {camera,renderer}=window.walkerGait!;
      const scene=window.walkerModel!.parent!;
      const lab=scene.getObjectByName('Lab 7')!;
      const view=camera.clone();
      view.lookAt(lab.localToWorld(view.position.clone().set(x,y,z)));
      renderer.render(scene,view);
    },[x,y,z]);
    await shot(name);
  }
  const landing=await location();
  const metrics=JSON.parse((await canvas.getAttribute('data-frame-metrics'))!);
  console.log('Lab frame',metrics);
  expect(metrics.drawCalls).toBeLessThanOrEqual(400);
  expect(metrics.triangles).toBeLessThanOrEqual(690000);
  await go(landing.x,18.3);
  const bottom=await go(0,18.3);
  const top=await go(0,9);
  expect(top.y-bottom.y).toBeCloseTo(2.6,1);
  const drift = await fleckTime(page);
  await tick(.4, 2);
  expect(await fleckTime(page)).toBeGreaterThan(drift);
  await look('interior',0,3.85,0);
  await go(-5.8,6.6);
  await inspect('Inspect team photograph');
  await page.locator('#lab-team-photo img').evaluate((img:HTMLImageElement)=>img.decode());
  await click('lab-photo-turn');
  await expect(page.locator('#lab-team-photo')).toContainText('Mara Venn');
  await escape();
  await go(0,6.6);
  await go(0,.8);
  await go(5.4,.8);
  await inspect('Read field paper');
  await click('file-field-paper');
  await go(0,.8);
  await look('tanks',-5,4,-3);
  await go(0,-5.7);
  await go(-5,-5.7);
  await inspect('Play last transmission');
  await expect(page.locator('#lab-video')).toBeVisible();
  await expect(page.locator('.lab-video-badge')).toHaveText('LAB 7 / DR. MARA VENN');
  await tick(13);
  await expect(page.locator('#lab-caption')).toContainText('a forest');
  await shot('signal');
  await click('lab-transcript');
  await expect(page.locator('#lab-video')).toContainText('six months away');
  await escape();
  await go(6.6,-5.7);
  const lower=await go(6.6,-12.84);
  expect(top.y-lower.y).toBeCloseTo(2.48,1);
  await look('passage',1,1,-12.84);
  await look('hangar',0,2,-16);
  const beforeInspection=await page.evaluate(()=>JSON.parse(localStorage.getItem('the-long-crossing.journeys.v1')!)[0].journey.fieldLog);
  expect(beforeInspection.graftSeen).toBeFalsy();
  const across=await go(1,-12.84);
  expect(across.y).toBeCloseTo(lower.y,1);
  await look('graft',0,2.05,-16.2);
  await look('pilot',1.9,2.26,-16.36);
  const pilotPulse = await glint(page, pilotCue);
  expect(pilotPulse).toBeGreaterThan(0);
  await tick(.55);
  expect(await glint(page, pilotCue)).not.toBeCloseTo(pilotPulse, 2);
  await look('pilot-pulse',1.9,2.26,-16.36);
  await inspect('Inspect Graft remains');
  await expect(page.locator('#lab-graft-remains')).toContainText('X19');
  await escape();
  await tick(.2);
  expect(await glint(page, pilotCue)).toBe(0);
  expect(await glint(page)).toBeGreaterThan(0);
  await look('pilot-inspected',1.9,2.26,-16.36);
  await go(6.6,-12.84,true);
  await go(6.6,-17.4);
  const pulse = await glint(page);
  expect(pulse).toBeGreaterThan(0);
  await tick(.55);
  expect(await glint(page)).not.toBeCloseTo(pulse, 2);
  await inspect('Read shutdown record');
  expect(await glint(page)).toBeGreaterThan(0);
  await expect(page.locator('#lab-shutdown-record')).toContainText('LEVEL HIGH / FLOW 0.00');
  await click('lab-file-shutdown');
  await expect(page.locator('#lab-file-shutdown')).toBeDisabled();
  await escape();
  await tick(.2);
  expect(await glint(page)).toBe(0);
  await go(6.6,-5.7,true);
  await go(0,-5.7);
  await go(0,18.3);
  await go(landing.x,18.3);
  await go(landing.x,landing.z);
  await click('board');
  await tick(5);
  await expect(canvas).toHaveAttribute('data-camera','deck');
  await click('game-menu');
  await click('save-journey');
  const saved=parseSave(await page.evaluate(()=>JSON.stringify(JSON.parse(localStorage.getItem('the-long-crossing.journeys.v1')!)[0])));
  expect(saved.journey.fieldLog).toMatchObject({labPhoto:true,labRecording:true,graftSeen:true,labShutdown:true});
  expect(saved.journey.fieldLog?.chapter?.papers).toContain('lab');
  expect(errors).toEqual([]);
  await page.reload();
  await page.locator('#continue-journey').click();
  await expect(canvas).toHaveAttribute('data-ready','true',{timeout:60000});
  await expect(canvas).toHaveAttribute('data-camera','cockpit');
  expect(await glint(page, pilotCue)).toBe(0);
  expect(await glint(page)).toBe(0);
  expect(errors).toEqual([]);
});

test('Lab 7 · reduced-motion night approach fits a phone and returns to the pilot',async({page},info)=>{
  await page.setViewportSize({width:390,height:844});
  await page.emulateMedia({reducedMotion:'reduce'});
  const slot=JSON.parse(readFileSync('game-tests/fixtures/Walker-86-Lab.json','utf8'));
  slot.journey.hour=22;
  const {canvas,tick,errors}=await load(page,'night-lab',slot);
  await page.keyboard.press('w');
  await tick(50);
  await tick(.12,3);
  await expect(canvas).toHaveAttribute('data-drive','parked');
  const scene=page.locator('#wreck-scene');
  await expect(scene).toHaveAttribute('data-site','lab');
  await expect(scene).toBeVisible();
  const still = await fleckTime(page);
  const cue = await glint(page);
  const pilot = await glint(page, pilotCue);
  expect(cue).toBeGreaterThan(0);
  expect(pilot).toBeGreaterThan(0);
  await page.screenshot({path:info.outputPath('night.jpg'),quality:90,timeout:60000});
  await tick(6);
  await expect(scene).toBeHidden();
  expect(await fleckTime(page)).toBe(still);
  expect(await glint(page)).toBe(cue);
  expect(await glint(page, pilotCue)).toBe(pilot);
  await expect(canvas).toHaveAttribute('data-camera','cockpit');
  const metrics=JSON.parse((await canvas.getAttribute('data-frame-metrics'))!);
  console.log('Lab 7 at night',metrics);
  expect(metrics.drawCalls).toBeLessThanOrEqual(400);
  expect(metrics.triangles).toBeLessThanOrEqual(690000);
  expect(errors).toEqual([]);
});
