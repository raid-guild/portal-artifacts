import { expect, test } from '@playwright/test';
import { approachGap, berthContact, departureClearance, departureSteer, oasisX, oasisZ, parkClearance, restrictShoreDrive, shorePoint } from '../src/shore';
import { parseSave, type Slot } from '../src/saves';
import { clock, load } from './field-trial';

test('berth clearance permits an outward turn and keeps the hull above the shore', () => {
  for (let sample = 0; sample < 72; sample++) {
    const radial = sample * Math.PI / 36;
    const point = shorePoint(radial, parkClearance + 1);
    // Locate the drive boundary from safe ground, including the corners of the
    // shore props' individual clearances.
    let pose = { x: oasisX + point.x, z: oasisZ + point.z, yaw: Math.atan2(-point.z, point.x) };
    const forward = (distance: number, turn: number) => {
      const yaw = pose.yaw + turn;
      const midpoint = (pose.yaw + yaw) / 2;
      return { x: pose.x - distance * Math.cos(midpoint), z: pose.z + distance * Math.sin(midpoint), yaw };
    };
    const contact = forward(2, 0);
    restrictShoreDrive(pose, contact);
    expect(approachGap(contact.x, contact.z)).toBeGreaterThanOrEqual(0);
    expect(approachGap(contact.x, contact.z)).toBeLessThan(berthContact);
    pose = contact;
    let lowestGap = approachGap(pose.x, pose.z);
    for (let step = 0; step < 500 && approachGap(pose.x, pose.z) <= departureClearance; step++) {
      const next = forward(.04, .008 * departureSteer(pose));
      restrictShoreDrive(pose, next);
      lowestGap = Math.min(lowestGap, approachGap(next.x, next.z));
      pose = next;
    }
    expect(lowestGap).toBeGreaterThanOrEqual(0);
    expect(approachGap(pose.x, pose.z)).toBeGreaterThan(departureClearance);
  }
});

test('a legacy berth overlap can unwind without moving deeper', () => {
  const point = shorePoint(0, parkClearance - .8);
  const pose = { x: oasisX + point.x, z: oasisZ + point.z };
  expect(approachGap(pose.x, pose.z)).toBeLessThan(0);
  const inward = { x: pose.x - .1, z: pose.z, yaw: .04 };
  restrictShoreDrive(pose, inward);
  expect(inward).toEqual({ ...pose, yaw: .04 });
  const outward = { x: pose.x + .1, z: pose.z };
  restrictShoreDrive(pose, outward);
  expect(outward.x).toBeGreaterThan(pose.x);
});

test('Sirocco preserves the original journey and its photographs when departing and returning', async ({ page }) => {
  test.setTimeout(240_000);
  await page.setViewportSize({width:720,height:480});
  await page.addInitScript(()=>localStorage.setItem("walker:game-settings:v1", JSON.stringify({quality:"low",sound:false})));
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  const { canvas, tick, click, errors } = await load(page, '7-Landfall');
  const scene = page.locator('#wreck-scene');
  const saves = () => page.evaluate(() => JSON.parse(localStorage.getItem('the-long-crossing.journeys.v1')!) as Slot[]);
  const session = (slots: Slot[]) => slots.find(slot => !slot.checkpointFor)!;
  await page.keyboard.press('w');
  await tick(54);
  await tick(.15, 4);
  await expect(scene).toHaveAttribute('data-site', 'oasis');
  await expect(scene).toBeVisible();
  await click('survey-shutter');
  await expect(page.locator('#survey-photo-status')).toContainText('Photo saved');
  await page.keyboard.press('Escape');
  await tick(.2);
  const checkpoint = (await saves()).find(slot => slot.checkpointFor)!;
  const id = session(await saves()).id;

  // A parked pre-upgrade arrival resumes in place, with its album and the
  // usual hatch and stabilizer interlocks.
  await click('stabilize');
  await click('game-menu');
  await click('return-to-title');
  await page.click('#saved-journeys');
  await page.locator(`[data-slot-id="${id}"] [data-save-action=load]`).click();
  await expect(canvas).toHaveAttribute('data-ready', 'true', { timeout: 60_000 });
  const advance = await clock(page);
  await expect(canvas).toHaveAttribute('data-arrived', 'true');
  await expect(canvas).toHaveAttribute('data-stable', 'true');
  await page.keyboard.press('w');
  await advance(.3);
  await expect(canvas).toHaveAttribute('data-drive', 'parked');
  await click('stabilize');
  await click('walk-toggle');
  await advance(.5, 170);
  await expect(canvas).toHaveAttribute('data-drive', 'walking');
  await expect(canvas).toHaveAttribute('data-arrived', 'false');

  await page.keyboard.press('s');
  await advance(.5, 12);
  await expect(canvas).toHaveAttribute('data-drive', 'parked');
  await page.keyboard.press('j');
  await page.click('#photo-journal');
  await expect(page.locator('#field-photos img')).toBeVisible();
  await page.keyboard.press('Escape');

  // Point back toward the intake. The new approach parks without repeating
  // the flyby or writing over the Before Sirocco checkpoint.
  await page.keyboard.press('w');
  await page.keyboard.down('a');
  await advance(.5, 132);
  await page.keyboard.up('a');
  await advance(2, 55);
  // Give the last loaded foot time to settle when the return reaches shore on the final step.
  await advance(.5, 32);
  await expect(canvas).toHaveAttribute('data-arrived', 'true');
  await expect(canvas).toHaveAttribute('data-drive', 'parked');
  await expect(scene).toBeHidden();
  const now = await saves();
  expect(session(now).id).toBe(id);
  const stored = parseSave(JSON.stringify(session(now)));
  expect(stored.journey.fieldLog?.chapter?.surveyed).toContain('oasis');
  expect(now.find(slot => slot.checkpointFor)).toEqual(checkpoint);
  expect(now).toHaveLength(2);
  expect(errors).toEqual([]);
});
