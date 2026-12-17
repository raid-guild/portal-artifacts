import { expect, test } from '@playwright/test';
import { load } from './field-trial';

test('an open bay selects its own repair, closes and goes dark after service', async ({page},info)=>{
  test.setTimeout(420000);
  await page.setViewportSize({width:960,height:730});
  const {canvas,tick,click,errors} = await load(page,'752-Repairs');
  const target=page.locator('#resonance-target');
  const walk=async (steps:number)=>{
    await page.keyboard.down('w');await tick(.23,steps);await page.keyboard.up('w');await tick(.15);
  };
  const use=async (label:string)=>{
    await click('inspect');
    await page.locator("#instrument-body").getByRole('button',{name:label,exact:true}).evaluate((b:HTMLButtonElement)=>b.click());
    await tick(.45);
  };
  const shot=async (name:string)=>page.screenshot({path:info.outputPath(name+'.jpg'),quality:95,timeout:60000});
  const aim=async (name:string)=>page.evaluate(name=>{
    const model=window.walkerModel!;
    const {camera,renderer}=window.walkerGait!;
    const object=model.getObjectByName(name)!;
    const point=object.getWorldPosition(camera.position.clone());
    if (document.querySelector('#walker')!.getAttribute('data-camera')!=='service') camera.lookAt(point);
    renderer.render(model.parent!,camera);
    const ndc=point.project(camera);
    const rect=document.querySelector('#walker')!.getBoundingClientRect();
    return {x:rect.left+rect.width*(ndc.x+1)/2, y:rect.top+rect.height*(1-ndc.y)/2};
  },name);
  await click('stand');await tick(.4);
  for(const [steps,title,name,id] of [
    [5,'forward floor grate','Periscope circuit fault','scope'],
    [7,'aft floor grate','Drone wiring fault','drone'],
    [10,'engine cover','Throttle governor fault','throttle']
  ] as const) {
    await walk(steps);
    await expect(canvas).toHaveAttribute('data-maintenance-faults','');
    await use('Open '+title);
    await expect(canvas).toHaveAttribute('data-maintenance-faults',id);
    const point=await aim(name);
    await shot('bay-'+id);
    await page.mouse.click(point.x,point.y);
    await expect(target).toHaveValue(id);
    await page.keyboard.press('Escape');
    await expect(canvas).toHaveAttribute('data-maintenance-faults',id);
    const again=await aim(name);
    await page.mouse.click(again.x,again.y);
    await expect(target).toHaveValue(id);
    await page.check('#resonance-assist');
    await page.locator('#resonance-strike').focus();
    for(let i=0;i<3;i++){
      if(i)await tick(.725);
      await tick(.725);
      await page.keyboard.press('Space');
    }
    await tick(1);
    await expect(canvas).toHaveAttribute('data-maintenance-faults','');
    await expect(canvas).not.toHaveAttribute('data-faults', new RegExp(id));
    await use('Close '+title);
    await expect(canvas).toHaveAttribute('data-camera','deck');
  }
  await expect(canvas).toHaveAttribute('data-faults','');
  await click('game-menu');await click('save-journey');
  await page.reload();await page.click('#continue-journey');
  await expect(canvas).toHaveAttribute('data-ready','true',{timeout:60000});
  await expect(canvas).toHaveAttribute('data-faults','');
  expect(errors).toEqual([]);
});

test('goggles quick links select the damaged subsystem on a phone',async({page},info)=>{
  await page.setViewportSize({width:390,height:844});
  const {canvas,errors}=await load(page,'752-Repairs');
  await page.click('#goggles-equip');
  await expect(canvas).toHaveAttribute('data-goggles','worn');
  await page.screenshot({path:info.outputPath('hud-repairs.jpg'),quality:95,timeout:60000});
  for(const id of ['scope','drone','throttle']){
    const link=page.locator('#survey-goggles [data-repair='+id+']');
    await expect(link).toBeInViewport();
    await link.click();
    await expect(page.locator('#resonance-target')).toHaveValue(id);
    await page.keyboard.press('Escape');
    await expect(link).toBeVisible();
  }
  expect(errors).toEqual([]);
});
