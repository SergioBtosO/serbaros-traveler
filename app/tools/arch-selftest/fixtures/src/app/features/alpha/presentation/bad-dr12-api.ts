export function run(
  el: HTMLElement,
  h: string,
  r: { setProperty(e: unknown, k: string, v: unknown): void },
): void {
  r.setProperty(el, 'innerHTML', h);
  el.setAttribute('srcdoc', h);
  Object.assign(el, { innerHTML: h });
  el.setAttribute('title', h);
}
