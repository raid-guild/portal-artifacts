import { expect, type Page } from '@playwright/test';
import { resonanceSyncStreak } from '../src/resonance-rules';

export type AdvanceResonance = (seconds: number) => Promise<unknown>;

export async function strikeResonance(page: Page, advance: AdvanceResonance, {
  offset = 0,
  strike = () => page.keyboard.press('Space'),
}: { offset?: number; strike?: () => Promise<unknown> } = {}) {
  const unit = page.locator('#resonance-unit');
  await expect(unit).toHaveAttribute('data-state', 'charging');
  const readSweep = () => unit.evaluate(node => {
    const { phase, period, decided } = (node as HTMLElement).dataset;
    return { phase: Number(phase), period: Number(period), decided: decided === 'true' };
  });
  let sweep = await readSweep();
  if (sweep.decided || sweep.phase * sweep.period > sweep.period / 2 + offset) {
    await advance((1 - sweep.phase) * sweep.period + .001);
    sweep = await readSweep();
  }
  await advance((.5 - sweep.phase) * sweep.period + offset);
  await strike();
}

export async function chargeResonance(page: Page, advance: AdvanceResonance, strikes = resonanceSyncStreak) {
  await page.locator('#resonance-strike').focus();
  for (let i = 0; i < strikes; i++) await strikeResonance(page, advance);
}
