import { test, expect, type Page } from '@playwright/test';

async function launch(page: Page) {
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if(m.type()==='error') errors.push(m.text().slice(0, 400)); });
  await page.setViewportSize({ width: 980, height: 712 });
  await page.goto('/?pilot&dunes&measure&export');
  const canvas = page.locator('#walker');
  await expect(canvas).toHaveAttribute('data-ready','true',{timeout:40_000});
  async function tap(...args: [x: number, y: number, z: number] | [name: string]) {
    const pos = await page.evaluate(args=>{
      const camera = window.walkerGait!.camera;
      const model = window.walkerModel!;
      const target = camera.position.clone();
      if (args.length === 1) model.getObjectByName(args[0])!.getWorldPosition(target);
      else model.localToWorld(target.set(...args));
      const p = target.project(camera);
      const r=document.querySelector('#walker')!.getBoundingClientRect();
      return [r.left+r.width*(1+p.x)/2,r.top+r.height*(1-p.y)/2];
    },args);
    await page.mouse.click(pos[0],pos[1]);
  }
  return { canvas, tap, errors };
}

test('Physical cockpit controls, clock, weather, map and receiver stay in sync',async ({page})=>{
  test.setTimeout(180_000);
  const {canvas,tap,errors}=await launch(page);
  await tap(-3.405,3.435,-.401);
  const dlg=page.locator('#instrument');
  await expect(dlg).toBeVisible();
  await page.locator('[data-time="23"]').click();
  await expect(canvas).toHaveAttribute('data-hour','23.000');
  await page.locator('#storm').focus();
  await page.keyboard.press('End');
  await expect(canvas).toHaveAttribute('data-storm','1');
  await page.keyboard.press('Home');
  await page.keyboard.press('Escape');
  await expect(dlg).toBeHidden();
  await tap('Stabilize switch target');
  await expect(canvas).toHaveAttribute('data-stable','true');
  await tap('Stabilize switch target');
  await expect(canvas).toHaveAttribute('data-stable','false');
  await tap('Deck lamps switch target');
  await expect(canvas).toHaveAttribute('data-cabin-lights','off');
  await tap('Deck lamps switch target');
  await expect(canvas).toHaveAttribute('data-cabin-lights','on');
  const headlightLever = () => page.evaluate(() =>
    window.walkerModel!.getObjectByName('Headlight toggle lever')!.rotation.z);
  expect(await headlightLever()).toBeCloseTo(-.58);
  await tap('Headlight switch target');
  await expect(canvas).toHaveAttribute('data-headlights','1');
  expect(await headlightLever()).toBeCloseTo(.54);
  await tap(-3.405,3.435,-.401);
  await expect(page.locator('#beams')).toHaveValue('100');
  await page.locator('#beams').focus();
  await page.keyboard.press('Home');
  await expect(canvas).toHaveAttribute('data-headlights','0');
  expect(await headlightLever()).toBeCloseTo(-.58);
  await page.keyboard.press('Escape');
  await tap(-3.25,3.485,-.609);
  await expect(dlg.locator('h2')).toHaveText('Radio');
  await dlg.locator('.cab-receiver-sound button').click();
  await dlg.locator('.cab-range input').last().focus();
  await page.keyboard.press('End');
  await dlg.locator('.cab-frequencies button').nth(1).click();
  await expect(canvas).toHaveAttribute('data-radio','ch2',{timeout:12000});
  await dlg.locator('.cab-range input').first().evaluate((el:HTMLInputElement)=>{
    el.value='1.5';el.dispatchEvent(new Event('input'));
  });
  await expect(canvas).toHaveAttribute('data-radio','static');
  await dlg.locator('.cab-receiver-sound button').click();
  await expect(canvas).toHaveAttribute('data-radio','off');
  await page.keyboard.press('Escape');
  await tap(-3.237,3.237,-.47);
  await expect(dlg.locator('.chart-details')).toContainText('Sirocco');
  await page.keyboard.press('Escape');
  await expect.poll(()=>page.evaluate(()=>window.walkerModel!.getObjectByName('Paper survey chart')!.visible)).toBe(true);
  await page.keyboard.press('h');
  await expect(page.locator('.view-controls')).toBeHidden();
  await page.keyboard.press('i');
  await dlg.getByRole('button',{name:'Survey map'}).click();
  await expect(dlg.locator('h2')).toHaveText('Survey map');
  expect(errors).toEqual([]);
});

test('Crew actions work under course hold, then return to the aisle',async({page})=>{
  test.setTimeout(200_000);
  const {canvas,tap,errors}=await launch(page);
  await page.evaluate(()=>{
    const queue=new Map<number,FrameRequestCallback>();
    let id=0,now=performance.now();
    window.requestAnimationFrame=f=>{queue.set(++id,f);return id};
    window.cancelAnimationFrame=i=>{queue.delete(i)};
    document.addEventListener('advance-voyage',event=>{
      now+=1000*(event as CustomEvent).detail;
      const callbacks=[...queue.values()];queue.clear();
      callbacks.forEach(f=>f(now));
    });
  });
  const tick=async(dt=.25,n=1)=>page.evaluate(([dt,n])=>{
    for(let i=0;i<n;i++)document.dispatchEvent(new CustomEvent('advance-voyage',{detail:dt}));
  },[dt,n]);
  const go=async(n:number)=>{
    await page.keyboard.down('w');await tick(.23,n);await page.keyboard.up('w');await tick();
  };
  async function use(label:string){
    await page.locator('#inspect').evaluate((el:HTMLButtonElement)=>el.click());
    await page.locator('.action-grid').getByRole('button',{name:label,exact:true}).evaluate((el:HTMLButtonElement)=>el.click());
    await tick();
  }
  await page.keyboard.press('w');await tick(9);
  await page.locator('#stand').evaluate((el:HTMLButtonElement)=>el.click());await tick();
  await expect(canvas).toHaveAttribute('data-autopilot','on');
  await go(6);
  await use('Open forward red crate');
  await use('Close forward red crate');
  await use('Look out port');
  await expect(canvas).toHaveAttribute('data-camera','porthole');
  await page.mouse.click(510,328);await tick();
  await go(9);
  await use('Open aft red crate');await use('Open tool locker');
  await use('Lie down on bunk');
  await expect(canvas).toHaveAttribute('data-camera','bunk');
  await page.keyboard.press('Escape');await go(6);
  await use('Inspect rear monitor');
  await tap(2,3.501,.232);await tick();
  await expect(canvas).toHaveAttribute('data-rear-zoom','1.5');
  await tap(2.025,3.504,.386);await tick();
  await expect(canvas).toHaveAttribute('data-rear-mode','night');
  await tap(2.013,3.77,.04);await tick();
  await use('Open engine cover');
  await expect(canvas).toHaveAttribute('data-camera','service');
  await expect.poll(()=>page.evaluate(()=>window.walkerModel!.getObjectByName('Aft engine inspection bay')!.visible)).toBe(true);
  await page.keyboard.press('Escape');await tick();
  await expect(canvas).toHaveAttribute('data-camera','deck');
  await expect(canvas).toHaveAttribute('data-autopilot','on');
  expect(errors).toEqual([]);
});
