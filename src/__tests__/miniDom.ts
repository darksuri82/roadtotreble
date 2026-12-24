import { vi } from 'vitest';

/** Just enough of a page for React to draw a screen in the node environment, and to press its buttons. */

export class MiniNode {
  childNodes: MiniNode[] = [];
  parentNode: MiniNode | null = null;
  nodeName: string;
  tagName: string;
  namespaceURI = 'http://www.w3.org/1999/xhtml';
  style = { setProperty: () => undefined };
  nodeValue = '';
  nodeType: number;
  ownerDocument: unknown;

  constructor(nodeType: number, name: string, ownerDocument: unknown) {
    this.nodeType = nodeType;
    this.nodeName = this.tagName = name.toUpperCase();
    this.ownerDocument = ownerDocument;
  }

  get firstChild(): MiniNode | null {
    return this.childNodes[0] ?? null;
  }
  get lastChild(): MiniNode | null {
    return this.childNodes.at(-1) ?? null;
  }
  get textContent(): string {
    return this.nodeType === 3 ? this.nodeValue : this.childNodes.map((c) => c.textContent).join('');
  }
  set textContent(text: string) {
    this.childNodes = [];
    if (!text) return;
    const node = new MiniNode(3, '#text', this.ownerDocument);
    node.nodeValue = text;
    this.appendChild(node);
  }
  appendChild(child: MiniNode) {
    return this.insertBefore(child, null);
  }
  insertBefore(child: MiniNode, before: MiniNode | null) {
    child.parentNode?.removeChild(child);
    this.childNodes.splice(before ? this.childNodes.indexOf(before) : this.childNodes.length, 0, child);
    child.parentNode = this;
    return child;
  }
  removeChild(child: MiniNode) {
    this.childNodes = this.childNodes.filter((c) => c !== child);
    child.parentNode = null;
    return child;
  }
  setAttribute() {}
  removeAttribute() {}
  addEventListener() {}
  removeEventListener() {}
}

/** Puts the page in place (`vi.unstubAllGlobals()` takes it away) and returns the box to draw in. */
export function stubPage() {
  const noop = () => undefined;
  const page: Record<string, unknown> = {
    nodeType: 9,
    nodeName: '#document',
    activeElement: null,
    addEventListener: noop,
    removeEventListener: noop,
  };
  page.createElement = (tag: string) => new MiniNode(1, tag, page);
  page.createElementNS = (_ns: string, tag: string) => new MiniNode(1, tag, page);
  page.createTextNode = (text: string) => Object.assign(new MiniNode(3, '#text', page), { nodeValue: text });
  const kept = new Map<string, string>();
  const localStorage = {
    getItem: (key: string) => kept.get(key) ?? null,
    setItem: (key: string, value: string) => void kept.set(key, value),
    removeItem: (key: string) => void kept.delete(key),
  };
  const view = {
    document: page,
    localStorage,
    addEventListener: noop,
    removeEventListener: noop,
    setTimeout,
    clearTimeout,
    scrollTo: noop,
    HTMLIFrameElement: class {},
  };
  page.defaultView = view;
  vi.stubGlobal('window', view);
  vi.stubGlobal('document', page);
  vi.stubGlobal('localStorage', localStorage);
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  return { box: new MiniNode(1, 'div', page), kept };
}

/** What a press on a button with this text runs: the first one, or the one after so many others. */
export function pressOf(box: MiniNode, text: string, nth = 0): () => void {
  const buttonsIn = (node: MiniNode): MiniNode[] =>
    node.nodeName === 'BUTTON' ? (node.textContent.includes(text) ? [node] : []) : node.childNodes.flatMap(buttonsIn);
  const button = buttonsIn(box)[nth];
  if (!button) throw new Error(`no button "${text}" in: ${box.textContent.slice(0, 200)}`);
  const key = Object.keys(button).find((k) => k.startsWith('__reactProps'))!;
  const { onClick, disabled } = (button as unknown as Record<string, { onClick: (e: object) => void; disabled?: boolean }>)[key];
  if (disabled) throw new Error(`"${text}" is disabled`);
  return () => onClick({ stopPropagation: () => undefined, preventDefault: () => undefined });
}
