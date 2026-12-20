// Mini DOM en mémoire pour exécuter les scripts du navigateur (public/assets/js) sous Node.
// Il ne couvre que ce que social.js et create.js utilisent : éléments, texte, attributs,
// classes, data-*, événements, sélecteurs simples ([data-x], [data-x="v"], .classe, balise, liste a,b).

type Listener = { fn: (event: FakeEvent) => unknown; once: boolean };
type Child = FakeElement | FakeText;

export class FakeEvent {
    defaultPrevented = false;
    target: FakeElement | null = null;
    constructor(public type: string, init: Record<string, unknown> = {}) {
        Object.assign(this, init);
    }
    preventDefault() {
        this.defaultPrevented = true;
    }
}

export class FakeText {
    parent: FakeElement | null = null;
    constructor(public data: string) {}
    get textContent() {
        return this.data;
    }
    remove() {
        this.parent?.removeChild(this);
    }
}

class FakeClassList {
    constructor(private el: FakeElement) {}
    private get list() {
        return this.el.className.split(/\s+/).filter(Boolean);
    }
    contains(name: string) {
        return this.list.includes(name);
    }
    add(...names: string[]) {
        this.el.className = [...new Set([...this.list, ...names])].join(' ');
    }
    remove(...names: string[]) {
        this.el.className = this.list.filter((n) => !names.includes(n)).join(' ');
    }
    toggle(name: string, force?: boolean) {
        const on = force ?? !this.contains(name);
        if (on) this.add(name);
        else this.remove(name);
        return on;
    }
}

const toDataKey = (attr: string) => attr.slice(5).replace(/-([a-z])/g, (_, c: string) => c.toUpperCase());

// Sélecteurs pris en charge : balise ou *, .classe, [attr], [attr="valeur"], et listes « a, b ».
// Tout le reste (espaces, >, :pseudo…) lève une erreur, pour qu'un test ne passe jamais par erreur.
const COMPOUND = /^([a-z][a-z0-9-]*|\*)?((?:\.[\w-]+|\[[\w-]+(?:="[^"]*")?\])*)$/i;

function matches(el: FakeElement, selector: string): boolean {
    return selector.split(',').some((part) => {
        const sel = part.trim();
        const parsed = sel.match(COMPOUND);
        if (!parsed) throw new Error(`Sélecteur non pris en charge par le faux DOM : « ${sel} »`);
        const tag = parsed[1];
        if (tag && tag !== '*' && el.tagName !== tag.toUpperCase()) return false;
        for (const [, cls] of parsed[2].matchAll(/\.([\w-]+)/g)) if (!el.classList.contains(cls)) return false;
        for (const [, name, value] of parsed[2].matchAll(/\[([\w-]+)(?:="([^"]*)")?\]/g)) {
            const actual = name.startsWith('data-') ? el.dataset[toDataKey(name)] : el.getAttribute(name);
            if (actual === undefined || actual === null) return false;
            if (value !== undefined && String(actual) !== value) return false;
        }
        return true;
    });
}

export class FakeElement {
    [key: string]: any;
    readonly tagName: string;
    parent: FakeElement | null = null;
    childNodes: Child[] = [];
    className = '';
    // Comme dans un navigateur, les valeurs data-* sont toujours stockées en texte.
    dataset: Record<string, string> = new Proxy({} as Record<string, string>, {
        set(target, key, value) {
            target[key as string] = String(value);
            return true;
        },
    });
    style: Record<string, string> = {};
    hidden = false;
    disabled = false;
    open = false;
    private html = '';
    private attrs = new Map<string, string>();
    private listeners = new Map<string, Listener[]>();

    constructor(tag: string, public ownerDocument: FakeDocument) {
        this.tagName = tag.toUpperCase();
    }

    get classList() {
        return new FakeClassList(this);
    }
    get children(): FakeElement[] {
        return this.childNodes.filter((c): c is FakeElement => c instanceof FakeElement);
    }
    get textContent(): string {
        return this.childNodes.map((c) => c.textContent).join('');
    }
    set textContent(value: string) {
        this.html = '';
        this.replaceChildren(...(value === '' ? [] : [String(value)]));
    }
    get innerHTML() {
        return this.html;
    }
    set innerHTML(value: string) {
        this.replaceChildren();
        this.html = value;
    }

    setAttribute(name: string, value: string) {
        this.attrs.set(name, String(value));
    }
    getAttribute(name: string) {
        return this.attrs.has(name) ? this.attrs.get(name)! : null;
    }
    hasAttribute(name: string) {
        return this.attrs.has(name);
    }
    removeAttribute(name: string) {
        this.attrs.delete(name);
        if (name in this && typeof this[name] === 'string') this[name] = '';
    }

    append(...nodes: (Child | string)[]) {
        for (const node of nodes) {
            const child = typeof node === 'string' ? new FakeText(node) : node;
            child.parent?.removeChild(child);
            child.parent = this;
            this.childNodes.push(child);
        }
    }
    replaceChildren(...nodes: (Child | string)[]) {
        for (const child of this.childNodes) child.parent = null;
        this.childNodes = [];
        this.append(...nodes);
    }
    removeChild(child: Child) {
        this.childNodes = this.childNodes.filter((c) => c !== child);
        child.parent = null;
    }
    remove() {
        this.parent?.removeChild(this);
    }
    replaceWith(node: Child) {
        const parent = this.parent;
        if (!parent) return;
        const index = parent.childNodes.indexOf(this);
        node.parent?.removeChild(node);
        parent.childNodes.splice(index, 1, node);
        node.parent = parent;
        this.parent = null;
    }

    querySelectorAll(selector: string): FakeElement[] {
        const found: FakeElement[] = [];
        const walk = (el: FakeElement) => {
            for (const child of el.children) {
                if (matches(child, selector)) found.push(child);
                walk(child);
            }
        };
        walk(this);
        return found;
    }
    querySelector(selector: string) {
        return this.querySelectorAll(selector)[0] ?? null;
    }
    closest(selector: string) {
        let el: FakeElement | null = this;
        while (el && !matches(el, selector)) el = el.parent;
        return el;
    }

    addEventListener(type: string, fn: Listener['fn'], options?: { once?: boolean }) {
        const list = this.listeners.get(type) ?? [];
        list.push({ fn, once: Boolean(options?.once) });
        this.listeners.set(type, list);
    }
    removeEventListener(type: string, fn: Listener['fn']) {
        this.listeners.set(type, (this.listeners.get(type) ?? []).filter((l) => l.fn !== fn));
    }
    dispatchEvent(event: FakeEvent) {
        event.target ??= this;
        for (const listener of [...(this.listeners.get(event.type) ?? [])]) {
            if (listener.once) this.removeEventListener(event.type, listener.fn);
            listener.fn(event);
        }
        return !event.defaultPrevented;
    }
    click() {
        // Comme dans un navigateur : un bouton désactivé ne réagit pas au clic.
        if (!this.disabled) this.dispatchEvent(new FakeEvent('click'));
    }
    focus() {
        this.ownerDocument.activeElement = this;
    }
    select() {}
    pause() {}
    load() {}
    reportValidity() {
        return true;
    }
    showModal() {
        this.open = true;
    }
    close() {
        if (!this.open) return;
        this.open = false;
        this.dispatchEvent(new FakeEvent('close'));
    }
}

export class FakeDocument {
    activeElement: FakeElement | null = null;
    readonly body: FakeElement;

    constructor() {
        this.body = new FakeElement('body', this);
    }
    createElement(tag: string) {
        return new FakeElement(tag, this);
    }
    getElementById(id: string) {
        // « * » n'a ni balise, ni classe, ni attribut à vérifier : il accepte tous les éléments.
        return this.body.querySelectorAll('*').find((el) => el.id === id) ?? null;
    }
    querySelectorAll(selector: string) {
        return this.body.querySelectorAll(selector);
    }
    querySelector(selector: string) {
        return this.body.querySelector(selector);
    }
}
