export function supportPass(label = 'Support the game') {
  const link = document.createElement('a');
  link.className = 'support-pass';
  link.href = 'https://store.raidguild.org/products/the-long-crossing-support-pass';
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  link.textContent = label;
  link.title = 'Pay what you want in the RaidGuild store (opens in a new tab)';
  const arrow = document.createElement('span');
  arrow.setAttribute('aria-hidden', 'true');
  arrow.textContent = ' ↗';
  link.append(arrow);
  return link;
}
