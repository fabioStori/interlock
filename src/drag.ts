// Puts the items of a list in another order, by dragging or with the arrow keys.

/** Items are the list's children that match `what`. A finger drags by `grab` only, so that the rest still scrolls. */
export function sortable(list: HTMLElement, what: string, grab: string, moved: (from: number, to: number, keys: boolean) => void): void {
  const items = [...list.querySelectorAll<HTMLElement>(what)];
  list.onkeydown = (e) => {
    const i = items.indexOf(e.target as HTMLElement), by = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 }[e.key];
    if (i < 0 || !by) return;
    e.preventDefault();
    if (items[i + by]) moved(i, i + by, true);
  };
  list.onpointerdown = (e) => {
    const t = e.target as HTMLElement, from = items.findIndex((x) => x.contains(t)), item = items[from];
    if (!item || items.length < 2 || e.button !== 0 || t.closest('button') || (e.pointerType !== 'mouse' && !t.closest(grab))) return;
    const rects = items.map((x) => x.getBoundingClientRect()), start = rects[from]!;
    let to = from, ghost: HTMLElement | null = null;
    const move = (m: PointerEvent) => {
      if (m.pointerId !== e.pointerId) return;
      const dx = m.clientX - e.clientX, dy = m.clientY - e.clientY;
      if (!ghost) {
        if (Math.hypot(dx, dy) < 6) return;
        ghost = item.cloneNode(true) as HTMLElement;
        ghost.classList.add('ghost');
        Object.assign(ghost.style, { left: `${start.x}px`, top: `${start.y}px`, width: `${start.width}px`, height: `${start.height}px` });
        document.body.append(ghost);
        item.classList.add('lifted');
      }
      ghost.style.transform = `translate(${dx}px, ${dy}px) rotate(2deg)`;
      const x = start.x + start.width / 2 + dx, y = start.y + start.height / 2 + dy;
      const far = rects.map((r) => Math.hypot(r.x + r.width / 2 - x, r.y + r.height / 2 - y));
      to = far.indexOf(Math.min(...far));
      // Shown by order alone: the touched element has to stay where it is.
      const order = items.map((_, i) => i).filter((i) => i !== from);
      order.splice(to, 0, from);
      order.forEach((i, at) => { items[i]!.style.order = String(at - items.length); });
    };
    const end = (m: PointerEvent) => {
      if (m.pointerId !== e.pointerId) return;
      for (const [type, f] of on) removeEventListener(type, f);
      ghost?.remove();
      item.classList.remove('lifted');
      for (const x of items) x.style.order = '';
      if (m.type === 'pointerup' && to !== from) moved(from, to, false);
    };
    const on = [['pointermove', move], ['pointerup', end], ['pointercancel', end]] as const;
    for (const [type, f] of on) addEventListener(type, f);
  };
}
