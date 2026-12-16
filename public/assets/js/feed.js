'use strict';
(async () => {
  const user = await VSocial.ready;
  if (!user) return;
  const params = new URLSearchParams(location.search);
  const explore = params.get('view') === 'explore';
  const singleId = params.get('post');
  const tag = singleId ? '' : (params.get('tag') || '').trim().replace(/^#/, '').normalize('NFC').toLowerCase();
  const postsEl = document.getElementById('feed-posts');
  const errorEl = document.getElementById('feed-error');
  const loading = document.getElementById('feed-loading');
  const empty = document.getElementById('feed-empty');
  const search = document.getElementById('feed-search');
  const refresh = document.getElementById('refresh-feed');
  let posts = [];
  let friendIds = [];
  let tab = 'all';
  let limit = 15;
  let pending = false;
  let friendsUnavailable = false;
  if (explore) {
    document.querySelector('[data-nav="feed"]').removeAttribute('aria-current');
    document.querySelector('[data-nav="explore"]').setAttribute('aria-current', 'page');
    document.getElementById('page-name').textContent = 'Explorer';
    document.getElementById('feed-heading').textContent = 'D’autres regards.';
    postsEl.classList.add('explore-grid');
  }
  if (tag) {
    document.getElementById('feed-heading').textContent = '#' + tag;
    document.getElementById('clear-tag').hidden = false;
  }
  if (singleId) {
    document.getElementById('feed-heading').textContent = 'Un moment partagé.';
    document.querySelector('.feed-toolbar').hidden = true;
    document.querySelector('.stories-strip').hidden = true;
  }
  if (params.has('published')) {
    VSocial.toast('Ton moment est publié.');
    params.delete('published');
    history.replaceState(null, '', location.pathname + (params.size ? '?' + params : ''));
  }
  /** Hashtags d'un texte, en minuscules et sans « # » (mêmes règles que hashtags.rules.ts). */
  function tagsOf(content) {
    return [...content.matchAll(/(?<![\p{L}\p{N}_&])#([\p{L}\p{N}_]{1,50})(?![\p{L}\p{N}_])/gu)].map(match => match[1].normalize('NFC').toLowerCase());
  }
  function remove(id) { posts = posts.filter(post => post.id !== id); render(); }
  function render() {
    const query = search.value.trim().toLocaleLowerCase('fr');
    const filtered = posts.filter(post => (!tag || tagsOf(post.content).includes(tag)) && (tab !== 'friends' || friendIds.includes(post.author.id)) && (!query || `${post.author.username} ${post.content}`.toLocaleLowerCase('fr').includes(query)));
    postsEl.replaceChildren();
    for (const post of filtered.slice(0, limit)) {
      if (!explore) postsEl.append(VSocial.renderPost(post, remove));
      else {
        const a = document.createElement('a');
        a.className = 'explore-tile';
        a.href = VSocial.link('feed.html?post=' + post.id);
        a.setAttribute('aria-label', 'Voir la publication de ' + post.author.username);
        const media = VSocial.mediaElement(post);
        if (media) {
          if (media.tagName === 'VIDEO') { media.controls = false; media.muted = true; }
          a.append(media);
        } else a.append(VSocial.text('span', post.content.slice(0, 160), 'text-tile'));
        a.append(VSocial.text('span', '@' + post.author.username));
        postsEl.append(a);
      }
    }
    empty.hidden = filtered.length > 0 || (tab === 'friends' && friendsUnavailable);
    document.getElementById('empty-heading').textContent = query || tag ? 'Aucun moment trouvé.' : tab === 'friends' ? 'Ton cercle prend forme.' : 'Le premier moment t’appartient.';
    document.getElementById('empty-copy').textContent = query ? 'Essaie un autre mot, pseudo ou hashtag.' : tag ? 'Aucune publication visible ne porte ce hashtag.' : tab === 'friends' ? 'Les publications de tes amis apparaîtront ici.' : 'Ton fil attend sa première histoire. Partage une photo, une vidéo ou quelques mots.';
    document.getElementById('visible-count').textContent = posts.length;
    document.getElementById('load-more').hidden = filtered.length <= limit;
  }
  /** Bloc « Tendances » : hashtags les plus utilisés sur 7 jours. */
  async function trends() {
    let hashtags = [];
    if (VSocial.demo) hashtags = [...new Set(posts.flatMap(post => tagsOf(post.content)))].map(name => ({ name, postCount: 1 }));
    else {
      // Le fil reste utilisable si les tendances ne répondent pas : le bloc est alors masqué.
      try { hashtags = (await VSocial.request('/api/hashtags/trending?days=7&limit=8')).hashtags; } catch { /* Bloc facultatif. */ }
    }
    document.getElementById('hashtag-section').hidden = !hashtags.length;
    document.getElementById('feed-hashtags').replaceChildren(...hashtags.map(({ name, postCount }) => {
      const item = document.createElement('li');
      const a = VSocial.text('a', '#' + name);
      a.href = VSocial.link('feed.html?tag=' + encodeURIComponent(name));
      if (name === tag) a.setAttribute('aria-current', 'true');
      item.append(a, VSocial.text('small', postCount + (postCount > 1 ? ' publications' : ' publication')));
      return item;
    }));
  }
  async function load() {
    if (pending) return;
    pending = true;
    refresh.disabled = true;
    loading.hidden = false;
    errorEl.hidden = true;
    empty.hidden = true;
    try {
      if (singleId && !VSocial.demo) {
        const result = await VSocial.request('/api/posts/' + encodeURIComponent(singleId));
        if (!result.post) throw new Error('Cette publication n’est pas disponible.');
        posts = [result.post];
      } else {
        posts = await VSocial.getPosts();
        if (singleId) posts = posts.filter(post => String(post.id) === singleId);
      }
      if (VSocial.demo) friendIds = [24];
      else {
        try {
          const result = await VSocial.request('/api/friends');
          friendIds = result.friends.map(friend => friend.id);
          friendsUnavailable = false;
        } catch { friendsUnavailable = true; }
      }
      trends();
      render();
      if (tab === 'friends' && friendsUnavailable) Vistagram.message(errorEl, 'La liste de tes amis n’a pas pu être chargée. Réessaie avec le bouton Actualiser.');
    } catch (error) {
      postsEl.replaceChildren();
      Vistagram.message(errorEl, error.status === 403 ? 'Cette publication est réservée aux amis de son auteur.' : error.status === 404 ? 'Cette publication a été supprimée ou n’existe pas.' : error.message);
    } finally { loading.hidden = true; refresh.disabled = false; pending = false; }
  }
  document.querySelectorAll('[data-feed-tab]').forEach(button => button.addEventListener('click', () => {
    tab = button.dataset.feedTab;
    limit = 15;
    document.querySelectorAll('[data-feed-tab]').forEach(b => b.setAttribute('aria-pressed', String(b === button)));
    errorEl.hidden = true;
    if (tab === 'friends' && friendsUnavailable) Vistagram.message(errorEl, 'La liste de tes amis est indisponible. Actualise le fil pour réessayer.');
    render();
  }));
  search.addEventListener('input', () => { limit = 15; render(); });
  refresh.addEventListener('click', load);
  document.getElementById('load-more').addEventListener('click', () => { limit += 15; render(); });
  await load();
})();
