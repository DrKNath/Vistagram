'use strict';
(async () => {
  if (!await VSocial.ready) return;
  const isFriendsPage = document.body.dataset.page === 'friends';
  const tabs = [...document.querySelectorAll('[data-connection-tab]')];
  const errorBox = document.getElementById('connections-error');
  const message = document.getElementById('connection-action-message');
  const loading = document.getElementById('connections-loading');
  let friends = [];
  let blocked = [];
  let requests = { incoming: [], outgoing: [] };
  let searchUsers = [];
  let initialised = false;
  let actionPending = false;
  let searchGeneration = 0;
  let loadingAll;
  const { text, avatar } = VSocial;

  function showError(error) {
    errorBox.hidden = false;
    errorBox.querySelector('p').textContent = error.message || 'Impossible de charger tes connexions.';
  }
  function selectTab(name, focus = false) {
    if (!tabs.some(t => t.dataset.connectionTab === name)) return;
    tabs.forEach(tab => {
      const selected = tab.dataset.connectionTab === name;
      tab.setAttribute('aria-selected', String(selected));
      tab.tabIndex = selected ? 0 : -1;
      document.getElementById(tab.getAttribute('aria-controls')).hidden = !selected;
      if (focus && selected) tab.focus();
    });
    const url = new URL(location.href);
    url.searchParams.set('tab', name);
    history.replaceState(null, '', url);
  }
  tabs.forEach((tab, index) => {
    tab.addEventListener('click', () => selectTab(tab.dataset.connectionTab));
    tab.addEventListener('keydown', event => {
      if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
      event.preventDefault();
      const next = event.key === 'Home' ? 0 : event.key === 'End' ? tabs.length - 1 : (index + (event.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length;
      selectTab(tabs[next].dataset.connectionTab, true);
    });
  });
  selectTab(new URLSearchParams(location.search).get('tab'));
  document.querySelectorAll('[data-open-discover]').forEach(button => button.addEventListener('click', () => {
    selectTab('discover');
    document.getElementById('user-search').focus();
  }));

  function empty(container, title, description, icon = 'users', discover = false) {
    const el = text('div', '', 'connection-empty');
    const symbol = text('span', ''); symbol.innerHTML = Vistagram.icon(icon);
    el.append(symbol, text('h3', title), text('p', description));
    if (discover) {
      const a = text('a', 'Trouver des amis', 'button button-primary button-small');
      a.href = VSocial.link('friends.html?tab=discover');
      el.append(a);
    }
    container.append(el);
  }
  function actionButton(label, action, user, requestId, primary = false) {
    const button = text('button', label, 'button button-small ' + (primary ? 'button-primary' : 'button-secondary'));
    button.type = 'button';
    button.dataset.friendAction = action;
    button.dataset.userId = user.id;
    button.disabled = actionPending || !action;
    button.setAttribute('aria-label', label + ' · ' + user.username);
    if (action) button.addEventListener('click', () => act(action, user, requestId));
    return button;
  }
  function row(user, description, date) {
    const el = text('article', '', 'person-row');
    el.dataset.userId = user.id;
    const details = text('div', '', 'person-details');
    details.append(text('h3', user.username), text('p', description));
    if (date) {
      const parsed = new Date(date);
      if (!Number.isNaN(parsed.getTime())) {
        const time = text('time', new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).format(parsed));
        time.dateTime = parsed.toISOString(); details.append(time);
      }
    }
    const actions = text('div', '', 'person-actions');
    el.append(avatar(user), details, actions);
    return { el, actions };
  }
  function renderFriends() {
    const list = document.getElementById('friends-list');
    if (!list || !initialised) return;
    list.replaceChildren();
    const q = document.getElementById('friend-search').value.trim().toLocaleLowerCase('fr');
    const visible = friends.filter(user => user.username.toLocaleLowerCase('fr').includes(q));
    if (!visible.length) {
      empty(list, q ? 'Aucun ami trouvé.' : 'Ton cercle commence ici.', q ? 'Essaie un autre pseudo.' : 'Retrouve un compte et envoie ta première demande.', 'users', !q);
      return;
    }
    for (const user of visible) {
      const card = text('article', '', 'friend-card'); card.dataset.userId = user.id;
      const top = text('div', '', 'friend-card-top');
      const tag = text('span', '', 'pill'); tag.innerHTML = Vistagram.icon('check'); tag.append(document.createTextNode('Amis'));
      top.append(avatar(user), tag);
      card.append(top, text('h3', user.username), text('p', 'Vous êtes amis sur Vistagram.'), actionButton('Retirer de mes amis', 'remove', user));
      list.append(card);
    }
  }
  function renderRequests() {
    document.querySelectorAll('[data-incoming-count]').forEach(el => { el.textContent = requests.incoming.length; });
    document.querySelectorAll('[data-outgoing-count]').forEach(el => { el.textContent = requests.outgoing.length; });
    for (const [key, id] of [['incoming', 'incoming-list'], ['outgoing', 'outgoing-list']]) {
      const list = document.getElementById(id);
      if (!list || !initialised) continue;
      list.replaceChildren();
      if (!requests[key].length) {
        empty(list, key === 'incoming' ? 'Tu es à jour.' : 'Aucune demande en attente.', key === 'incoming' ? 'Tes prochaines demandes d’amis apparaîtront ici.' : 'Les demandes que tu envoies se retrouvent ici.', key === 'incoming' ? 'bell' : 'clock');
        continue;
      }
      for (const request of requests[key]) {
        const item = row(request.user, key === 'incoming' ? 'Souhaite rejoindre ton cercle.' : 'Ta demande attend une réponse.', request.createdAt);
        if (key === 'incoming') item.actions.append(actionButton('Accepter', 'accept', request.user, request.friendshipId, true), actionButton('Refuser', 'reject', request.user, request.friendshipId));
        else item.actions.append(actionButton('Annuler la demande', 'cancel', request.user, request.friendshipId));
        list.append(item.el);
      }
    }
    const preview = document.getElementById('request-summary');
    if (preview) {
      const n = requests.incoming.length;
      preview.textContent = n ? `${n} personne${n > 1 ? 's souhaitent' : ' souhaite'} rejoindre ton cercle.` : 'Aucune demande reçue pour le moment.';
      const avatars = document.getElementById('request-avatars');
      avatars.replaceChildren(...requests.incoming.slice(0, 4).map(r => avatar(r.user)));
    }
  }
  function renderSearch() {
    const list = document.getElementById('user-results'); if (!list) return;
    list.replaceChildren();
    for (const user of searchUsers) {
      const incoming = requests.incoming.find(r => r.user.id === user.id);
      const outgoing = requests.outgoing.find(r => r.user.id === user.id);
      const friend = friends.some(f => f.id === user.id);
      const isBlocked = blocked.some(f => f.id === user.id);
      const description = friend ? 'Déjà dans ton cercle.' : incoming ? 'T’a envoyé une demande.' : outgoing ? 'Demande envoyée, en attente.' : isBlocked ? 'Tu as bloqué ce compte.' : '@' + user.username;
      const item = row(user, description);
      if (friend) item.actions.append(actionButton('Déjà amis', '', user));
      else if (isBlocked) item.actions.append(actionButton('Compte bloqué', '', user));
      else if (incoming) item.actions.append(actionButton('Accepter', 'accept', user, incoming.friendshipId, true), actionButton('Refuser', 'reject', user, incoming.friendshipId));
      else if (outgoing) item.actions.append(actionButton('Annuler la demande', 'cancel', user, outgoing.friendshipId));
      else item.actions.append(actionButton('Ajouter', 'send', user, undefined, true));
      list.append(item.el);
    }
  }
  function render() {
    document.querySelectorAll('[data-friends-count]').forEach(el => { el.textContent = friends.length; });
    renderFriends(); renderRequests(); renderSearch();
  }
  function loadAll() {
    if (loadingAll) return loadingAll;
    loadingAll = (async () => {
      loading.hidden = false;
      errorBox.hidden = true;
      try {
        const result = await Promise.all([
          VSocial.demo ? Promise.resolve({ friends: VConnections.demoFriends }) : VSocial.request('/api/friends'),
          VConnections.refresh(),
          isFriendsPage && !VSocial.demo ? VSocial.request('/api/friends/blocked') : Promise.resolve({ blocked: [] }),
        ]);
        if (!Array.isArray(result[0].friends) || !result[1] || !Array.isArray(result[2].blocked)) throw new Error('Les connexions ne peuvent pas être chargées.');
        friends = result[0].friends; requests = result[1]; blocked = result[2].blocked;
        initialised = true; render();
        return true;
      } catch (error) { showError(error); return false; }
      finally { loading.hidden = true; }
    })().finally(() => { loadingAll = null; });
    return loadingAll;
  }
  window.addEventListener('vistagram:requests', event => {
    requests = event.detail;
    if (!initialised || actionPending || loadingAll) return;
    renderRequests(); renderSearch();
    // Accepted outgoing requests also update the friends list on the next refresh.
    if (!VSocial.demo) VSocial.request('/api/friends').then(data => {
      if (Array.isArray(data.friends)) { friends = data.friends; render(); }
    }).catch(showError);
  });
  document.querySelectorAll('[data-reload-connections]').forEach(button => button.addEventListener('click', () => { if (!actionPending) loadAll(); }));
  document.getElementById('friend-search')?.addEventListener('input', renderFriends);

  function confirmRemoval(user) {
    const dialog = document.getElementById('remove-friend-dialog');
    dialog.querySelector('#remove-friend-description').textContent = `Tu ne seras plus ami avec ${user.username}. Vous pourrez vous envoyer une nouvelle demande plus tard.`;
    return new Promise(resolve => {
      const yes = dialog.querySelector('[data-remove-friend]');
      const no = dialog.querySelector('[data-keep-friend]');
      const accept = () => dialog.close('remove');
      const cancel = () => dialog.close('cancel');
      const done = () => { yes.removeEventListener('click', accept); no.removeEventListener('click', cancel); resolve(dialog.returnValue === 'remove'); };
      dialog.returnValue = '';
      yes.addEventListener('click', accept); no.addEventListener('click', cancel);
      dialog.addEventListener('close', done, { once: true });
      dialog.showModal();
      no.focus();
    });
  }
  async function act(action, user, requestId) {
    if (actionPending || !initialised) return;
    if (VSocial.demo) { VSocial.toast('Aperçu visuel : connecte-toi pour gérer tes vrais amis.'); return; }
    actionPending = true;
    document.querySelectorAll('[data-friend-action]').forEach(button => { button.disabled = true; });
    if (action === 'remove' && !await confirmRemoval(user)) { actionPending = false; render(); return; }
    Vistagram.message(message, '');
    let succeeded = false;
    let confirmation;
    try {
      if (action === 'send') {
        const result = await VSocial.request('/api/friends', { method: 'POST', body: JSON.stringify({ targetUserId: user.id }) });
        confirmation = result.friendship?.status === 'accepted' ? `Tu es maintenant ami avec ${user.username}.` : `Demande envoyée à ${user.username}.`;
      } else if (action === 'accept' || action === 'reject') {
        await VSocial.request('/api/friends/' + requestId, { method: 'PATCH', body: JSON.stringify({ status: action === 'accept' ? 'accepted' : 'rejected' }) });
        confirmation = action === 'accept' ? `Tu es maintenant ami avec ${user.username}.` : `La demande de ${user.username} a été refusée.`;
      } else {
        await VSocial.request(action === 'cancel' ? '/api/friends/requests/' + requestId : '/api/friends/' + user.id, { method: 'DELETE' });
        confirmation = action === 'cancel' ? `Ta demande à ${user.username} a été annulée.` : `${user.username} a été retiré de tes amis.`;
      }
      succeeded = true;
      VSocial.toast(confirmation);
    } catch (error) {
      Vistagram.message(message, !error.status || error.status >= 500 ? 'L’action n’a pas pu être confirmée. Actualise la liste avant de réessayer.' : error.message);
    } finally {
      // The server is authoritative, including a concurrent response from another tab.
      const refreshed = await loadAll();
      actionPending = false;
      render();
      if (!refreshed) {
        // Avoid acting on an old friendship/request identifier after a lost refresh.
        document.querySelectorAll('[data-friend-action]').forEach(button => { button.disabled = true; });
      }
      if (succeeded) {
        const next = document.querySelector(`[data-friend-action][data-user-id="${user.id}"]:not(:disabled)`);
        if (next && next.offsetParent) next.focus();
      }
    }
  }
  const searchForm = document.getElementById('user-search-form');
  const input = document.getElementById('user-search');
  input?.addEventListener('input', () => { searchGeneration++; searchUsers = []; renderSearch(); document.getElementById('search-message').textContent = 'Appuie sur Rechercher pour retrouver ce compte.'; });
  searchForm?.addEventListener('submit', async event => {
    event.preventDefault();
    if (!searchForm.reportValidity()) return;
    const q = input.value.trim();
    const status = document.getElementById('search-message');
    if (q.length < 2) { status.textContent = 'Saisis au moins 2 caractères.'; return; }
    const generation = ++searchGeneration;
    status.classList.remove('search-error'); status.textContent = 'Recherche en cours…';
    searchUsers = []; renderSearch();
    try {
      if (!initialised && !await loadAll()) throw new Error('Charge tes connexions avant de rechercher un compte.');
      const data = VSocial.demo ? { users: [...VConnections.demoFriends, ...VConnections.demoRequests.incoming.map(r => r.user), ...VConnections.demoRequests.outgoing.map(r => r.user), { id: 40, username: 'mila.instant' }].filter(u => u.username.includes(q.toLowerCase())) } : await VSocial.request('/api/users/search?q=' + encodeURIComponent(q));
      if (generation !== searchGeneration) return;
      if (!Array.isArray(data.users)) throw new Error('La recherche n’a pas pu être chargée.');
      searchUsers = data.users.filter(u => u.id !== VSocial.user.id);
      status.textContent = searchUsers.length ? `${searchUsers.length} compte${searchUsers.length > 1 ? 's' : ''} trouvé${searchUsers.length > 1 ? 's' : ''}${searchUsers.length === 10 ? ' · Affine le pseudo pour préciser ta recherche.' : '.'}` : 'Aucun compte trouvé. Essaie un autre pseudo.';
      renderSearch();
    } catch (error) {
      if (generation !== searchGeneration) return;
      status.classList.add('search-error'); status.textContent = error.message;
    }
  });
  await loadAll();
})();
