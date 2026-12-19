import { describe, it, expect } from 'vitest';
import { apiError, createPage, flush, readPublic, FakeEvent } from './helpers/browser';
import type { FakeElement } from './helpers/browser';

const me = { id: 1, username: 'ensi' };

/** Charge le vrai public/assets/js/social.js dans une page du fil factice. */
function loadSocial({ demo = false, user = me as unknown } = {}) {
    const page = createPage('http://localhost:3000/feed.html' + (demo ? '?demo=1' : ''));
    const { add, document } = page;
    document.body.dataset.page = 'feed';
    add('div', { id: 'app-loading' });
    add('div', { id: 'social-content', hidden: true });
    const appError = add('div', { id: 'app-error', hidden: true });
    add('p', { id: 'app-error-text' }, appError);
    add('div', { id: 'social-demo', hidden: true });
    add('p', { id: 'toast', hidden: true });
    add('button', { dataset: { reload: '' } });
    const confirm = add('dialog', { id: 'confirm-delete' });
    add('p', { className: 'form-message', hidden: true }, confirm);
    add('button', { dataset: { confirmDelete: '' } }, confirm);
    add('button', { dataset: { cancelDelete: '' } }, confirm);
    const share = add('dialog', { id: 'share-dialog' });
    add('input', { value: '' }, share);
    if (!demo) page.Vistagram.api.mockResolvedValueOnce({ status: 'OK', user }); // GET /api/auth/me
    const VSocial = page.run('assets/js/social.js', {}, 'VSocial');
    const toast = () => document.getElementById('toast')!;
    return { ...page, VSocial, toast };
}

const post = (overrides: Record<string, unknown> = {}) => ({
    id: 5,
    author: me,
    content: 'Mon moment',
    mediaUrl: null,
    visibility: 'PUBLIC',
    createdAt: '2026-12-14T17:00:00Z',
    likesCount: 0,
    likedByMe: false,
    commentsCount: 0,
    ...overrides,
});

const byLabel = (root: FakeElement, label: string) =>
    root.querySelectorAll('button').find((b) => b.getAttribute('aria-label') === label);
const byText = (root: FakeElement, text: string) => root.querySelectorAll('button').find((b) => b.textContent === text);

describe('social.js — chargement du compte', () => {
    it('affiche le compte connecté après GET /api/auth/me', async () => {
        const { VSocial, Vistagram, document } = loadSocial();
        expect(await VSocial.ready).toEqual(me);
        expect(Vistagram.api).toHaveBeenCalledWith('/api/auth/me', undefined);
        expect(VSocial.user).toEqual(me);
        expect(document.getElementById('social-content')!.hidden).toBe(false);
        expect(document.getElementById('app-loading')!.hidden).toBe(true);
    });

    it('affiche une erreur si le profil reçu est invalide', async () => {
        const { VSocial, document } = loadSocial({ user: null });
        expect(await VSocial.ready).toBeNull();
        expect(document.getElementById('app-error')!.hidden).toBe(false);
        expect(document.getElementById('app-error-text')!.textContent).toBe('Ton profil ne peut pas être chargé.');
    });

    it("n'appelle pas l'API en mode démo", async () => {
        const { VSocial, Vistagram, document } = loadSocial({ demo: true });
        expect((await VSocial.ready).username).toBe('alex.moments');
        expect(Vistagram.api).not.toHaveBeenCalled();
        expect(document.getElementById('social-demo')!.hidden).toBe(false);
    });
});

describe('social.js — safeMedia', () => {
    it('accepte les médias du dossier /uploads du site', () => {
        const { VSocial } = loadSocial();
        expect(VSocial.safeMedia('uploads/media-1.jpg')).toBe('http://localhost:3000/uploads/media-1.jpg');
        expect(VSocial.safeMedia('/uploads/media-2.mp4')).toBe('http://localhost:3000/uploads/media-2.mp4');
    });

    it('refuse les autres adresses', () => {
        const { VSocial } = loadSocial();
        for (const value of [
            'javascript:alert(1)',
            'data:image/png;base64,AAAA',
            'https://exemple.com/uploads/media-1.jpg',
            '/assets/images/alpine-sunset.png',
            '',
            null,
            42,
        ]) {
            expect(VSocial.safeMedia(value), String(value)).toBe('');
        }
    });

    it('accepte les images de démonstration seulement en mode démo', () => {
        expect(loadSocial().VSocial.safeMedia('assets/images/alpine-sunset.png')).toBe('');
        expect(loadSocial({ demo: true }).VSocial.safeMedia('assets/images/alpine-sunset.png'))
            .toBe('http://localhost:3000/assets/images/alpine-sunset.png');
    });
});

describe('social.js — link, text, avatar, mediaElement', () => {
    it('link garde le mode démo dans les liens', () => {
        expect(loadSocial().VSocial.link('feed.html?tag=ete')).toBe('http://localhost:3000/feed.html?tag=ete');
        expect(loadSocial({ demo: true }).VSocial.link('feed.html?tag=ete')).toBe('http://localhost:3000/feed.html?tag=ete&demo=1');
    });

    it('text insère le contenu comme du texte, jamais comme du HTML', () => {
        const el = loadSocial().VSocial.text('p', '<img src=x onerror=alert(1)>', 'post-caption');
        expect(el.tagName).toBe('P');
        expect(el.className).toBe('post-caption');
        expect(el.textContent).toBe('<img src=x onerror=alert(1)>');
        expect(el.children).toHaveLength(0);
        expect(el.innerHTML).toBe('');
    });

    it("avatar affiche l'initiale en majuscule et n'ajoute une photo que si son adresse est sûre", () => {
        const { VSocial } = loadSocial();
        const initial = VSocial.avatar({ username: 'élodie', avatar: 'https://exemple.com/uploads/a.png' });
        expect(initial.textContent).toBe('É');
        expect(initial.getAttribute('aria-hidden')).toBe('true');
        expect(initial.querySelector('img')).toBeNull();
        expect(VSocial.avatar({ username: 'bob', avatar: '/uploads/a.png' }).querySelector('img').src)
            .toBe('http://localhost:3000/uploads/a.png');
    });

    it('mediaElement choisit image ou vidéo selon l’extension', () => {
        const { VSocial } = loadSocial();
        expect(VSocial.mediaElement(post({ mediaUrl: null }))).toBeNull();
        expect(VSocial.mediaElement(post({ mediaUrl: 'https://exemple.com/uploads/x.jpg' }))).toBeNull();
        const img = VSocial.mediaElement(post({ mediaUrl: 'uploads/photo.jpg', author: { id: 2, username: 'bob' } }));
        expect(img.tagName).toBe('IMG');
        expect(img.alt).toBe('Publication de bob');
        expect(img.loading).toBe('lazy');
        const video = VSocial.mediaElement(post({ mediaUrl: 'uploads/clip.MP4' }));
        expect(video.tagName).toBe('VIDEO');
        expect(video.controls).toBe(true);
    });

    it("mediaElement remplace un média illisible par un message", () => {
        const { VSocial, document } = loadSocial();
        const img = VSocial.mediaElement(post({ mediaUrl: 'uploads/photo.jpg' }));
        const holder = document.createElement('div');
        holder.append(img);
        img.dispatchEvent(new FakeEvent('error'));
        expect(holder.textContent).toBe('Ce média est momentanément indisponible.');
    });
});

describe('social.js — request et getPosts', () => {
    it('renvoie vers la connexion une seule fois quand la session a expiré (401)', async () => {
        const { VSocial, Vistagram, location } = loadSocial();
        await VSocial.ready;
        Vistagram.api.mockRejectedValue(apiError('Non authentifié.', 401));
        await expect(VSocial.request('/api/posts')).rejects.toThrow('Non authentifié.');
        await expect(VSocial.request('/api/friends')).rejects.toThrow();
        expect(location.replace).toHaveBeenCalledTimes(1);
        expect(location.replace).toHaveBeenCalledWith('login.html');
    });

    it('ne redirige pas pour les autres erreurs', async () => {
        const { VSocial, Vistagram, location } = loadSocial();
        await VSocial.ready;
        Vistagram.api.mockRejectedValue(apiError('Le service est momentanément indisponible.', 500));
        await expect(VSocial.request('/api/posts')).rejects.toThrow();
        expect(location.replace).not.toHaveBeenCalled();
    });

    it('getPosts renvoie les publications, ou une erreur si la réponse est incomplète', async () => {
        const { VSocial, Vistagram } = loadSocial();
        await VSocial.ready;
        Vistagram.api.mockResolvedValueOnce({ status: 'OK', posts: [post()] });
        expect(await VSocial.getPosts()).toEqual([post()]);
        Vistagram.api.mockResolvedValueOnce({ status: 'OK' });
        await expect(VSocial.getPosts()).rejects.toThrow('Les publications ne sont pas disponibles.');
    });

    it('getPosts renvoie les exemples en mode démo', async () => {
        const { VSocial, Vistagram } = loadSocial({ demo: true });
        expect(await VSocial.getPosts()).toHaveLength(3);
        expect(Vistagram.api).not.toHaveBeenCalled();
    });
});

describe('social.js — renderPost : boutons selon l’auteur', () => {
    it('propose Modifier et Supprimer sur ses propres publications', async () => {
        const { VSocial } = loadSocial();
        await VSocial.ready;
        const card = VSocial.renderPost(post({ visibility: 'FRIENDS' }));
        expect(card.dataset.postId).toBe('5');
        expect(card.querySelector('.pill').textContent).toBe('Amis');
        const headerButtons = card.querySelector('.post-heading').children.filter((el: FakeElement) => el.tagName === 'BUTTON');
        expect(headerButtons.map((b: FakeElement) => b.getAttribute('aria-label'))).toEqual(['Modifier ma publication', 'Supprimer ma publication']);
        expect(card.querySelector('[data-report-type]')).toBeNull();
    });

    it('propose Signaler sur les publications des autres', async () => {
        const { VSocial } = loadSocial();
        await VSocial.ready;
        const card = VSocial.renderPost(post({ author: { id: 2, username: 'bob' } }));
        expect(card.querySelector('.pill').textContent).toBe('Public');
        const report = card.querySelector('[data-report-type="POST"]');
        expect(report.dataset.reportId).toBe('5');
        expect(report.getAttribute('aria-label')).toBe('Signaler cette publication');
        expect(card.querySelector('.post-edit')).toBeNull();
        expect(byLabel(card, 'Supprimer ma publication')).toBeUndefined();
    });

    it('transforme les #hashtags en liens vers le fil filtré, sans perdre le texte', async () => {
        const { VSocial } = loadSocial();
        await VSocial.ready;
        const content = 'Sommet atteint #Montagne, mail@ex#non et #Été';
        const caption = VSocial.renderPost(post({ content })).querySelector('.post-caption');
        expect(caption.textContent).toBe(content);
        const tags = caption.querySelectorAll('a.post-tag');
        expect(tags.map((a: FakeElement) => a.textContent)).toEqual(['#Montagne', '#Été']);
        expect(tags.map((a: FakeElement) => a.href)).toEqual([
            'http://localhost:3000/feed.html?tag=montagne',
            'http://localhost:3000/feed.html?tag=%C3%A9t%C3%A9',
        ]);
    });
});

describe('social.js — renderPost : modifier et supprimer', () => {
    async function openEdit() {
        const page = loadSocial();
        await page.VSocial.ready;
        const card = page.VSocial.renderPost(post({ content: 'Avant' }));
        card.querySelector('.post-edit').click();
        const dialog = page.document.body.querySelector('dialog.small-dialog');
        return { ...page, card, dialog };
    }

    it('ouvre une boîte de saisie avec le texte actuel', async () => {
        const { dialog } = await openEdit();
        expect(dialog.open).toBe(true);
        expect(dialog.querySelector('h2').textContent).toBe('Modifier ce moment');
        expect(dialog.querySelector('textarea').value).toBe('Avant');
    });

    it('envoie PATCH avec le texte et la visibilité, puis met la carte à jour', async () => {
        const { dialog, card, Vistagram, document, toast } = await openEdit();
        dialog.querySelector('textarea').value = 'Après #modif';
        Vistagram.api.mockResolvedValueOnce({ status: 'OK', post: post({ content: 'Après #modif' }) });
        byText(dialog, 'Enregistrer')!.click();
        await flush();
        expect(Vistagram.api).toHaveBeenLastCalledWith('/api/posts/5', {
            method: 'PATCH',
            body: JSON.stringify({ content: 'Après #modif', visibility: 'public' }),
        });
        expect(card.querySelector('.post-caption').textContent).toBe('Après #modif');
        expect(card.querySelector('a.post-tag').textContent).toBe('#modif');
        expect(toast().textContent).toBe('Ta publication a été modifiée.');
        expect(document.body.querySelector('dialog.small-dialog')).toBeNull();
    });

    it("garde la boîte ouverte et affiche l'erreur du serveur", async () => {
        const { dialog, card, Vistagram } = await openEdit();
        dialog.querySelector('textarea').value = '   ';
        Vistagram.api.mockRejectedValueOnce(apiError('Le contenu du post est requis.', 400));
        byText(dialog, 'Enregistrer')!.click();
        await flush();
        const error = dialog.querySelector('.form-message');
        expect(error.hidden).toBe(false);
        expect(error.textContent).toBe('Le contenu du post est requis.');
        expect(dialog.open).toBe(true);
        expect(card.querySelector('.post-caption').textContent).toBe('Avant');
    });

    it('Annuler ferme la boîte sans appeler l’API', async () => {
        const { dialog, Vistagram, document } = await openEdit();
        const calls = Vistagram.api.mock.calls.length;
        byText(dialog, 'Annuler')!.click();
        expect(document.body.querySelector('dialog.small-dialog')).toBeNull();
        expect(Vistagram.api.mock.calls.length).toBe(calls);
    });

    it('supprime après confirmation et prévient la page', async () => {
        const { VSocial, Vistagram, document, toast } = loadSocial();
        await VSocial.ready;
        const removed: unknown[] = [];
        const card = VSocial.renderPost(post(), (id: unknown) => removed.push(id));
        byLabel(card, 'Supprimer ma publication')!.click();
        const confirm = document.getElementById('confirm-delete')!;
        expect(confirm.open).toBe(true);
        Vistagram.api.mockResolvedValueOnce({ status: 'OK' });
        confirm.querySelector('[data-confirm-delete]')!.click();
        await flush();
        expect(Vistagram.api).toHaveBeenLastCalledWith('/api/posts/5', { method: 'DELETE' });
        expect(removed).toEqual([5]);
        expect(toast().textContent).toBe('Ta publication a été supprimée.');
    });
});

describe('social.js — renderPost : j’aime, commentaires, partage', () => {
    it('aime puis n’aime plus, avec le compteur du serveur', async () => {
        const { VSocial, Vistagram } = loadSocial();
        await VSocial.ready;
        const like = VSocial.renderPost(post({ likesCount: 2 })).querySelector('.post-like');
        expect(like.querySelector('.post-count').textContent).toBe('2');
        expect(like.getAttribute('aria-pressed')).toBe('false');

        Vistagram.api.mockResolvedValueOnce({ status: 'OK', like: { liked: true, likesCount: 3 } });
        like.click();
        await flush();
        expect(Vistagram.api).toHaveBeenLastCalledWith('/api/posts/5/like', { method: 'POST' });
        expect(like.getAttribute('aria-pressed')).toBe('true');
        expect(like.classList.contains('is-liked')).toBe(true);
        expect(like.querySelector('.post-count').textContent).toBe('3');

        Vistagram.api.mockResolvedValueOnce({ status: 'OK', like: { liked: false, likesCount: 2 } });
        like.click();
        await flush();
        expect(Vistagram.api).toHaveBeenLastCalledWith('/api/posts/5/like', { method: 'DELETE' });
        expect(like.getAttribute('aria-pressed')).toBe('false');
    });

    it('charge les commentaires à l’ouverture ; seuls les siens ont une corbeille', async () => {
        const { VSocial, Vistagram } = loadSocial();
        await VSocial.ready;
        const card = VSocial.renderPost(post());
        Vistagram.api.mockResolvedValueOnce({
            status: 'OK',
            comments: [
                { id: 1, content: 'Bravo', user: { id: 2, username: 'bob' } },
                { id: 2, content: 'Merci', user: me },
            ],
        });
        const toggle = card.querySelector('.post-comments-toggle');
        toggle.click();
        await flush();
        expect(Vistagram.api).toHaveBeenLastCalledWith('/api/posts/5/comments', undefined);
        expect(toggle.getAttribute('aria-expanded')).toBe('true');
        const items = card.querySelectorAll('li.comment');
        expect(items.map((li: FakeElement) => li.querySelector('.comment-text').textContent)).toEqual(['Bravo', 'Merci']);
        expect(items.map((li: FakeElement) => Boolean(li.querySelector('.comment-delete')))).toEqual([false, true]);
        expect(toggle.querySelector('.post-count').textContent).toBe('2');
    });

    it('affiche un message quand il n’y a aucun commentaire', async () => {
        const { VSocial, Vistagram } = loadSocial();
        await VSocial.ready;
        const card = VSocial.renderPost(post());
        Vistagram.api.mockResolvedValueOnce({ status: 'OK', comments: [] });
        card.querySelector('.post-comments-toggle').click();
        await flush();
        expect(card.querySelector('.comment-empty').textContent).toBe('Aucun commentaire pour l’instant.');
    });

    it('publie un commentaire sans les espaces autour', async () => {
        const { VSocial, Vistagram } = loadSocial();
        await VSocial.ready;
        const card = VSocial.renderPost(post());
        Vistagram.api.mockResolvedValueOnce({ status: 'OK', comments: [] });
        card.querySelector('.post-comments-toggle').click();
        await flush();
        card.querySelector('.comment-form').querySelector('input').value = '  Superbe  ';
        Vistagram.api.mockResolvedValueOnce({ status: 'OK', comment: { id: 9, content: 'Superbe', user: me } });
        card.querySelector('.comment-form').dispatchEvent(new FakeEvent('submit'));
        await flush();
        expect(Vistagram.api).toHaveBeenLastCalledWith('/api/posts/5/comments', { method: 'POST', body: JSON.stringify({ content: 'Superbe' }) });
        expect(card.querySelectorAll('li.comment')).toHaveLength(1);
        expect(card.querySelector('.comment-empty')).toBeNull();
        expect(card.querySelector('.comment-form').querySelector('input').value).toBe('');
    });

    it('copie le lien de la publication', async () => {
        const { VSocial, navigator, toast } = loadSocial();
        await VSocial.ready;
        VSocial.renderPost(post()).querySelector('.post-share').click();
        await flush();
        expect(navigator.clipboard.writeText).toHaveBeenCalledWith('http://localhost:3000/feed.html?post=5');
        expect(toast().textContent).toBe('Lien copié. La visibilité de la publication reste inchangée.');
    });

    it("n'appelle pas l'API en mode démo", async () => {
        const { VSocial, Vistagram, toast } = loadSocial({ demo: true });
        await VSocial.ready;
        const card = VSocial.renderPost(post({ author: { id: 12, username: 'alex.moments' } }));
        card.querySelector('.post-like').click();
        expect(toast().textContent).toBe('Aperçu : connecte-toi pour aimer une publication.');
        card.querySelector('.post-comments-toggle').click();
        expect(toast().textContent).toBe('Aperçu : connecte-toi pour lire et écrire des commentaires.');
        expect(Vistagram.api).not.toHaveBeenCalled();
    });
});

describe('social.js — page du fil', () => {
    it('feed.html contient les éléments dont social.js a besoin', () => {
        const html = readPublic('feed.html');
        for (const id of ['app-loading', 'social-content', 'app-error', 'app-error-text', 'toast', 'confirm-delete', 'share-dialog']) {
            expect(html, id).toContain(`id="${id}"`);
        }
        for (const attr of ['data-reload', 'data-confirm-delete', 'data-cancel-delete']) expect(html, attr).toContain(attr);
    });
});
