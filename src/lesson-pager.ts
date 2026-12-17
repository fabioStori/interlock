// "How it works, in pictures" opens as a sheet that fits the screen, one lesson at a time,
// instead of unfolding inside the card and making it scroll (14 Dec 2026: no scrolls anywhere).

/** Turns every folded picture lesson into a paged sheet when it opens. Call once. */
export function startLessonPager(): void {
  document.addEventListener('toggle', (e) => {
    const d = e.target;
    if (d instanceof HTMLDetailsElement && d.open && d.matches('details.how.lessons')) open(d);
  }, true);
  // Escape folds it again, before anything else hears the key
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    const d = document.querySelector<HTMLDetailsElement>('details.how.lessons[open]');
    if (d) { e.stopPropagation(); e.preventDefault(); d.open = false; }
  }, true);
}

const pagesOf = (d: HTMLDetailsElement) => [...d.querySelectorAll<HTMLElement>('.sheet-box > .lesson')];

function open(d: HTMLDetailsElement): void {
  if (!d.querySelector(':scope > .sheet')) {
    // the lessons move into a box on a dimmed backdrop; a press on the backdrop folds it
    const sheet = document.createElement('div'), box = document.createElement('div');
    sheet.className = 'sheet'; box.className = 'sheet-box';
    box.setAttribute('role', 'dialog'); box.setAttribute('aria-label', d.querySelector('summary')?.textContent ?? 'How it works, in pictures');
    box.append(...[...d.children].filter((c) => c.tagName !== 'SUMMARY'));
    const nav = document.createElement('div');
    nav.className = 'pager';
    nav.innerHTML = `<button type="button" class="quiet" data-go="-1">Previous</button><span aria-live="polite"></span><button type="button" class="quiet" data-go="1">Next</button><button type="button" class="big-btn" data-go="0">Close</button>`;
    box.append(nav); sheet.append(box); d.append(sheet);
    sheet.addEventListener('click', (e) => {
      if (e.target === sheet) { d.open = false; return; }
      const b = (e.target as Element).closest<HTMLButtonElement>('button[data-go]');
      if (!b) return;
      const go = Number(b.dataset.go);
      if (go) show(d, Number(d.dataset.page ?? 0) + go); else d.open = false;
    });
  }
  show(d, 0);
  d.querySelector<HTMLButtonElement>('.pager [data-go="0"]')?.focus({ preventScroll: true });
}

function show(d: HTMLDetailsElement, i: number): void {
  const pages = pagesOf(d), n = pages.length, k = Math.max(0, Math.min(n - 1, i));
  d.dataset.page = String(k);
  pages.forEach((p, j) => { p.hidden = j !== k; });
  const nav = d.querySelector<HTMLElement>('.pager')!;
  nav.classList.toggle('one', n < 2);
  const [prev, count, next] = [...nav.children] as HTMLButtonElement[];
  prev!.disabled = k === 0;
  next!.disabled = k >= n - 1;
  count!.textContent = n > 1 ? `${k + 1} of ${n}` : '';
}
