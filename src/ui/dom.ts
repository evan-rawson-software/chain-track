// A tiny element builder, so screens can be written without a framework.

type Child = Node | string | number | null | undefined | false;

export function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  attrs: Record<string, unknown> = {},
  ...children: (Child | Child[])[]
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs)) {
    if (value === null || value === undefined || value === false) continue;
    if (key === 'class') el.className = String(value);
    else if (key === 'html') el.innerHTML = String(value);
    else if (key === 'style') el.setAttribute('style', String(value));
    else if (key.startsWith('on') && typeof value === 'function') {
      el.addEventListener(key.slice(2), value as EventListener);
    } else if (value === true) el.setAttribute(key, '');
    else el.setAttribute(key, String(value));
  }
  for (const child of children.flat()) {
    if (child === null || child === undefined || child === false) continue;
    el.append(child instanceof Node ? child : document.createTextNode(String(child)));
  }
  return el;
}

/**
 * Make `children` the children of `parent`, in that order, without taking out
 * any node that is already there and stays. A node that is removed and put
 * back loses its running animations and ends a touch drag on it, so the fight
 * stage's parts are left where they are and the rest is put round them. With
 * only new nodes this is the same as `replaceChildren`.
 */
export function place(parent: Element, children: Node[]): void {
  const keep = new Set(children);
  for (const node of [...parent.childNodes]) if (!keep.has(node)) node.remove();
  let at: ChildNode | null = parent.firstChild;
  for (const node of children) {
    if (node === at) at = at.nextSibling;
    else parent.insertBefore(node, at);
  }
}

/** True on a screen wide enough for two columns. The style sheet uses the same width. */
export const isWide = (): boolean => window.matchMedia('(min-width: 900px)').matches;

/**
 * Sort a screen's parts into a main column and a side column. The heading and
 * the run's status stay above both. On a phone the two columns run together
 * as one list, in the order given by `sideFirst`, with the dock of buttons
 * last. On a wide screen they sit side by side, and the dock is in the side
 * column. `side` names the classes that belong in the side column.
 */
export function columns(parts: HTMLElement[], side: string[], sideFirst = false): HTMLElement[] {
  const above = parts.filter((el) => el.classList.contains('top') || el.classList.contains('run-strip'));
  const rest = parts.filter((el) => !above.includes(el));
  const isSide = (el: HTMLElement) => el.classList.contains('dock') || side.some((name) => el.classList.contains(name));
  const main = h('div', { class: 'col-main' }, rest.filter((el) => !isSide(el)));
  const aside = h('div', { class: 'col-side' }, rest.filter(isSide));
  return [...above, ...(sideFirst ? [aside, main] : [main, aside])];
}
