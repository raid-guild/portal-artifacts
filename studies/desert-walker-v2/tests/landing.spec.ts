import { expect, test, type Page } from '@playwright/test';
import { standingHeight } from '../src/deck-nav';
import { heightAt } from '../src/terrain';

type Point = [number, number, number];
const hatchCenter: Point = [-.30, 3.335, -1.22];

async function clock(page: Page) {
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

async function screenPoint(page: Page, point: Point, object?: string) {
  return page.evaluate(({ point, object }) => {
    const model = window.walkerModel!;
    const camera = window.walkerGait!.camera;
    const target = object ? model.getObjectByName(object)! : model;
    camera.updateMatrixWorld();
    const projected = target.localToWorld(camera.position.clone().set(...point)).project(camera);
    const rect = document.querySelector('#walker')!.getBoundingClientRect();
    return {
      x: rect.left + rect.width * (1 + projected.x) / 2,
      y: rect.top + rect.height * (1 - projected.y) / 2,
      visible: Math.abs(projected.x) < 1 && Math.abs(projected.y) < 1 && Math.abs(projected.z) < 1,
    };
  }, { point, object });
}

async function measure(page: Page) {
  const info = await page.evaluate(() => {
    const { camera } = window.walkerGait!;
    const model = window.walkerModel!;
    const sand = model.parent!.getObjectByName('Salt and wind-sculpted dunes')!;
    const eye = camera.getWorldPosition(camera.position.clone());
    const onSand = sand.worldToLocal(eye.clone());
    return {
      basinX: onSand.x,
      basinZ: onSand.z,
      relativeHeight: onSand.y,
      worldUp: camera.up.toArray(),
      roll: camera.matrixWorld.elements[1],
    };
  });
  return { ...info, clearance: info.relativeHeight - heightAt(info.basinX, info.basinZ) };
}

async function tap(page: Page, point: Point, object?: string) {
  const { x, y, visible } = await screenPoint(page, point, object);
  expect(visible, 'The selected physical control must be in view').toBe(true);
  await page.mouse.click(x, y);
}

for (const fixture of [
  { face: 'uphill', seconds: 17, sign: 1, motion: 'no-preference' },
  { face: 'downhill', seconds: 39, sign: -1, motion: 'reduce' },
] as const) {
  test(`Side hatch and stairs work by click on the ${fixture.face} dune face`, async ({ page }, testInfo) => {
    test.setTimeout(105_000);
    await page.emulateMedia({ reducedMotion: fixture.motion });
    await page.setViewportSize({ width: 970, height: 730 });
    const errors: string[] = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto('/?pilot&dunes&export');
    const canvas = page.locator('#walker');
    await expect(canvas).toHaveAttribute('data-ready', 'true', { timeout: 40_000 });
    const advance = await clock(page);

    await page.locator('#throttle').evaluate((input: HTMLInputElement) => {
      input.value = '100';
      input.dispatchEvent(new Event('input'));
    });
    await page.keyboard.press('w');
    await advance(fixture.seconds);
    await page.keyboard.press('s');
    await advance(8);
    await expect(canvas).toHaveAttribute('data-drive', 'parked');
    expect(Number(await canvas.getAttribute('data-grade')) * fixture.sign).toBeGreaterThan(.09);

    await page.locator('#stand').evaluate((button: HTMLButtonElement) => button.click());
    await advance(.4);
    await page.keyboard.down('w');
    await advance(.22, 11);
    await page.keyboard.up('w');
    await advance(.1);
    await page.mouse.move(473, 320);
    await page.mouse.down();
    await page.mouse.move(80, 274);
    await page.mouse.up();

    await tap(page, hatchCenter);
    await expect(canvas).toHaveAttribute('data-hatch', 'closed');
    await page.locator('#stabilize').evaluate((button: HTMLButtonElement) => button.click());
    await page.keyboard.press('h');
    await expect(page.locator('.view-controls')).toBeHidden();
    const hatchPoint = await screenPoint(page, hatchCenter);
    await page.mouse.move(hatchPoint.x, hatchPoint.y);
    await page.mouse.down();
    await page.mouse.move(hatchPoint.x + 12, hatchPoint.y);
    await page.mouse.move(hatchPoint.x, hatchPoint.y);
    await page.mouse.up();
    await expect(canvas).toHaveAttribute('data-hatch', 'closed');
    await tap(page, hatchCenter);
    await advance(1.2);
    await expect(canvas).toHaveAttribute('data-hatch', 'open');
    await expect(canvas).toHaveAttribute('data-camera', 'hatch');

    const pads = await page.evaluate(() => {
      const model = window.walkerModel!;
      const sand = model.parent!.getObjectByName('Salt and wind-sculpted dunes')!;
      const position = model.position.clone();
      return ['Forward stair ground pad', 'Aft stair ground pad'].map(name => {
        const world = model.getObjectByName(name)!.getWorldPosition(position);
        return sand.worldToLocal(world).toArray();
      });
    });
    for (const [x, centerY, z] of pads) {
      expect(Math.abs(centerY - .027 - heightAt(x, z))).toBeLessThan(.06);
    }

    await tap(page, hatchCenter);
    if (fixture.motion !== 'reduce') {
      await expect(canvas).toHaveAttribute('data-camera', 'stairs');
      for (let i = 0; i < 4; i++) {
        await advance(.80);
        expect((await measure(page)).clearance).toBeGreaterThan(.9);
      }
    }
    await advance(4);
    await expect(canvas).toHaveAttribute('data-camera', 'outside');
    const landing = await measure(page);
    expect(landing.worldUp).toEqual([0, 1, 0]);
    expect(Math.abs(landing.roll)).toBeLessThan(.001);
    expect(Math.abs(landing.clearance - standingHeight)).toBeLessThan(.04);

    await page.keyboard.down('a');
    await advance(.1, 10);
    await page.keyboard.up('a');
    const farther = await measure(page);
    expect(Math.hypot(farther.basinX - landing.basinX, farther.basinZ - landing.basinZ)).toBeGreaterThan(1.4);
    expect(Math.abs(farther.clearance - standingHeight)).toBeLessThan(.04);
    await page.keyboard.down('d');
    await advance(.1, 10);
    await page.keyboard.up('d');
    expect(Math.abs((await measure(page)).clearance - standingHeight)).toBeLessThan(.04);
    await testInfo.attach(`Stairs on the ${fixture.face} dune face`, { body: await canvas.screenshot(), contentType: 'image/png' });

    await tap(page, [0, -.461, -.081], 'Middle stair hinge');
    if (fixture.motion !== 'reduce') {
      await expect(canvas).toHaveAttribute('data-camera', 'stairs');
      await advance(1.4);
      expect((await measure(page)).clearance).toBeGreaterThan(.9);
    }
    await advance(4);
    await expect(canvas).toHaveAttribute('data-camera', 'deck');
    await tap(page, [-.659, 3.48, -1.145]);
    await advance(1.2);
    await expect(canvas).toHaveAttribute('data-hatch', 'closed');
    expect(errors).toEqual([]);
  });
}
