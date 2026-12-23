// Small things for every page: tabs, and saying so when a model can't start.

for (const tabs of document.querySelectorAll('.tabs')) {
  const pages = [...tabs.querySelectorAll('[data-tab]')];
  const bar = document.createElement('div');
  bar.className = 'choice';
  const show = chosen => pages.forEach((page, i) => {
    page.hidden = page !== chosen;
    bar.children[i].setAttribute('aria-pressed', page === chosen);
  });
  for (const page of pages) {
    const button = Object.assign(document.createElement('button'), { type: 'button', textContent: page.dataset.tab });
    button.addEventListener('click', () => show(page));
    bar.append(button);
  }
  tabs.prepend(bar);
  show(pages[0]);
}

const complain = message => {
  const plate = document.querySelector('.plate');
  if (!plate || plate.querySelector('.sorry')) return;
  plate.append(Object.assign(document.createElement('p'), { className: 'sorry', textContent: `This model couldn’t start. ${message}` }));
};
addEventListener('error', event => { if (!event.message.includes('ResizeObserver')) complain(event.message) });
addEventListener('unhandledrejection', event => complain(event.reason?.message ?? event.reason));

document.querySelector('.top [aria-current]')?.scrollIntoView({ block: 'nearest', inline: 'center' });
