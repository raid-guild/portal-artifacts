import { boardPilotSeat } from './embark';
import {test,expect,type Page} from '@playwright/test';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const url=pathToFileURL(resolve('dist-game/Walker-Game.html')).href+'?export&measure';
const errors:string[]=[];
test.beforeEach(async({page})=>{
  errors.length=0;
  page.on('pageerror',err=>errors.push(err.message));
  await page.goto(url);
});
test.afterEach(()=>expect(errors).toEqual([]));

async function start(page:Page) {
  await page.click('#new-journey');
  await page.click('#start-journey');
  await boardPilotSeat(page);
  const canvas=page.locator('#walker');
  await expect(canvas).toHaveAttribute('data-ready','true',{timeout:60000});
  return canvas;
}

async function grip(page:Page){
  const pos=await page.evaluate(()=>{
    const model=window.walkerModel!;
    const camera=window.walkerGait!.camera;
    const tab=model.getObjectByName('Periscope grip')!;
    const p=tab.getWorldPosition(camera.position.clone()).project(camera);
    const r=document.querySelector('#walker')!.getBoundingClientRect();
    const x=r.left+r.width*(p.x+1)/2,y=r.top+r.height*(1-p.y)/2;
    return {x,y,top:document.elementFromPoint(x,y)?.id};
  });
  console.log('Pull tab',pos);
  expect(pos.top).toBe('walker');
  return pos;
}

test('pilot optics deploy from the physical grip and steer on the move',async({page},info)=>{
  await page.emulateMedia({reducedMotion:'no-preference'});
  const canvas=await start(page);
  const capture=async(name:string)=>{
    console.log(name,await canvas.getAttribute('data-frame-metrics'));
    await page.screenshot({path:info.outputPath(name+'.jpg'),quality:95});
  };
  await capture('cockpit');
  const tab=await grip(page);
  await page.mouse.move(tab.x,tab.y);
  await page.mouse.click(tab.x,tab.y);
  await expect(canvas).toHaveAttribute('data-periscope','active');
  await capture('optic');
  await expect(canvas).toHaveAttribute('data-scope-bearing',/^0+([.]0+)?$/);
  await page.click('#scope-zoom-in');
  expect(Number(await canvas.getAttribute('data-scope-zoom'))).toBeGreaterThan(1);
  await page.keyboard.press('ArrowLeft');
  await expect.poll(async()=>Number(await canvas.getAttribute('data-scope-bearing'))).toBeGreaterThan(300);
  await capture('zoom');
  for(let i=0;i<4;i++)await page.keyboard.press('ArrowUp');
  await expect(canvas).toHaveAttribute('data-scope-range','none');
  await page.click('#scope-reset');
  await page.keyboard.press('w');
  await expect(canvas).toHaveAttribute('data-drive','walking');
  const original=Number(await canvas.getAttribute('data-heading'));
  await page.keyboard.down('d');
  try{
    await expect.poll(async()=>Number(await canvas.getAttribute('data-heading')),{timeout:30000}).toBeLessThan(original-.2);
  }finally{await page.keyboard.up('d')}
  await expect(canvas).toHaveAttribute('data-periscope','active');
  await page.keyboard.press('Escape');
  await expect(canvas).toHaveAttribute('data-periscope','stowed');
  await expect(page.locator('#game-dialog')).not.toBeVisible();
  await expect(canvas).toHaveAttribute('data-drive','walking');
  await page.keyboard.press('p');
  await expect(canvas).toHaveAttribute('data-periscope','active');
  await page.keyboard.press('p');
  await expect(canvas).toHaveAttribute('data-periscope','stowed');
  await page.click('#stand');
  await expect(canvas).toHaveAttribute('data-camera','deck');
});

test('graphics settings persist and adjust the drawing buffer independently of HUD size',async({page},info)=>{
  await page.click('#game-settings');
  const quality=page.locator('#game-quality'), fps=page.locator('#game-fps');
  await expect(quality).toHaveValue('auto');
  await expect(fps).not.toBeChecked();
  await quality.selectOption('low');
  await fps.check();
  await page.screenshot({path:info.outputPath('settings.jpg'),quality:95});
  await page.reload();
  await page.click('#game-settings');
  await expect(quality).toHaveValue('low');
  await expect(fps).toBeChecked();
  await expect(page.locator('#game-volume')).toHaveValue('50');
  await page.click('#game-back');
  const canvas=await start(page);
  const size=()=>canvas.evaluate((el:HTMLCanvasElement)=>[el.width,el.clientWidth]);
  const low=await size();
  expect(low[0]).toBeCloseTo(low[1]*.75,0);
  await expect(canvas).toHaveAttribute('data-shadow-size','512');
  await expect(page.locator('#walker-fps')).toBeVisible();
  await expect(page.locator('#walker-fps')).toHaveText('Idle');
  await page.keyboard.press('w');
  await expect(canvas).toHaveAttribute('data-drive','walking');
  await expect(page.locator('#walker-fps')).toHaveText(/^\d+ FPS$/,{timeout:30000});
  await page.screenshot({path:info.outputPath('low.jpg'),quality:92});
  for(const [name,res] of [['medium',1024],['high',1536],['auto',0]] as const) {
    await page.click('#game-menu');
    await page.click('#pause-settings');
    await quality.selectOption(name);
    await fps.uncheck();
    await page.click('#game-back');
    await page.click('#resume-journey');
    await expect(canvas).toHaveAttribute('data-quality-preset',name);
    if(res)await expect(canvas).toHaveAttribute('data-shadow-size',String(res));
    await expect(page.locator('#walker-fps')).not.toBeVisible();
    const current=await size();
    expect(current[0]).toBeGreaterThan(low[0]);
    expect(current[1]).toBe(low[1]);
  }
});

test.describe('portrait pilot',()=>{
  test.use({viewport:{width:390,height:844},hasTouch:true});
  test('touch pilot can lower, zoom and stow the periscope',async({page},info)=>{
    const canvas=await start(page);
    await page.screenshot({path:info.outputPath('portrait.jpg'),quality:95});
    const tab=await grip(page);
    await page.touchscreen.tap(tab.x,tab.y);
    await expect(canvas).toHaveAttribute('data-periscope','active');
    await page.keyboard.press('w');
    await expect(canvas).toHaveAttribute('data-drive','walking');
    await page.tap('#scope-zoom-in');
    await page.locator('#turn-right').tap({trial:true});
    await page.screenshot({path:info.outputPath('portrait-optic.jpg'),quality:95});
    await page.tap('#scope-stow');
    await expect(canvas).toHaveAttribute('data-periscope','stowed');
    await expect(page.locator('#stand')).toBeVisible();
    await page.tap('#game-menu');
    await page.tap('#pause-settings');
    await page.screenshot({path:info.outputPath('portrait-settings.jpg'),quality:95});
    await expect(page.locator('#game-quality')).toBeInViewport();
  });
});
