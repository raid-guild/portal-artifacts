import { expect, test, type Page } from '@playwright/test';
import { load } from './field-trial';

async function pointOnPart(page: Page, name: string, y = 0, z = 0, face = false) {
  return page.evaluate(({ name, y, z, face }) => {
    const { camera, renderer } = window.walkerGait!;
    const model = window.walkerModel!;
    const part = model.getObjectByName(name)!;
    const point = part.localToWorld(camera.position.clone().set(0, y, z));
    if (face) {
      camera.lookAt(point);
      renderer.render(model.parent!, camera);
    }
    const { x, y: top, width, height } = renderer.domElement.getBoundingClientRect();
    const { x: nx, y: ny } = point.project(camera);
    return { x: x + width * (nx + 1) / 2, y: top + height * (1 - ny) / 2 };
  }, { name, y, z, face });
}

async function hatchControlsInFrame(page: Page) {
  return page.evaluate(() => {
    const { camera } = window.walkerGait!;
    const model = window.walkerModel!;
    return ['Hatch stabilizer housing', 'Side hatch control housing'].every(name => {
      const part = model.getObjectByName(name) as import('three').Mesh<import('three').BufferGeometry>;
      part.geometry.computeBoundingBox();
      const { min, max } = part.geometry.boundingBox!;
      for (const x of [min.x, max.x]) for (const y of [min.y, max.y]) for (const z of [min.z, max.z]) {
        const point = part.localToWorld(camera.position.clone().set(x, y, z)).project(camera);
        if (Math.abs(point.x) > .97 || Math.abs(point.y) > .97) return false;
      }
      return true;
    });
  });
}

const layouts = [
  { name: 'desktop', width: 1152, height: 820 },
  { name: 'portrait', width: 390, height: 844 },
  { name: 'narrow portrait', width: 320, height: 840 },
];
for (const { name, width, height } of layouts) {
  test.describe(name, () => {
    const viewport = { width, height };
    const portrait = width < height;
    test.use({ viewport, hasTouch: portrait, isMobile: portrait });

    test('the physical stairs remain usable with the duplicate controls tucked away', async ({ page }, info) => {
      const { canvas, tick, errors } = await load(page, '8-Crosswind');
      const clipped = 'inset(50%)';
      const descend = page.locator('#descend');
      const board = page.locator('#board');
      const find = page.locator('#find-stairs');
      const leave = page.locator('#leave-window');
      const instrument = page.locator('#instrument');
      const interact = async ({ x, y }: { x: number; y: number }) => {
        expect(x).toBeGreaterThan(0);
        expect(x).toBeLessThan(viewport.width);
        expect(y).toBeGreaterThan(0);
        expect(y).toBeLessThan(viewport.height);
        if (portrait) await page.touchscreen.tap(x, y);
        else await page.mouse.click(x, y);
      };
      const walk = async (key: string, steps: number) => {
        await page.keyboard.down(key);
        try { await tick(.22, steps + 1); }
        finally { await page.keyboard.up(key); }
        await tick(.1);
      };

      await page.locator('#stand').click();
      await walk('w', 10);
      await interact(await pointOnPart(page, 'Hatch stabilizer pushbutton', 0, 0, true));
      await expect(canvas).toHaveAttribute('data-stable', 'true');
      const openHatch = async () => {
        await interact(await pointOnPart(page, 'Side hatch pushbutton', 0, 0, true));
        await tick(1);
        await expect(canvas).toHaveAttribute('data-hatch', 'open');
        await expect(canvas).toHaveAttribute('data-camera', 'hatch');
      };
      await openHatch();
      await expect(leave).toBeVisible();
      await expect(descend).toHaveCSS('clip-path', clipped);
      expect(await hatchControlsInFrame(page)).toBe(true);
      await page.screenshot({ path: info.outputPath('hatch-quiet.jpg'), quality: 93 });

      if (!portrait) {
        await page.keyboard.press('h');
        await expect(descend).toHaveCSS('clip-path', 'none');
        await page.keyboard.press('h');
      }

      await interact(await pointOnPart(page, 'Hatch sill hinge', -.087, -.081));
      await expect(canvas).toHaveAttribute('data-camera', 'outside');
      await expect(board).toHaveCSS('clip-path', clipped);
      await expect(find).toHaveCSS('clip-path', clipped);
      await page.screenshot({ path: info.outputPath('stairs-quiet.jpg'), quality: 93 });

      await walk('s', 5);
      await expect(board).toBeHidden();
      const middleStairs = () => pointOnPart(page, 'Middle stair hinge', -.27, -.081);
      await interact(await middleStairs());
      await expect(canvas).toHaveAttribute('data-camera', 'outside');
      await page.locator('#inspect').click();
      await expect(instrument.getByRole('button', { name: 'Climb aboard', exact: true })).toHaveCount(0);
      await instrument.getByRole('button', { name: 'Face the stairs', exact: true }).click();
      await walk('w', 5);
      await expect(board).toHaveCSS('clip-path', clipped);
      if (!portrait) {
        await page.keyboard.press('Shift+F10');
        const wheel = page.getByRole('menu', { name: 'Nearby actions' });
        await expect(wheel.getByRole('menuitem', { name: 'Climb aboard', exact: true })).toHaveCount(1);
        await expect(wheel.getByRole('menuitem', { name: 'Face the stairs', exact: true })).toHaveCount(1);
        await page.keyboard.press('Escape');
      }
      await interact(await middleStairs());
      await expect(canvas).toHaveAttribute('data-camera', 'deck');
      await expect(leave).toBeHidden();

      if (!portrait) {
        await interact(await pointOnPart(page, 'Side hatch pushbutton', 0, 0, true));
        await tick(1);
        await expect(canvas).toHaveAttribute('data-hatch', 'closed');
        await openHatch();
        await expect(canvas).toBeFocused();
        for (let presses = 0; presses < 10; presses++) {
          await page.keyboard.press('Tab');
          if (await descend.evaluate(button => button === document.activeElement)) break;
        }
        await expect(descend).toBeFocused();
        await expect(descend).toHaveCSS('clip-path', 'none');
        await page.keyboard.press('Enter');
        await expect(canvas).toHaveAttribute('data-camera', 'outside');
      }
      expect(errors).toEqual([]);
    });
  });
}
