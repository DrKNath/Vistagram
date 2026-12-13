'use strict';
(async () => {
  const user = await VSocial.ready;
  if (!user) return;
  const params = new URLSearchParams(location.search);
  const explore = params.get('view') === 'explore';
  const singleId = params.get('post');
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
  function remove(id) { posts = posts.filter(post => post.id !== id); render(); }
  function render() {
    const query = search.value.trim().toLocaleLowerCase('fr');
    const filtered = posts.filter(post => (tab !== 'friends' || friendIds.includes(post.author.id)) && (!query || `${post.author.username} ${post.content}`.toLocaleLowerCase('fr').includes(query)));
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
    document.getElementById('empty-heading').textContent = query ? 'Aucun moment trouvé.' : tab === 'friends' ? 'Ton cercle prend forme.' : 'Le premier moment t’appartient.';
    document.getElementById('empty-copy').textContent = query ? 'Essaie un autre mot, pseudo ou hashtag.' : tab === 'friends' ? 'Les publications de tes amis apparaîtront ici.' : 'Ton fil attend sa première histoire. Partage une photo, une vidéo ou quelques mots.';
    document.getElementById('visible-count').textContent = posts.length;
    document.getElementById('load-more').hidden = filtered.length <= limit;
  }
  function hashtags() {
    const tags = [...new Set(posts.flatMap(post => post.content.match(/#[\p{L}\p{N}_]+/gu) || []))].slice(0, 8);
    const container = document.getElementById('feed-hashtags');
    container.replaceChildren();
    document.getElementById('hashtag-section').hidden = !tags.length;
    for (const tag of tags) {
      const button = VSocial.text('button', tag);
      button.type = 'button';
      button.addEventListener('click', () => { search.value = tag; limit = 15; render(); search.focus(); });
      container.append(button);
    }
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
      hashtags();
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
