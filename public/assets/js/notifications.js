'use strict';
// Centre de notifications : liste, état lu / non lu (API GET /api/notifications et PATCH /api/notifications/:id/read).
(async () => {
  if (!await VSocial.ready) return;
  const { text, request, toast } = VSocial;
  const list = document.getElementById('notification-list');
  const loading = document.getElementById('notifications-loading');
  const errorBox = document.getElementById('notifications-error');
  const unreadCount = document.querySelector('[data-unread-count]');
  if (!list) return;
  let notifications = [];

  const demoNotifications = [
    { id: 3, type: 'LIKE', content: 'lea.moments a aimé ta publication.', link: null, isRead: false, createdAt: new Date(Date.now() - 5 * 60e3).toISOString() },
    { id: 2, type: 'COMMENT', content: 'nael.photo a commenté ta publication.', link: null, isRead: false, createdAt: new Date(Date.now() - 3 * 3600e3).toISOString() },
    { id: 1, type: 'FRIEND_REQUEST', content: 'ines.ailleurs t’a envoyé une demande d’ami.', link: null, isRead: true, createdAt: new Date(Date.now() - 26 * 3600e3).toISOString() }
  ];
  const icons = { LIKE: 'heart', COMMENT: 'chat', FRIEND_REQUEST: 'userPlus', MESSAGE: 'mail' };

  /** Lien interne uniquement : un lien vers un autre site n'est jamais suivi. */
  function safeLink(value) {
    if (typeof value !== 'string' || !value.startsWith('/') || value.startsWith('//')) return '';
    try { const url = new URL(value, location.origin); return url.origin === location.origin ? url.pathname + url.search : ''; }
    catch { return ''; }
  }
  function when(value) {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return '';
    const minutes = Math.round((Date.now() - date.getTime()) / 60000);
    if (minutes < 1) return 'À l’instant';
    if (minutes < 60) return 'Il y a ' + minutes + ' min';
    const hours = Math.round(minutes / 60);
    if (hours < 24) return 'Il y a ' + hours + ' h';
    return date.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' });
  }
  function updateCount() {
    const n = notifications.filter(n => !n.isRead).length;
    if (unreadCount) unreadCount.textContent = n ? n + ' non lue' + (n > 1 ? 's' : '') : 'Tout est lu';
  }
  async function markRead(notification) {
    if (notification.isRead) return;
    if (!VSocial.demo) await request('/api/notifications/' + encodeURIComponent(notification.id) + '/read', { method: 'PATCH' });
    notification.isRead = true;
  }
  function render() {
    updateCount();
    if (!notifications.length) {
      list.replaceChildren(text('li', 'Aucune notification pour l’instant. Les « j’aime », commentaires et demandes d’amis apparaîtront ici.', 'notification-empty muted'));
      return;
    }
    list.replaceChildren(...notifications.map(notification => {
      const item = document.createElement('li');
      item.className = 'notification-item' + (notification.isRead ? '' : ' is-unread');
      const icon = document.createElement('span');
      icon.className = 'notification-item-icon';
      icon.setAttribute('aria-hidden', 'true');
      icon.innerHTML = Vistagram.icon(icons[notification.type] || 'bell');
      const body = document.createElement('div');
      body.className = 'notification-item-body';
      const href = safeLink(notification.link);
      const label = href ? document.createElement('a') : document.createElement('p');
      label.className = 'notification-item-text';
      label.textContent = notification.content;
      if (href) {
        label.href = href;
        label.addEventListener('click', async event => {
          if (notification.isRead) return;
          event.preventDefault();
          try { await markRead(notification); } catch { /* la navigation passe avant */ }
          location.href = href;
        });
      }
      const meta = text('p', (notification.isRead ? 'Lue' : 'Non lue') + ' · ' + when(notification.createdAt), 'notification-item-meta');
      body.append(label, meta);
      item.append(icon, body);
      if (!notification.isRead) {
        const mark = text('button', 'Marquer comme lue', 'text-link notification-mark');
        mark.type = 'button';
        mark.addEventListener('click', async () => {
          mark.disabled = true;
          try { await markRead(notification); render(); }
          catch (error) { mark.disabled = false; toast(error.message); }
        });
        item.append(mark);
      }
      return item;
    }));
  }
  async function load() {
    loading.hidden = false;
    errorBox.hidden = true;
    try {
      const data = VSocial.demo ? { notifications: demoNotifications } : await request('/api/notifications?limit=50');
      notifications = Array.isArray(data.notifications) ? data.notifications : [];
      render();
    } catch (error) {
      errorBox.hidden = false;
      errorBox.querySelector('p').textContent = error.message || 'Impossible de charger tes notifications.';
    } finally { loading.hidden = true; }
  }
  document.querySelectorAll('[data-reload-notifications]').forEach(button => button.addEventListener('click', load));
  await load();
})();
