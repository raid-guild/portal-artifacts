import type { Voyage } from './voyage';

type EquipmentRecovery = {
  name: string;
  origin: string;
  condition: string;
  instructions: string;
  illustrate(ink: CanvasRenderingContext2D): void;
};

export function showEquipmentRecovery(ctx: Voyage, item: EquipmentRecovery) {
  const card = document.createElement('article');
  card.className = 'equipment-recovery';
  const origin = document.createElement('p');
  origin.className = 'equipment-origin';
  origin.textContent = 'Recovered from ' + item.origin;

  const drawing = document.createElement('canvas');
  drawing.width = 840;
  drawing.height = 344;
  drawing.setAttribute('aria-hidden', 'true');
  const ink = drawing.getContext('2d');
  if (ink) {
    ink.scale(2, 2);
    item.illustrate(ink);
  }

  const details = document.createElement('p');
  details.className = 'equipment-condition';
  details.textContent = item.condition;
  const instruction = document.createElement('p');
  instruction.textContent = item.instructions;
  const pack = document.createElement('button');
  pack.type = 'button';
  pack.textContent = 'Pack equipment';
  pack.onclick = ctx.close;
  card.append(origin, drawing, details, instruction, pack);
  ctx.panel(item.name, card);
}
