'use strict';
/* Shared pending-request badge; no read/unread state is invented. */
const VConnections = (() => {
  const demoFriends = [{ id: 24, username: 'lea.explore' }, { id: 25, username: 'noa.capture' }, { id: 26, username: 'emma.horizon' }, { id: 27, username: 'max.instant' }];
  const demoRequests = {
    incoming: [{ friendshipId: 301, user: { id: 31, username: 'camille.lumiere' }, createdAt: '2026-09-16T09:15:00Z' }, { friendshipId: 302, user: { id: 32, username: 'louis.voyage' }, createdAt: '2026-09-16T08:30:00Z' }, { friendshipId: 303, user: { id: 33, username: 'ines.moments' }, createdAt: '2026-09-15T19:20:00Z' }],
    outgoing: [{ friendshipId: 304, user: { id: 34, username: 'sarah.couleurs' }, createdAt: '2026-09-15T17:30:00Z' }],
  };
  let snapshot = null;
  let pending;
  let timer;
  function badge(available) {
    document.querySelectorAll('.notification-bell').forEach(link => {
      const count = snapshot?.incoming.length || 0;
      const el = link.querySelector('[data-request-badge]');
      el.hidden = available && count === 0;
      el.textContent = available ? (count > 99 ? '99+' : String(count)) : '!';
      const label = available ? `Notifications : ${count} demande${count > 1 ? 's' : ''} d’amis en attente` : 'Notifications : compteur indisponible, ouvrir les demandes';
      link.title = label;
      link.setAttribute('aria-label', label);
    });
  }
  function refresh() {
    if (pending) return pending;
    pending = (async () => {
      const user = await VSocial.ready;
      if (!user) return null;
      try {
        const data = VSocial.demo ? demoRequests : await VSocial.request('/api/friends/requests');
        if (!Array.isArray(data.incoming) || !Array.isArray(data.outgoing)) throw new Error('Les demandes ne peuvent pas être chargées.');
        snapshot = data;
        badge(true);
        window.dispatchEvent(new CustomEvent('vistagram:requests', { detail: data }));
        return data;
      } catch (error) { badge(false); throw error; }
    })().finally(() => { pending = null; });
    return pending;
  }
  function refreshQuietly() { if (!document.hidden) refresh().catch(() => {}); }
  VSocial.ready.then(user => {
    if (!user) return;
    refreshQuietly();
    if (!VSocial.demo) {
      timer = setInterval(refreshQuietly, 30000);
      window.addEventListener('focus', refreshQuietly);
      document.addEventListener('visibilitychange', refreshQuietly);
    }
  });
  window.addEventListener('pagehide', () => clearInterval(timer));
  window.addEventListener('pageshow', event => {
    if (event.persisted && VSocial.user && !VSocial.demo) { refreshQuietly(); clearInterval(timer); timer = setInterval(refreshQuietly, 30000); }
  });
  return { refresh, demoFriends, demoRequests, get snapshot() { return snapshot; } };
})();
