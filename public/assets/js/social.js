'use strict';

/** Shared authenticated layout and safe rendering for the social pages. */
const VSocial = (() => {
  const demo = new URLSearchParams(location.search).get('demo') === '1';
  let currentUser;
  let redirectingToLogin = false;
  let toastTimer;
  const sampleUser = { id: 12, username: 'alex.moments', email: 'alex@example.com', bio: 'Des photos, des escapades et les petits détails qui changent tout.', role: 'USER', createdAt: '2026-09-01T12:00:00Z' };
  const samplePosts = [
    { id: 103, author: { id: 12, username: 'alex.moments' }, content: 'Ralentir un peu. Regarder autour. Et garder ce moment.\n#grandair #lespetiteschoses', mediaUrl: 'assets/images/alpine-sunset.png', visibility: 'PUBLIC', createdAt: '2026-09-16T07:02:00Z' },
    { id: 102, author: { id: 24, username: 'lea.explore' }, content: 'Le même paysage, un autre regard. #photographie', mediaUrl: 'assets/images/alpine-sunset.png', visibility: 'PUBLIC', createdAt: '2026-09-15T18:30:00Z', demoFilter: 'grayscale(1)' },
    { id: 101, author: { id: 12, username: 'alex.moments' }, content: 'Un petit air de souvenir. #vintage', mediaUrl: 'assets/images/alpine-sunset.png', visibility: 'FRIENDS', createdAt: '2026-09-15T16:10:00Z', demoFilter: 'sepia(1)' },
  ];
  function link(file) {
    const url = new URL(file, location.href);
    if (demo) url.searchParams.set('demo', '1');
    return url.href;
  }
  document.querySelectorAll('[data-social-link]').forEach(a => { a.href = link(a.getAttribute('href')); });
  document.querySelectorAll('[data-nav]').forEach(a => {
    if (a.dataset.nav === document.body.dataset.page) a.setAttribute('aria-current', 'page');
  });
  if (demo) document.getElementById('social-demo').hidden = false;

  function text(tag, value, className = '') {
    const el = document.createElement(tag);
    el.textContent = value;
    if (className) el.className = className;
    return el;
  }
  function button(label, iconName, className = 'icon-button') {
    const el = document.createElement('button');
    el.type = 'button';
    el.className = className;
    el.innerHTML = Vistagram.icon(iconName);
    el.setAttribute('aria-label', label);
    el.title = label;
    return el;
  }
  function safeMedia(value) {
    if (typeof value !== 'string' || !value) return '';
    try {
      const url = new URL(value, new URL('.', location.href));
      if (url.origin !== location.origin || !['http:', 'https:', 'file:'].includes(url.protocol)) return '';
      const allowed = url.pathname.includes('/uploads/') || (demo && url.pathname.includes('/assets/images/'));
      return allowed ? url.href : '';
    } catch { return ''; }
  }
  function avatar(user, className = 'avatar') {
    const el = text('span', Array.from(user.username || 'V')[0].toLocaleUpperCase('fr'), className);
    el.setAttribute('aria-hidden', 'true');
    const url = safeMedia(user.avatar);
    if (url) {
      const img = document.createElement('img');
      img.src = url;
      img.alt = '';
      img.addEventListener('error', () => img.remove(), { once: true });
      el.append(img);
    }
    return el;
  }
  function renderIdentity(user) {
    currentUser = user;
    document.querySelectorAll('[data-username]').forEach(el => { el.textContent = user.username; });
    document.querySelectorAll('[data-handle]').forEach(el => { el.textContent = '@' + user.username; });
    document.querySelectorAll('[data-user-avatar]').forEach(el => { el.replaceChildren(avatar(user, el.dataset.userAvatar || 'avatar')); });
  }
  function toast(message) {
    const el = document.getElementById('toast');
    el.textContent = message;
    el.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { el.hidden = true; }, 6000);
  }
  async function request(path, options) {
    try { return await Vistagram.api(path, options); }
    catch (error) {
      if (error.status === 401 && !redirectingToLogin) { redirectingToLogin = true; location.replace('login.html'); }
      throw error;
    }
  }
  async function getPosts() {
    if (demo) return [...samplePosts];
    const result = await request('/api/posts');
    if (!Array.isArray(result.posts)) throw new Error('Les publications ne sont pas disponibles.');
    return result.posts;
  }
  function mediaElement(post) {
    const url = safeMedia(post.mediaUrl);
    if (!url) return null;
    const isVideo = /\.(mp4|webm|mov|mkv)$/i.test(new URL(url).pathname);
    const el = document.createElement(isVideo ? 'video' : 'img');
    el.src = url;
    el.className = 'post-media';
    if (isVideo) { el.controls = true; el.preload = 'metadata'; el.playsInline = true; }
    else { el.alt = 'Publication de ' + post.author.username; el.loading = 'lazy'; }
    if (demo && post.demoFilter) el.style.filter = post.demoFilter;
    el.addEventListener('error', () => {
      el.replaceWith(text('p', isVideo ? 'Cette vidéo ne peut pas être lue dans ce navigateur.' : 'Ce média est momentanément indisponible.', 'media-unavailable'));
    }, { once: true });
    return el;
  }
  const confirmDialog = document.getElementById('confirm-delete');
  let confirming = false;
  async function deletePost(post, callback) {
    if (confirming) return;
    confirming = true;
    confirmDialog.showModal();
    const yes = confirmDialog.querySelector('[data-confirm-delete]');
    const no = confirmDialog.querySelector('[data-cancel-delete]');
    const errorEl = confirmDialog.querySelector('.form-message');
    errorEl.hidden = true;
    const finish = () => {
      confirming = false;
      yes.removeEventListener('click', remove);
      no.removeEventListener('click', cancel);
      confirmDialog.removeEventListener('cancel', onEscape);
    };
    const cancel = () => confirmDialog.close();
    const remove = async () => {
      Vistagram.busy(yes, true, 'Suppression…');
      no.disabled = true;
      try {
        if (demo) { toast('Aperçu : aucune publication réelle n’a été supprimée.'); }
        else await request('/api/posts/' + encodeURIComponent(post.id), { method: 'DELETE' });
        confirmDialog.close();
        if (!demo) { callback?.(post.id); toast('Ta publication a été supprimée.'); }
      } catch (error) { Vistagram.message(errorEl, error.message); }
      finally { no.disabled = false; Vistagram.busy(yes, false); }
    };
    const onEscape = e => { if (yes.disabled) e.preventDefault(); };
    confirmDialog.addEventListener('cancel', onEscape);
    confirmDialog.addEventListener('close', finish, { once: true });
    yes.addEventListener('click', remove);
    no.addEventListener('click', cancel);
  }

  function renderPost(post, onDelete) {
    const article = document.createElement('article');
    article.className = 'post-card';
    article.dataset.postId = post.id;
    const header = document.createElement('header');
    header.className = 'post-heading';
    header.append(avatar(post.author));
    const author = document.createElement('div');
    author.className = 'post-author';
    author.append(text('strong', post.author.username));
    const date = new Date(post.createdAt);
    const time = text('time', Number.isNaN(date.getTime()) ? '' : new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).format(date));
    if (!Number.isNaN(date.getTime())) time.dateTime = date.toISOString();
    author.append(time);
    header.append(author, text('span', post.visibility === 'FRIENDS' ? 'Amis' : 'Public', 'pill'));
    if (post.author.id === currentUser.id) {
      // Même style compact que la corbeille (classe post-delete) : le CSS ne fait pas partie de la vague 1.
      const edit = button('Modifier ma publication', 'edit', 'post-edit post-delete icon-button');
      edit.addEventListener('click', () => openEditBox());
      const remove = button('Supprimer ma publication', 'trash', 'post-delete icon-button');
      remove.addEventListener('click', () => deletePost(post, onDelete));
      header.append(edit, remove);
    } else {
      // Le clic est géré par reporting.js grâce aux attributs data-report-*.
      const report = button('Signaler cette publication', 'shield', 'post-report post-delete icon-button');
      report.dataset.reportType = 'POST';
      report.dataset.reportId = post.id;
      header.append(report);
    }
    // Petite boîte de saisie pour modifier le texte de la publication.
    function openEditBox() {
      const dialog = document.createElement('dialog');
      dialog.className = 'small-dialog';
      dialog.setAttribute('aria-label', 'Modifier ma publication');
      const field = document.createElement('div');
      field.className = 'field';
      const input = document.createElement('textarea');
      input.maxLength = 2000;
      input.required = true;
      input.value = post.content;
      input.setAttribute('aria-label', 'Texte de la publication');
      field.append(input);
      const errorEl = text('p', '', 'form-message');
      errorEl.setAttribute('role', 'status');
      errorEl.tabIndex = -1;
      errorEl.hidden = true;
      const cancel = text('button', 'Annuler', 'button button-secondary');
      cancel.type = 'button';
      const save = text('button', 'Enregistrer', 'button button-primary');
      save.type = 'button';
      const actions = document.createElement('div');
      actions.className = 'dialog-actions';
      actions.append(cancel, save);
      dialog.append(text('h2', 'Modifier ce moment'), field, errorEl, actions);
      cancel.addEventListener('click', () => dialog.close());
      dialog.addEventListener('cancel', e => { if (save.disabled) e.preventDefault(); });
      dialog.addEventListener('close', () => dialog.remove(), { once: true });
      save.addEventListener('click', async () => {
        Vistagram.busy(save, true, 'Enregistrement…');
        cancel.disabled = true;
        try {
          if (demo) toast('Aperçu : aucune publication réelle n’a été modifiée.');
          else {
            // La route exige la visibilité (mêmes règles que la création) : on renvoie l'actuelle.
            const result = await request('/api/posts/' + encodeURIComponent(post.id), {
              method: 'PATCH',
              body: JSON.stringify({ content: input.value, visibility: post.visibility.toLowerCase() }),
            });
            post.content = result.post.content;
            showCaption();
            toast('Ta publication a été modifiée.');
          }
          dialog.close();
        } catch (error) { Vistagram.message(errorEl, error.message); }
        finally { cancel.disabled = false; Vistagram.busy(save, false); }
      });
      document.body.append(dialog);
      dialog.showModal();
      input.focus();
    }
    article.append(header);
    const media = mediaElement(post);
    if (media) article.append(media);
    const content = document.createElement('div');
    content.className = 'post-content';
    const caption = text('p', '', 'post-caption');
    // Les #mots deviennent des liens vers le fil filtré (mêmes règles que hashtags.rules.ts).
    const showCaption = () => {
      caption.replaceChildren();
      let end = 0;
      for (const match of post.content.matchAll(/(?<![\p{L}\p{N}_&])#([\p{L}\p{N}_]{1,50})(?![\p{L}\p{N}_])/gu)) {
        const tag = text('a', match[0], 'post-tag');
        tag.href = link('feed.html?tag=' + encodeURIComponent(match[1].normalize('NFC').toLowerCase()));
        caption.append(post.content.slice(end, match.index), tag);
        end = match.index + match[0].length;
      }
      caption.append(post.content.slice(end));
    };
    showCaption();
    content.append(caption);
    const actions = document.createElement('div');
    actions.className = 'post-actions';
    // J'aime : like / unlike avec compteur (routes POST et DELETE /api/posts/:id/like).
    let liked = post.likedByMe === true;
    let likesCount = Number.isInteger(post.likesCount) ? post.likesCount : 0;
    const like = button('J’aime', 'heart', 'post-action post-like');
    const likeCount = text('span', '', 'post-count');
    like.append(likeCount);
    const showLike = () => {
      like.classList.toggle('is-liked', liked);
      like.setAttribute('aria-pressed', String(liked));
      const label = (liked ? 'Je n’aime plus' : 'J’aime') + ' · ' + likesCount + ' j’aime';
      like.setAttribute('aria-label', label);
      like.title = label;
      likeCount.textContent = String(likesCount);
    };
    showLike();
    like.addEventListener('click', async () => {
      if (demo) { toast('Aperçu : connecte-toi pour aimer une publication.'); return; }
      like.disabled = true;
      try {
        const result = await request('/api/posts/' + encodeURIComponent(post.id) + '/like', { method: liked ? 'DELETE' : 'POST' });
        liked = result.like.liked;
        likesCount = result.like.likesCount;
        showLike();
      } catch (error) { toast(error.message); }
      finally { like.disabled = false; }
    });
    // Commentaires : afficher, ajouter, supprimer les siens.
    let commentsCount = Number.isInteger(post.commentsCount) ? post.commentsCount : 0;
    const toggleComments = button('Commentaires', 'chat', 'post-action post-comments-toggle');
    const commentCount = text('span', '', 'post-count');
    toggleComments.append(commentCount);
    toggleComments.setAttribute('aria-expanded', 'false');
    const showCommentCount = () => {
      const label = 'Commentaires · ' + commentsCount;
      toggleComments.setAttribute('aria-label', label);
      toggleComments.title = label;
      commentCount.textContent = String(commentsCount);
    };
    showCommentCount();
    actions.append(like, toggleComments);
    const commentsSection = document.createElement('section');
    commentsSection.className = 'post-comments';
    commentsSection.setAttribute('aria-label', 'Commentaires');
    commentsSection.hidden = true;
    const commentsList = document.createElement('ul');
    commentsList.className = 'comment-list';
    const commentsError = text('p', '', 'form-message');
    commentsError.setAttribute('role', 'status');
    commentsError.tabIndex = -1;
    commentsError.hidden = true;
    const commentForm = document.createElement('form');
    commentForm.className = 'comment-form';
    const commentInput = document.createElement('input');
    commentInput.type = 'text';
    commentInput.maxLength = 2000;
    commentInput.required = true;
    commentInput.placeholder = 'Ajouter un commentaire…';
    commentInput.setAttribute('aria-label', 'Ajouter un commentaire');
    const commentSend = text('button', 'Publier', 'button button-primary comment-send');
    commentSend.type = 'submit';
    commentForm.append(commentInput, commentSend);
    commentsSection.append(commentsList, commentsError, commentForm);
    const commentsUrl = '/api/posts/' + encodeURIComponent(post.id) + '/comments';
    const renderComment = comment => {
      const item = document.createElement('li');
      item.className = 'comment';
      const writer = comment.user && typeof comment.user.username === 'string' ? comment.user : { id: comment.userId, username: 'Compte supprimé' };
      item.append(text('strong', writer.username, 'comment-author'), text('span', comment.content, 'comment-text'));
      if (currentUser && writer.id === currentUser.id) {
        const remove = button('Supprimer mon commentaire', 'trash', 'comment-delete icon-button');
        remove.addEventListener('click', async () => {
          remove.disabled = true;
          try {
            await request(commentsUrl + '/' + encodeURIComponent(comment.id), { method: 'DELETE' });
            item.remove();
            commentsCount = Math.max(0, commentsCount - 1);
            showCommentCount();
            if (!commentsList.children.length) commentsList.append(text('li', 'Aucun commentaire pour l’instant.', 'comment-empty'));
          } catch (error) { remove.disabled = false; Vistagram.message(commentsError, error.message); }
        });
        item.append(remove);
      }
      return item;
    };
    let commentsLoaded = false;
    const loadComments = async () => {
      commentsList.replaceChildren(text('li', 'Chargement des commentaires…', 'comment-empty'));
      try {
        const result = await request(commentsUrl);
        const comments = Array.isArray(result.comments) ? result.comments : [];
        commentsList.replaceChildren(...comments.map(renderComment));
        if (!comments.length) commentsList.append(text('li', 'Aucun commentaire pour l’instant.', 'comment-empty'));
        commentsCount = comments.length;
        showCommentCount();
        commentsLoaded = true;
      } catch (error) { commentsList.replaceChildren(); Vistagram.message(commentsError, error.message); }
    };
    toggleComments.addEventListener('click', () => {
      if (demo) { toast('Aperçu : connecte-toi pour lire et écrire des commentaires.'); return; }
      commentsSection.hidden = !commentsSection.hidden;
      toggleComments.setAttribute('aria-expanded', String(!commentsSection.hidden));
      if (!commentsSection.hidden && !commentsLoaded) loadComments();
      if (!commentsSection.hidden) commentInput.focus();
    });
    commentForm.addEventListener('submit', async event => {
      event.preventDefault();
      const value = commentInput.value.trim();
      if (!value) { commentInput.focus(); return; }
      commentsError.hidden = true;
      Vistagram.busy(commentSend, true, 'Envoi…');
      try {
        const result = await request(commentsUrl, { method: 'POST', body: JSON.stringify({ content: value }) });
        commentsList.querySelector('.comment-empty')?.remove();
        commentsList.append(renderComment(result.comment));
        commentsCount += 1;
        showCommentCount();
        commentInput.value = '';
      } catch (error) { Vistagram.message(commentsError, error.message); }
      finally { Vistagram.busy(commentSend, false); }
    });
    const share = button('Copier le lien de la publication', 'arrow', 'post-action post-share');
    share.addEventListener('click', async () => {
      const url = link('feed.html?post=' + encodeURIComponent(post.id));
      try { await navigator.clipboard.writeText(url); toast('Lien copié. La visibilité de la publication reste inchangée.'); }
      catch {
        const dialog = document.getElementById('share-dialog');
        dialog.querySelector('input').value = url;
        dialog.showModal();
        dialog.querySelector('input').select();
      }
    });
    actions.append(share);
    content.append(actions, commentsSection);
    article.append(content);
    return article;
  }

  async function loadUser() {
    const loading = document.getElementById('app-loading');
    try {
      if (location.protocol === 'file:' && !demo) {
        throw new Error('Lance Vistagram avec LANCER-VISTAGRAM.command pour retrouver ton compte et tes publications.');
      }
      const user = demo ? { ...sampleUser } : (await request('/api/auth/me')).user;
      if (!user || typeof user.username !== 'string') throw new Error('Ton profil ne peut pas être chargé.');
      renderIdentity(user);
      document.getElementById('social-content').hidden = false;
      return user;
    } catch (error) {
      document.getElementById('app-error-text').textContent = error.message;
      document.getElementById('app-error').hidden = false;
      return null;
    } finally { loading.hidden = true; }
  }
  document.querySelector('[data-reload]').addEventListener('click', () => location.reload());
  document.querySelectorAll('[data-close-dialog]').forEach(button => button.addEventListener('click', () => button.closest('dialog').close()));
  const ready = loadUser();
  return { demo, ready, get user() { return currentUser; }, renderIdentity, request, getPosts, text, avatar, button, safeMedia, mediaElement, renderPost, link, toast, deletePost };
})();
