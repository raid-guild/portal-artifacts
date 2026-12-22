import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';
import { sites } from '../src/chapter';
import { bearingTo, type WaypointPin } from '../src/discovery';
import { parseSave } from '../src/saves';
import { load } from './field-trial';

type LabelBox = { label: string; left: number; right: number; top: number; bottom: number };
type ChartWindow = Window & { clipboardLabels?: LabelBox[] };

const digits = (degrees: number) => String(degrees).padStart(3, '0');

for (const [fixture, siteId, viewport] of [
  ['Greenhouse', 'greenhouse', { width: 1152, height: 820 }],
  ['Relay', 'relay', { width: 1152, height: 820 }],
  ['Watchtower', 'watchtower', { width: 390, height: 844 }],
] as const) {
  test(`clipboard keeps the ${fixture} approach readable at ${viewport.width}px`, async ({ page }, info) => {
    test.setTimeout(120_000);
    await page.setViewportSize(viewport);
    // Measure the actual positions the chart paints, resetting with each canvas redraw.
    await page.addInitScript(() => {
      const state = window as ChartWindow;
      const drawImage = CanvasRenderingContext2D.prototype.drawImage;
      CanvasRenderingContext2D.prototype.drawImage = new Proxy(drawImage, {
        apply(draw, context: CanvasRenderingContext2D, args) {
          if (context.canvas.classList.contains('cab-chart')) state.clipboardLabels = [];
          Reflect.apply(draw, context, args);
        },
      });
      const fillText = CanvasRenderingContext2D.prototype.fillText;
      CanvasRenderingContext2D.prototype.fillText = function (text, x, y, maxWidth) {
        if (this.canvas.classList.contains('cab-chart')) {
          const box = this.measureText(text);
          state.clipboardLabels?.push({
            label: text,
            left: x - box.actualBoundingBoxLeft,
            right: x + box.actualBoundingBoxRight,
            top: y - box.actualBoundingBoxAscent,
            bottom: y + box.actualBoundingBoxDescent,
          });
        }
        if (maxWidth === undefined) fillText.call(this, text, x, y);
        else fillText.call(this, text, x, y, maxWidth);
      };
    });

    const slot = parseSave(await readFile(`game-tests/fixtures/Walker-84-${fixture}.json`, 'utf8'));
    const { pose, fieldLog } = slot.journey;
    const pin: WaypointPin = { id: 1, name: 'Old survey stake', notes: '', x: pose.x - 31, z: pose.z + 19 };
    if (siteId === 'greenhouse') fieldLog!.pins = [pin];
    if (siteId === 'relay') {
      // Exercise the recorder limit with the same geography as the short fixture.
      const route = slot.journey.route;
      slot.journey.route = Array.from({ length: 1200 }, (_, i) => {
        const index = i / 1199 * (route.length - 1);
        const a = route[Math.floor(index)], b = route[Math.ceil(index)];
        const t = index % 1;
        return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t };
      });
    }
    const { canvas, errors } = await load(page, '84-' + fixture, slot);
    await page.keyboard.press('j');
    const chart = page.locator('#clipboard .chart-paper');
    const details = chart.locator('.chart-details');
    const tracking = page.locator('#track-waypoint');
    const heading = (Math.round(-pose.yaw * 180 / Math.PI) + 360) % 360;
    const prefix = `Heading ${digits(heading)}°`;
    const expectTarget = async (target: { x: number; z: number; name: string }) => {
      const bearing = digits(bearingTo(pose, target));
      const distance = Math.round(Math.hypot(target.x - pose.x, target.z - pose.z) * 1.5);
      await expect(details).toHaveText(`${prefix} · ${target.name} · BRG ${bearing}° · ${distance} m`);
      await expect(canvas).toHaveAttribute('data-gyro-target', bearing);
    };
    await expect(tracking).toHaveValue(siteId);
    await expect(canvas).toHaveAttribute('data-gyro-bearing', digits(heading));
    await expectTarget(sites[siteId]);

    if (viewport.width === 390) {
      const lines = await details.evaluate(node => {
        const range = document.createRange();
        const text = node.firstChild!;
        range.setStart(text, node.textContent!.lastIndexOf('·') + 2);
        range.setEndAfter(text);
        return range.getClientRects().length;
      });
      expect(lines, 'Distance and unit stay together').toBe(1);
    }

    const labels = await page.evaluate(() => (window as ChartWindow).clipboardLabels?.filter(
      box => !['THE SIROCCO CROSSING', 'SALT BASIN / SURVEY CHART', '50 m', '000° →'].includes(box.label) && !/^\d+$/.test(box.label)) ?? []);
    expect(labels.map(box => box.label.toUpperCase())).toEqual(expect.arrayContaining([
      'DEPARTURE', 'SIROCCO OASIS', 'WALKER 17', 'SURVEY ARCHIVE', sites[siteId].name.toUpperCase(),
    ]));
    for (const [index, label] of labels.entries()) {
      expect(label.left, label.label).toBeGreaterThanOrEqual(15);
      expect(label.right, label.label).toBeLessThanOrEqual(497);
      for (const other of labels.slice(index + 1)) {
        const overlaps = label.left < other.right && label.right > other.left
          && label.top < other.bottom && label.bottom > other.top;
        expect(overlaps, `${label.label} overlaps ${other.label}`).toBe(false);
      }
    }
    await page.screenshot({ path: info.outputPath(`clipboard-${siteId}.png`) });

    if (siteId === 'greenhouse') {
      // While parked, the clipboard and compass update together on each selection.
      await tracking.selectOption('archive');
      await expectTarget(sites.archive);
      await tracking.selectOption('oasis');
      await expectTarget(sites.oasis);
      await tracking.selectOption('pin:1');
      await expectTarget(pin);
      await tracking.selectOption('off');
      await expect(details).toHaveText(`${prefix} · Tracking off`);
      await expect(canvas).toHaveAttribute('data-gyro-target', 'off');

      await page.locator('#mark-waypoint').click();
      await expect(tracking).toHaveValue('pin:2');
      await expect(details).toHaveText(`${prefix} · Waypoint 2 · At this waypoint`);
      await page.locator('#waypoint-name').fill('Greenhouse entrance');
      await expect(details).toHaveText(`${prefix} · Greenhouse entrance · At this waypoint`);
    }
    expect(errors).toEqual([]);
  });
}

test.describe('mobile gyro picker', () => {
  test.use({ hasTouch: true, viewport: { width: 360, height: 740 } });

  test('walking updates the range without rewriting the open waypoint list', async ({ page }) => {
    const slot = parseSave(await readFile('game-tests/fixtures/Walker-17-Approach.json', 'utf8'));
    Object.assign(slot.journey, {
      pose: { x: 0, z: 0, yaw: 0 }, route: [{ x: 0, z: 0 }], distance: 0, prints: [],
      stable: false, throttle: .8, fieldLog: { seen: false, recovered: false, relayReceived: true, waypoint: 'oasis', notes: '' },
    });
    const { canvas, tick, errors } = await load(page, 'walking-gyro', slot);
    await page.keyboard.press('w');
    await tick(.2, 20);
    await expect(canvas).toHaveAttribute('data-drive', 'walking');
    await page.keyboard.press('j');
    const picker = page.locator('#track-waypoint');
    const reading = page.locator('#clipboard .chart-details');
    await expect(picker.locator('[value="contact"]')).toHaveText('Possible contact');
    const initial = await reading.textContent();
    await picker.focus();
    // Native Android pickers refresh when an option text node is replaced, even with identical text.
    await picker.evaluate(node => {
      const observer = new MutationObserver(records => {
        node.dataset.rewrites = String(records.length);
      });
      observer.observe(node, { childList: true, characterData: true, subtree: true });
    });
    await tick(.2, 40);
    await expect(reading).not.toHaveText(initial!);
    expect(await picker.getAttribute('data-rewrites')).toBeNull();
    await picker.selectOption('contact');
    await tick(.2, 20);
    await expect(picker).toHaveValue('contact');
    await expect(reading).toContainText('Possible contact');
    await expect(canvas).toHaveAttribute('data-drive', 'walking');
    expect(errors).toEqual([]);
  });
});
