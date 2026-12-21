import { expect, test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { load } from './field-trial';

async function pointOnMonitor(page: Page, target: string, row?: number, crtY?: number) {
  // Opening the drone panel shrinks the canvas before ResizeObserver
  // reframes the CRT. Project the key against the frame the pilot sees.
  await page.waitForFunction(() => {
    const { camera, renderer } = window.walkerGait!;
    const canvas = renderer.domElement;
    return camera.aspect === canvas.clientWidth / canvas.clientHeight;
  }, undefined, { polling: 16 });
  return page.evaluate(({ target, row, crtY }) => {
    const { camera, renderer } = window.walkerGait!;
    const part = window.walkerModel!.getObjectByName(target)!;
    const point = camera.position.clone().set(0, 0, 0);
    if (crtY !== undefined) point.y = (.5 - crtY / 176) * .349;
    else if (row !== undefined) {
      // The physical screen's three fault rows are drawn on a 320 × 176 CRT canvas.
      point.y = (.5 - (46 + row * 24) / 176) * .349;
    }
    const ndc = part.localToWorld(point).project(camera);
    const rect = renderer.domElement.getBoundingClientRect();
    return { x: rect.left + (1 + ndc.x) * rect.width / 2, y: rect.top + (1 - ndc.y) * rect.height / 2 };
  }, { target, row, crtY });
}

async function tapMonitor(page: Page, target: string, row?: number) {
  const point = await pointOnMonitor(page, target, row);
  await page.mouse.click(point.x, point.y);
}

async function viewRearMonitor(page: Page, { canvas, tick, click }: Awaited<ReturnType<typeof load>>, viaInspect = false) {
  await click('stand');
  await tick(.4);
  await page.keyboard.down('w');
  await tick(.22, 25);
  await page.keyboard.up('w');
  await tick(.1);
  if (viaInspect) {
    await page.click('#inspect');
    const panel = page.locator('#instrument');
    await expect(panel.getByRole('button', { name: 'Rear monitor', exact: true })).toHaveCount(0);
    await panel.getByRole('button', { name: 'Inspect rear monitor', exact: true }).click();
  } else {
    await expect(page.locator('#rear-monitor')).toHaveCSS('clip-path', 'inset(50%)');
    await tapMonitor(page, 'Rear camera monitor display');
  }
  await tick(.4);
  await expect(canvas).toHaveAttribute('data-camera', 'monitor');
}

test('rear monitor shows the live fault list on the CRT and opens the selected Resonance repair', async ({ page }, info) => {
  const field = await load(page, '752-Repairs');
  const { canvas, tick, click, errors } = field;
  const hud = page.locator('#goggles-systems');
  const rear = page.locator('#rear-status');
  const drone = page.locator('#drone-tab');
  const dronePanel = page.locator('#drone-panel');
  const instrument = page.locator('#instrument');
  const systems = page.locator('#system-status');
  await expect(page.locator('#chronos')).toBeHidden();
  await expect(page.locator('.drive-control')).toBeHidden();
  await page.keyboard.press('h');
  await expect(page.locator('#chronos')).toBeVisible();
  await expect(page.locator('.drive-control')).toBeVisible();
  await page.keyboard.press('h');
  await click('goggles-equip');
  await expect(hud).toHaveAccessibleName('Status · 3 faults');
  await hud.click();
  await expect(systems.getByRole('button', { name: /Repair throttle.*Engine cover/ })).toBeVisible();
  await expect(systems.getByRole('button', { name: /Repair periscope.*Forward grate/ })).toBeVisible();
  await expect(systems.getByRole('button', { name: /Repair drone.*Aft grate/ })).toBeVisible();
  await page.screenshot({ path: info.outputPath('hud-system-status.jpg'), quality: 94, timeout: 60000 });
  await page.keyboard.press('Escape');

  await viewRearMonitor(page, field, true);
  await expect(rear).toHaveAccessibleName('Status · 3 faults');
  await expect(rear).toHaveAttribute('data-alert', '');
  await expect(canvas).toHaveAttribute('data-monitor-feed', 'rear');
  for (const button of ['rear-color', 'rear-night', 'drone-tab', 'rear-status', 'rear-objectives']) {
    await expect(page.locator('#' + button)).toHaveCSS('clip-path', 'inset(50%)');
  }
  await expect(page.locator('#leave-window')).toBeVisible();
  await tapMonitor(page, 'Night selector key');
  await expect(canvas).toHaveAttribute('data-rear-mode', 'night');
  await page.click('#inspect');
  const modes = instrument.getByRole('button', { name: 'Color', exact: true });
  await expect(modes).toHaveCount(1);
  await modes.click();
  await expect(canvas).toHaveAttribute('data-rear-mode', 'color');
  await tapMonitor(page, 'Night selector key');
  await tapMonitor(page, 'Color selector key');
  await expect(canvas).toHaveAttribute('data-rear-mode', 'color');
  await page.screenshot({ path: info.outputPath('rear-monitor-keys.jpg'), quality: 94, timeout: 60000 });

  await tapMonitor(page, 'Drone selector key');
  await expect(drone).toHaveAttribute('aria-pressed', 'true');
  await expect(dronePanel).toBeVisible();
  await tapMonitor(page, 'Status selector key');
  await expect(rear).toHaveAttribute('aria-pressed', 'true');
  await expect(canvas).toHaveAttribute('data-monitor-feed', 'status');
  await expect(dronePanel).toBeHidden();
  await expect(instrument).toBeHidden();
  await page.screenshot({ path: info.outputPath('rear-monitor-faults.jpg'), quality: 94, timeout: 60000 });

  await page.keyboard.press('Escape');
  await expect(rear).toHaveAttribute('aria-pressed', 'false');
  await expect(canvas).toHaveAttribute('data-camera', 'monitor');
  await expect(canvas).not.toHaveAttribute('data-monitor-feed', 'status');

  await tapMonitor(page, 'Status selector key');
  await expect(canvas).toHaveAttribute('data-monitor-feed', 'status');
  await tapMonitor(page, 'Rear camera monitor display', 2);
  await expect(page.locator('#resonance-target')).toHaveValue('drone');
  await expect(page.locator('#resonance-unit')).toHaveAttribute('data-state', 'charging');
  await expect(page.getByRole('button', { name: 'Engage', exact: true })).toHaveCount(0);
  await page.check('#resonance-assist');
  await page.locator('#resonance-strike').focus();
  for (let strike = 0; strike < 3; strike++) {
    if (strike > 0) await tick(.725);
    await tick(.725);
    await page.keyboard.press('Space');
  }
  await tick(1);
  await expect(rear).toHaveAccessibleName('Status · 2 faults');
  await expect(hud).toHaveAttribute('aria-label', 'Status · 2 faults');
  if (await instrument.isVisible()) await page.keyboard.press('Escape');
  if (await rear.getAttribute('aria-pressed') !== 'true') await tapMonitor(page, 'Status selector key');
  await expect(canvas).toHaveAttribute('data-monitor-feed', 'status');
  await tapMonitor(page, 'Rear camera monitor display', 2);
  await expect(instrument).toBeHidden();
  await expect(canvas).toHaveAttribute('data-monitor-feed', 'status');
  await tapMonitor(page, 'Drone selector key');
  await expect(rear).toHaveAttribute('aria-pressed', 'false');
  await expect(dronePanel).toBeVisible();
  expect(errors).toEqual([]);
});

test('portrait monitor keys handle repeated taps, small finger motion and cancellation', async ({ page }, info) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const field = await load(page, '7-Wells');
  const { canvas, errors } = field;
  await viewRearMonitor(page, field);
  const rear = page.locator('#rear-status');
  const drone = page.locator('#drone-tab');
  const dronePanel = page.locator('#drone-panel');
  const touch = await page.context().newCDPSession(page);
  await touch.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 1 });

  async function tap(target: string, cancel = false) {
    const point = await pointOnMonitor(page, target);
    await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [point] });
    await touch.send('Input.dispatchTouchEvent', {
      type: 'touchMove', touchPoints: [{ x: point.x + 1, y: point.y + 8 }],
    });
    await touch.send('Input.dispatchTouchEvent', { type: cancel ? 'touchCancel' : 'touchEnd', touchPoints: [] });
  }

  await tap('Night selector key', true);
  await expect(canvas).toHaveAttribute('data-rear-mode', 'color');
  await tap('Night selector key');
  await expect(canvas).toHaveAttribute('data-rear-mode', 'night');
  await tap('Color selector key');
  await expect(canvas).toHaveAttribute('data-rear-mode', 'color');
  await expect(rear).toHaveAccessibleName('Status');
  expect(await rear.getAttribute('data-alert')).toBeNull();
  await tap('Drone selector key', true);
  await expect(dronePanel).toBeHidden();
  for (let press = 0; press < 2; press++) {
    await tap('Drone selector key');
    await expect(drone).toHaveAttribute('aria-pressed', 'true');
    await expect(dronePanel).toBeVisible();
    await tap('Drone selector key');
    await expect(drone).toHaveAttribute('aria-pressed', 'false');
    await expect(dronePanel).toBeHidden();
  }
  await tap('Status selector key');
  await expect(rear).toHaveAttribute('aria-pressed', 'true');
  await expect(canvas).toHaveAttribute('data-monitor-feed', 'status');
  await expect(page.locator('#instrument')).toBeHidden();
  await page.screenshot({ path: info.outputPath('rear-monitor-portrait-clear.jpg'), quality: 94, timeout: 60000 });
  await tap('Status selector key');
  await expect(rear).toHaveAttribute('aria-pressed', 'false');
  await expect(canvas).toHaveAttribute('data-monitor-feed', 'rear');
  await expect(canvas).toHaveAttribute('data-camera', 'monitor');
  await tap('Drone selector key');
  await page.click('#drone-launch');
  await field.tick(5);
  await expect(canvas).toHaveAttribute('data-drone-phase', 'survey');
  await tap('Status selector key');
  await field.tick(.5);
  await expect(canvas).toHaveAttribute('data-monitor-feed', 'status');
  await expect(canvas).toHaveAttribute('data-drone-phase', 'survey');
  await page.keyboard.press('Escape');
  await field.tick(.5);
  await expect(canvas).toHaveAttribute('data-monitor-feed', 'drone');
  await expect(canvas).toHaveAttribute('data-drone-phase', 'survey');
  await touch.detach();
  expect(errors).toEqual([]);
});

test('physical Orders key displays the live assignment on the CRT and returns to the feed', async ({page}, info) => {
  const slot = JSON.parse(readFileSync('game-tests/fixtures/Walker-7-Wells.json', 'utf8'));
  // Test the dispatch on open sand, away from the flower survey at the Wells.
  slot.journey.pose = { x: -12, z: 0, yaw: 0 };
  slot.journey.route = [{ x: 0, z: 0 }, { x: -12, z: 0 }];
  slot.journey.distance = 12;
  slot.journey.prints = [];
  slot.journey.fieldLog = { seen: false, recovered: false, notes: '', relayReceived: true, waypoint: 'oasis' };
  const field = await load(page, '7-Wells', slot);
  await viewRearMonitor(page, field);
  const key = page.locator('#rear-objectives');
  await tapMonitor(page, 'Orders selector key');
  await expect(field.canvas).toHaveAttribute('data-monitor-feed','objectives');
  await expect(key).toHaveAccessibleDescription(/Verify water at Sirocco.*Ignore plume at 025° from landing.*Off course risks termination/);
  await expect(page.locator('#instrument')).toBeHidden();
  await page.screenshot({ path: info.outputPath('survey-orders.jpg'), quality: 95 });
  await tapMonitor(page, 'Status selector key');
  await expect(field.canvas).toHaveAttribute('data-monitor-feed','status');
  await tapMonitor(page, 'Orders selector key');
  await expect(field.canvas).toHaveAttribute('data-monitor-feed','objectives');
  await page.keyboard.press('Escape');
  await expect(field.canvas).toHaveAttribute('data-monitor-feed','rear');
  expect(field.errors).toEqual([]);
});

test('a muted survey leaves Unit 23 on the physical Signal key', async ({page}, info)=>{
  await page.addInitScript(()=>localStorage.setItem('walker:game-settings:v1', JSON.stringify({sound:false,volume:.5})));
  const field = await load(page, '84-Crossing');
  const { canvas,tick,errors } = field;
  await page.keyboard.press('w');
  const scene = page.locator('#wreck-scene');
  for(let i=0;i<20 && !(await scene.isVisible());i++) await tick(1);
  await expect(scene).toHaveAttribute('data-site','roamer');
  await expect(canvas).toHaveAttribute('data-roamer-call','muted');
  await tick(6);
  await viewRearMonitor(page, field);
  await tapMonitor(page,'Signal selector key');
  await tick(.1);
  await expect(canvas).toHaveAttribute('data-rear-page','signal');
  await expect(page.locator('#rear-signal')).toHaveAttribute('aria-description',/forty-seven thousand, six hundred and twelve/);
  await page.screenshot({path:info.outputPath('signal.jpg'),quality:94});
  await tapMonitor(page,'Orders selector key');
  await expect(canvas).toHaveAttribute('data-rear-page','objectives');
  expect(errors).toEqual([]);
});


test('the rear CRT archive replays the Lab 7 recording beside Unit 23', async ({page}) => {
  await page.addInitScript(() => localStorage.setItem('walker:game-settings:v1', JSON.stringify({sound:false,volume:.5})));
  const slot = JSON.parse(readFileSync('game-tests/fixtures/Walker-7-Wells.json', 'utf8'));
  Object.assign(slot.journey.fieldLog, { labRecording: true, roamerSurveyed: true });
  const field = await load(page, 'lab-archive', slot);
  await viewRearMonitor(page, field);
  await tapMonitor(page, 'Signal selector key');
  await expect(field.canvas).toHaveAttribute('data-monitor-feed', 'signal');
  await expect(page.locator('#rear-signal')).toHaveAccessibleDescription(/Unit 23.*Lab 7 last transmission/);
  const point = await pointOnMonitor(page, 'Rear camera monitor display', undefined, 156);
  await page.mouse.click(point.x, point.y);
  const playback = page.locator('#lab-video');
  await expect(playback).toHaveAttribute('data-state', 'playing');
  await field.tick(7.25);
  await expect(page.locator('#lab-caption')).not.toHaveText('Recovering damaged recording…');
  await field.click('lab-skip');
  await expect(playback).toHaveAttribute('data-state', 'ended');
  await field.click('lab-transcript');
  await expect(page.locator('#lab-transcript-body')).toContainText(/agricultural cultures were stable/i);
  await field.click('lab-replay');
  await expect(playback).toHaveAttribute('data-state', 'playing');
  await page.keyboard.press('Escape');
  await expect(playback).toHaveCount(0);
  await expect(field.canvas).toHaveAttribute('data-monitor-feed', 'signal');
  expect(field.errors).toEqual([]);
});
