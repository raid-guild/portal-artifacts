import {test, expect} from '@playwright/test';
import {load} from './field-trial';

test('the roaming call ducks a playing station and restores it without retuning', async ({page})=>{
  await page.emulateMedia({reducedMotion:'no-preference'});
  await page.addInitScript(()=>{
    localStorage.setItem('walker:game-settings:v1', JSON.stringify({sound:true,volume:.5}));
    const audio: HTMLAudioElement[]=[];
    window.Audio=new Proxy(window.Audio,{construct(target,args:ConstructorParameters<typeof Audio>){
      const element=new target(...args);audio.push(element);return element;
    }});
    Object.defineProperty(window,'programLevel',{get:()=>audio.find(a=>a.dataset.radioRole && !a.paused)?.volume});
  });
  const {canvas,tick,errors}=await load(page,'84-Crossing');
  const level=()=>page.evaluate(()=>Reflect.get(window,'programLevel') as number);
  await page.keyboard.press('w');
  await tick(.5,4);
  await expect.poll(level).toBeGreaterThan(0);
  const before=await level();
  const station=await canvas.getAttribute('data-radio');
  const scene=page.locator('#wreck-scene');
  for(let i=0;i<18 && !(await scene.isVisible());i++) await tick(.5,3);
  await expect(scene).toHaveAttribute('data-site','roamer');
  await expect(canvas).toHaveAttribute('data-roamer-call','playing');
  await tick(.55);
  await expect(canvas).toHaveAttribute('data-radio-duck','0.06');
  expect(await level()).toBeCloseTo(before*.06,2);
  await expect(canvas).toHaveAttribute('data-roamer-call','complete',{timeout:30000});
  await tick(1.2);
  await expect(canvas).toHaveAttribute('data-radio-duck','1');
  await expect(canvas).toHaveAttribute('data-radio',station!);
  expect(await level()).toBeCloseTo(before,2);
  expect(errors).toEqual([]);
});

test('unmuting joins the current message, and skipping restores the radio',async ({page})=>{
  await page.emulateMedia({reducedMotion:'no-preference'});
  await page.addInitScript(()=>localStorage.setItem('walker:game-settings:v1', JSON.stringify({sound:false,volume:.5})));
  const {canvas,click,tick,errors}=await load(page,'84-Crossing');
  const scene=page.locator('#wreck-scene');
  await page.keyboard.press('w');
  for(let i=0;i<18 && !(await scene.isVisible());i++) await tick(.5,3);
  await expect(canvas).toHaveAttribute('data-roamer-call','muted');
  await tick(2);
  await click('game-menu');
  await click('pause-settings');
  await click('game-sound');
  await click('game-back');
  await click('resume-journey');
  await expect(canvas).toHaveAttribute('data-roamer-call','playing');
  await tick(.6);
  await expect(canvas).toHaveAttribute('data-radio-duck','0.06');
  await page.keyboard.press('Escape');
  await tick(1.1);
  await expect(canvas).toHaveAttribute('data-roamer-call','skipped');
  await expect(canvas).toHaveAttribute('data-radio-duck','1');
  expect(errors).toEqual([]);
});

test('the perimeter call ducks the station and does not replay a muted warning', async ({page}) => {
  await page.addInitScript(() => localStorage.setItem('walker:game-settings:v1', JSON.stringify({sound:false,volume:.5})));
  const {canvas,click,tick,errors} = await load(page,'86-Lab');
  const warning = () => canvas.evaluate(element => element.dispatchEvent(new Event('perimeter-warning')));
  const toggleSound = async () => {
    await click('game-menu');
    await click('pause-settings');
    await click('game-sound');
    await click('game-back');
    await click('resume-journey');
  };
  await warning();
  await expect(canvas).toHaveAttribute('data-perimeter-call','muted');
  await toggleSound();
  await tick(.6);
  await expect(canvas).toHaveAttribute('data-perimeter-call','muted');
  await warning();
  await expect(canvas).toHaveAttribute('data-perimeter-call','playing');
  await tick(.6);
  await expect(canvas).toHaveAttribute('data-radio-duck','0.06');
  await toggleSound();
  await tick(1.1);
  await expect(canvas).toHaveAttribute('data-perimeter-call','muted');
  await expect(canvas).toHaveAttribute('data-radio-duck','1');
  expect(errors).toEqual([]);
});
