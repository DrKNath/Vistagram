import { describe, it, expect, vi } from 'vitest';
import { apiError, createPage, flush, readPublic, FakeEvent } from './helpers/browser';

/** Charge le vrai public/assets/js/create.js dans une page de création factice. */
async function loadCreate({ demo = false } = {}) {
    const page = createPage('http://localhost:3000/create.html' + (demo ? '?demo=1' : ''));
    const { add } = page;
    const form = add('form', { id: 'publication-form', elements: { visibility: { value: 'public' } } });
    const input = add('input', { id: 'media-file', type: 'file', files: [] }, form);
    add('div', { id: 'drop-zone' }, form);
    add('div', { id: 'media-filebar', hidden: true }, form);
    add('span', { id: 'file-name' }, form);
    add('span', { id: 'media-badge' }, form);
    add('button', { id: 'change-file', type: 'button' }, form);
    add('button', { id: 'remove-file', type: 'button' }, form);
    add('div', { id: 'preview-stage', hidden: true, clientWidth: 400, clientHeight: 300 }, form);
    add('img', { id: 'image-preview', src: '', naturalWidth: 0, clientWidth: 0 }, form);
    add('video', { id: 'video-preview', src: '' }, form);
    add('p', { id: 'preview-error', hidden: true }, form);
    const options = add('fieldset', { id: 'photo-options', disabled: true }, form);
    add('p', { id: 'photo-hint' }, options);
    for (const filter of ['', 'grayscale', 'sepia']) add('button', { type: 'button', dataset: { filter } }, options);
    add('img', { className: 'filter-thumb', src: '' }, options);
    add('span', { id: 'selected-filter-name' }, options);
    for (const rotate of ['0', '90', '180', '270']) add('button', { type: 'button', dataset: { rotate } }, options);
    add('span', { id: 'rotate-value' }, options);
    add('input', { id: 'blur', type: 'range', value: '0' }, options);
    add('span', { id: 'blur-value' }, options);
    add('input', { id: 'brightness', type: 'range', value: '1' }, options);
    add('span', { id: 'brightness-value' }, options);
    add('select', { id: 'image-format', value: 'original' }, options);
    add('button', { id: 'reset-filters', type: 'button' }, options);
    add('button', { id: 'text-only', type: 'button' }, form);
    add('textarea', { id: 'post-content', value: '' }, form);
    add('span', { id: 'caption-count' }, form);
    add('p', { id: 'publish-message', hidden: true }, form);
    add('p', { id: 'publish-status' }, form);
    add('a', { id: 'check-feed', hidden: true }, form);
    add('button', { id: 'publish-button', type: 'submit' }, form);

    const VSocial = { ready: Promise.resolve({ id: 1, username: 'ensi' }), demo, request: vi.fn() };
    page.run('assets/js/create.js', { VSocial });
    await flush(); // create.js attend VSocial.ready avant de brancher ses boutons

    const $ = (id: string) => page.document.getElementById(id)!;
    const choose = (file: unknown) => {
        input.files = [file];
        input.dispatchEvent(new FakeEvent('change'));
    };
    const submit = async () => {
        form.dispatchEvent(new FakeEvent('submit'));
        await flush();
    };
    const click = (selector: string) => page.document.querySelector(selector)!.click();
    return { ...page, VSocial, form, $, choose, submit, click };
}

const photo = (name = 'photo.jpg', type = 'image/jpeg') => new File(['contenu'], name, { type });
const fields = (data: FormData) => Object.fromEntries([...data.keys()].map((key) => [key, data.get(key)]));

describe('create.js — choix du fichier', () => {
    it('refuse un type de fichier non pris en charge', async () => {
        const { choose, $ } = await loadCreate();
        choose(new File(['x'], 'notes.txt', { type: 'text/plain' }));
        expect($('preview-error').hidden).toBe(false);
        expect($('preview-error').textContent).toBe('Choisis une image JPG, PNG, WebP, GIF ou AVIF, ou une vidéo MP4, WebM, MOV ou MKV.');
        expect($('preview-stage').hidden).toBe(true);
    });

    it('refuse un fichier vide ou de plus de 50 Mo', async () => {
        const { choose, $ } = await loadCreate();
        choose(new File([], 'vide.jpg', { type: 'image/jpeg' }));
        expect($('preview-error').textContent).toBe('Le fichier doit contenir des données et ne pas dépasser 50 Mo.');
        choose({ name: 'enorme.mp4', type: 'video/mp4', size: 50 * 1024 * 1024 + 1 });
        expect($('preview-error').textContent).toBe('Le fichier doit contenir des données et ne pas dépasser 50 Mo.');
        expect($('preview-stage').hidden).toBe(true);
    });

    it("reconnaît une photo par son extension quand le navigateur ne donne pas son type", async () => {
        const { choose, $ } = await loadCreate();
        choose(new File(['contenu'], 'PHOTO.JPG', { type: '' }));
        expect($('preview-error').hidden).toBe(true);
        expect($('media-badge').textContent).toBe('Photo');
        expect($('file-name').textContent).toBe('PHOTO.JPG');
        expect($('photo-options').disabled).toBe(false);
        expect($('preview-stage').hidden).toBe(false);
        expect($('drop-zone').hidden).toBe(true);
        expect($('image-preview').src).toMatch(/^blob:/);
    });

    it('désactive les retouches pour une vidéo', async () => {
        const { choose, $ } = await loadCreate();
        choose(new File(['contenu'], 'clip.mp4', { type: 'video/mp4' }));
        expect($('media-badge').textContent).toBe('Vidéo');
        expect($('photo-options').disabled).toBe(true);
        expect($('image-preview').hidden).toBe(true);
        expect($('video-preview').src).toMatch(/^blob:/);
    });

    it('retirer le fichier remet la page à zéro', async () => {
        const { choose, $ } = await loadCreate();
        choose(photo());
        $('remove-file').click();
        expect($('preview-stage').hidden).toBe(true);
        expect($('drop-zone').hidden).toBe(false);
        expect($('photo-options').disabled).toBe(true);
        expect($('media-badge').textContent).toBe('Photo · vidéo · texte');
    });
});

describe('create.js — retouches et aperçu', () => {
    it('applique rotation, luminosité et filtre dans l’aperçu', async () => {
        const { choose, click, $, document } = await loadCreate();
        choose(photo());
        click('[data-rotate="90"]');
        expect($('rotate-value').textContent).toBe('90°');
        expect($('image-preview').style.transform).toBe('rotate(90deg)');
        expect(document.querySelector('[data-rotate="90"]')!.getAttribute('aria-pressed')).toBe('true');
        expect(document.querySelector('[data-rotate="0"]')!.getAttribute('aria-pressed')).toBe('false');

        $('brightness').value = '1.4';
        $('brightness').dispatchEvent(new FakeEvent('input'));
        expect($('brightness-value').textContent).toBe('1,4');
        expect($('image-preview').style.filter).toContain('brightness(1.4)');

        click('[data-filter="sepia"]');
        expect($('selected-filter-name').textContent).toBe('Sépia');
        expect($('image-preview').style.filter).toContain('sepia(1)');
    });

    it('Réinitialiser remet les réglages par défaut', async () => {
        const { choose, click, $ } = await loadCreate();
        choose(photo());
        click('[data-rotate="180"]');
        click('[data-filter="grayscale"]');
        $('brightness').value = '0.6';
        $('reset-filters').click();
        expect($('rotate-value').textContent).toBe('0°');
        expect($('selected-filter-name').textContent).toBe('Original');
        expect($('brightness').value).toBe('1');
        expect($('image-format').value).toBe('original');
        expect($('image-preview').style.transform).toBe('');
    });

    it('compte les caractères du texte', async () => {
        const { $ } = await loadCreate();
        $('post-content').value = 'Bonjour';
        $('post-content').dispatchEvent(new FakeEvent('input'));
        expect($('caption-count').textContent).toBe('7 / 2 000');
    });
});

describe('create.js — publication', () => {
    it('demande un texte avant de publier', async () => {
        const { $, submit, VSocial } = await loadCreate();
        $('post-content').value = '   ';
        await submit();
        expect($('publish-message').textContent).toBe('Ajoute quelques mots à ta publication.');
        expect(VSocial.request).not.toHaveBeenCalled();
    });

    it("ne publie rien en mode démo", async () => {
        const { $, submit, VSocial } = await loadCreate({ demo: true });
        $('post-content').value = 'Bonjour';
        await submit();
        expect($('publish-message').textContent).toBe('Connecte-toi à ton compte pour publier. Tu peux tester les retouches dans cet aperçu.');
        expect(VSocial.request).not.toHaveBeenCalled();
    });

    it('publie un texte seul puis ouvre le fil sur la publication', async () => {
        const { $, submit, VSocial, location, form } = await loadCreate();
        $('post-content').value = '  Bonjour  ';
        form.elements.visibility.value = 'friends';
        VSocial.request.mockResolvedValueOnce({ status: 'OK', post: { id: 42 } });
        await submit();
        expect(VSocial.request).toHaveBeenCalledTimes(1);
        expect(VSocial.request).toHaveBeenCalledWith('/api/posts', {
            method: 'POST',
            body: JSON.stringify({ content: 'Bonjour', visibility: 'friends' }),
        });
        expect(location.href).toBe('feed.html?published=42');
    });

    it('envoie la photo avec les retouches attendues par le serveur, puis la publication', async () => {
        const { $, choose, click, submit, VSocial, location } = await loadCreate();
        const file = photo();
        choose(file);
        $('image-format').value = 'square';
        $('image-format').dispatchEvent(new FakeEvent('change'));
        click('[data-filter="grayscale"]');
        click('[data-rotate="90"]');
        $('brightness').value = '1.4';
        $('post-content').value = 'Ma photo';
        VSocial.request
            .mockResolvedValueOnce({ success: true, mediaUrl: 'uploads/media-1.jpg' })
            .mockResolvedValueOnce({ status: 'OK', post: { id: 7 } });
        await submit();

        const [uploadPath, uploadOptions] = VSocial.request.mock.calls[0];
        expect(uploadPath).toBe('/api/media/uploads');
        expect(uploadOptions.method).toBe('POST');
        // La luminosité part dans « modulate » ; un flou à 0 n'est pas envoyé.
        expect(fields(uploadOptions.body)).toEqual({
            file: expect.any(File),
            width: '1080',
            height: '1080',
            filter: 'grayscale',
            rotate: '90',
            modulate: '1.4',
        });
        expect(VSocial.request.mock.calls[1]).toEqual(['/api/posts', {
            method: 'POST',
            body: JSON.stringify({ content: 'Ma photo', visibility: 'public', mediaUrl: 'uploads/media-1.jpg' }),
        }]);
        expect(location.href).toBe('feed.html?published=7');
    });

    it("n'envoie pas les réglages laissés par défaut (rotation 0, filtre Original)", async () => {
        const { $, choose, submit, VSocial } = await loadCreate();
        choose(photo());
        $('post-content').value = 'Sans retouche';
        VSocial.request
            .mockResolvedValueOnce({ success: true, mediaUrl: 'uploads/media-2.jpg' })
            .mockResolvedValueOnce({ status: 'OK', post: { id: 8 } });
        await submit();
        expect(Object.keys(fields(VSocial.request.mock.calls[0][1].body))).toEqual(['file', 'modulate']);
    });

    it("envoie une vidéo sans aucun réglage de retouche", async () => {
        const { $, choose, submit, VSocial } = await loadCreate();
        choose(new File(['contenu'], 'clip.mp4', { type: 'video/mp4' }));
        $('post-content').value = 'Ma vidéo';
        VSocial.request
            .mockResolvedValueOnce({ success: true, mediaUrl: 'uploads/media-3.mp4' })
            .mockResolvedValueOnce({ status: 'OK', post: { id: 9 } });
        await submit();
        expect(Object.keys(fields(VSocial.request.mock.calls[0][1].body))).toEqual(['file']);
    });

    it("affiche l'erreur de l'envoi du média", async () => {
        const { $, choose, submit, VSocial } = await loadCreate();
        choose(photo());
        $('post-content').value = 'Ma photo';
        VSocial.request.mockRejectedValueOnce(apiError('Rotation invalide (0, 90, 180 ou 270 uniquement).', 400));
        await submit();
        expect($('publish-message').textContent).toBe('Rotation invalide (0, 90, 180 ou 270 uniquement).');
        expect($('check-feed').hidden).toBe(true);
        expect($('publish-button').disabled).toBe(false);
    });

    it("après un échec incertain de la publication, conseille de vérifier le fil et ne renvoie pas la photo", async () => {
        const { $, choose, submit, VSocial, location } = await loadCreate();
        choose(photo());
        $('post-content').value = 'Ma photo';
        VSocial.request
            .mockResolvedValueOnce({ success: true, mediaUrl: 'uploads/media-4.jpg' })
            .mockRejectedValueOnce(apiError('Le service est momentanément indisponible.', 500));
        await submit();
        expect($('publish-message').textContent).toBe('La publication n’a pas pu être confirmée. Vérifie ton fil avant de réessayer pour éviter un doublon.');
        expect($('check-feed').hidden).toBe(false);

        VSocial.request.mockResolvedValueOnce({ status: 'OK', post: { id: 10 } });
        await submit();
        const paths = VSocial.request.mock.calls.map(([path]) => path);
        expect(paths).toEqual(['/api/media/uploads', '/api/posts', '/api/posts']);
        expect(location.href).toBe('feed.html?published=10');
    });

    it('renvoie la photo si un réglage a changé depuis le premier envoi', async () => {
        const { $, choose, click, submit, VSocial } = await loadCreate();
        choose(photo());
        $('post-content').value = 'Ma photo';
        VSocial.request
            .mockResolvedValueOnce({ success: true, mediaUrl: 'uploads/media-5.jpg' })
            .mockRejectedValueOnce(apiError('Le service est momentanément indisponible.', 500));
        await submit();
        click('[data-rotate="270"]');
        VSocial.request
            .mockResolvedValueOnce({ success: true, mediaUrl: 'uploads/media-6.jpg' })
            .mockResolvedValueOnce({ status: 'OK', post: { id: 11 } });
        await submit();
        const paths = VSocial.request.mock.calls.map(([path]) => path);
        expect(paths).toEqual(['/api/media/uploads', '/api/posts', '/api/media/uploads', '/api/posts']);
        expect(fields(VSocial.request.mock.calls[2][1].body).rotate).toBe('270');
    });
});

describe('create.js — page de création', () => {
    it('create.html contient tous les éléments utilisés par create.js', () => {
        const script = readPublic('assets/js/create.js');
        const html = readPublic('create.html');
        const ids = [...script.matchAll(/getElementById\('([^']+)'\)/g)].map(([, id]) => id);
        expect(ids.length).toBeGreaterThan(20);
        for (const id of new Set(ids)) expect(html, id).toContain(`id="${id}"`);
        for (const value of ['grayscale', 'sepia']) expect(html).toContain(`data-filter="${value}"`);
        for (const angle of ['0', '90', '180', '270']) expect(html).toContain(`data-rotate="${angle}"`);
        for (const format of ['original', 'square', 'portrait', 'landscape']) expect(html).toContain(`value="${format}"`);
    });
});
