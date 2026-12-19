// Exécute un vrai script de public/assets/js dans une page factice (voir fake-dom.ts).
import { readFileSync } from 'node:fs';
import { vi } from 'vitest';
import { FakeDocument, FakeElement, FakeEvent } from './fake-dom';

export { FakeEvent };
export type { FakeElement };

const PUBLIC_DIR = new URL('../../../../public/', import.meta.url);

/** Lit un fichier du front (chemin relatif à public/). */
export function readPublic(file: string) {
    return readFileSync(new URL(file, PUBLIC_DIR), 'utf8');
}

/** Laisse les promesses et les gestionnaires async en cours se terminer. */
export const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

/** Erreur renvoyée par l'API, comme ApiError dans common.js. */
export function apiError(message: string, status?: number) {
    return Object.assign(new Error(message), { status });
}

export function createPage(url = 'http://localhost:3000/feed.html') {
    const document = new FakeDocument();
    const window = new FakeElement('window', document);
    const parsed = new URL(url);
    const location = {
        href: parsed.href,
        origin: parsed.origin,
        protocol: parsed.protocol,
        pathname: parsed.pathname,
        search: parsed.search,
        replace: vi.fn(),
        reload: vi.fn(),
    };
    // Mêmes effets que les fonctions de common.js utilisées par social.js et create.js.
    const Vistagram = {
        api: vi.fn(),
        icon: (name: string) => `<svg data-icon="${name}"></svg>`,
        message(el: FakeElement, text: string, success = false) {
            el.textContent = text;
            el.classList.toggle('success', success);
            el.hidden = !text;
            if (text && !success) el.focus();
        },
        busy(button: FakeElement, loading: boolean) {
            button.disabled = loading;
        },
    };
    const navigator = { clipboard: { writeText: vi.fn().mockResolvedValue(undefined) } };

    /** Ajoute un élément à la page (dans `parent`, par défaut le body). */
    function add(tag: string, props: Record<string, unknown> = {}, parent: FakeElement = document.body) {
        const el = document.createElement(tag);
        const { dataset, ...rest } = props as { dataset?: Record<string, string> };
        Object.assign(el, rest);
        if (dataset) Object.assign(el.dataset, dataset);
        parent.append(el);
        return el;
    }

    /** Exécute public/<file> avec les objets globaux de la page ; renvoie `returnName` s'il est donné. */
    function run(file: string, extraGlobals: Record<string, unknown> = {}, returnName?: string) {
        const globals: Record<string, unknown> = {
            document, window, location, navigator, Vistagram,
            URL, File, FormData, Blob, Intl, setTimeout, clearTimeout,
            ...extraGlobals,
        };
        const names = Object.keys(globals);
        const body = readPublic(file) + (returnName ? `\nreturn ${returnName};` : '');
        return new Function(...names, body)(...names.map((name) => globals[name]));
    }

    return { document, window, location, navigator, Vistagram, add, run };
}
