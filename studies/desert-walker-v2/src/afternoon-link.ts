export function afternoonLink(label = 'The Long Afternoon'): HTMLAnchorElement {
  const link = document.createElement('a');
  link.className = 'afternoon-link';
  link.href = 'https://artifacts.raidguild.org/the-long-afternoon/';
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  link.textContent = label;
  link.title = 'Opens The Long Afternoon in a new tab';
  return link;
}
