'use strict';
(async () => {
  let user = await VSocial.ready;
  if (!user) return;
  const form = document.getElementById('profile-form');
  const accountData = document.getElementById('account-data');
  const message = document.getElementById('profile-message');
  const edit = document.getElementById('edit-profile-btn');
  const cancel = document.getElementById('cancel-edit-btn');
  const avatarInput = document.getElementById('edit-avatar');
  const submit = form.querySelector('[type="submit"]');
  const tabs = [...document.querySelectorAll('[data-profile-tab]')];
  let saving = false;

  function selectTab(name) {
    tabs.forEach(tab => {
      const selected = tab.dataset.profileTab === name;
      tab.setAttribute('aria-selected', String(selected));
      tab.tabIndex = selected ? 0 : -1;
      document.getElementById(tab.getAttribute('aria-controls')).hidden = !selected;
    });
  }
  tabs.forEach((tab, index) => {
    tab.addEventListener('click', () => selectTab(tab.dataset.profileTab));
    tab.addEventListener('keydown', event => {
      if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
      event.preventDefault();
      const next = event.key === 'Home' ? 0 : event.key === 'End' ? tabs.length - 1 : (index + (event.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length;
      selectTab(tabs[next].dataset.profileTab);
      tabs[next].focus();
    });
  });
  function render() {
    VSocial.renderIdentity(user);
    document.getElementById('profile-bio').textContent = user.bio || 'Quelques mots sur toi ? Personnalise ton profil.';
    document.getElementById('account-email').textContent = user.email;
    document.getElementById('account-bio').textContent = user.bio || 'Non renseignée';
    const date = new Date(user.createdAt);
    document.getElementById('account-created').textContent = Number.isNaN(date.getTime()) ? 'Non renseigné' : new Intl.DateTimeFormat('fr-FR', { dateStyle: 'long' }).format(date);
    document.getElementById('account-role').textContent = { USER: 'Personnel', ADMIN: 'Administrateur', SUPER_ADMIN: 'Super administrateur' }[user.role] || user.role;
    document.getElementById('account-id').textContent = '#' + user.id;
  }
  function editing(active) {
    form.hidden = !active;
    accountData.hidden = active;
    edit.disabled = active;
    if (active) {
      selectTab('info');
      document.getElementById('edit-username').value = user.username;
      document.getElementById('edit-bio').value = user.bio || '';
      avatarInput.value = '';
      document.getElementById('edit-username').focus();
    }
  }
  edit.addEventListener('click', () => { message.hidden = true; editing(true); });
  cancel.addEventListener('click', () => { message.hidden = true; editing(false); edit.focus(); });
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (saving || !form.reportValidity()) return;
    const payload = { username: document.getElementById('edit-username').value.trim(), bio: document.getElementById('edit-bio').value.trim() };
    if (payload.username.length < 3) { Vistagram.message(message, 'Ton pseudo doit contenir au moins 3 caractères.'); return; }
    const avatarFile = avatarInput.files[0];
    if (avatarFile && VSocial.demo) { Vistagram.message(message, 'Connecte-toi à ton compte pour changer ta photo de profil.'); return; }
    saving = true;
    cancel.disabled = true;
    try {
      if (avatarFile) {
        Vistagram.busy(submit, true, 'Envoi de la photo…');
        const data = new FormData();
        data.append('file', avatarFile);
        const uploaded = await VSocial.request('/api/media/uploads', { method: 'POST', body: data, timeoutMs: 120000 });
        if (!uploaded.mediaUrl) throw new Error('La photo n’a pas pu être envoyée.');
        payload.avatar = uploaded.mediaUrl;
      }
      Vistagram.busy(submit, true, 'Enregistrement…');
      const result = VSocial.demo ? { user: payload } : await VSocial.request('/api/users/me', { method: 'PATCH', body: JSON.stringify(payload) });
      if (!result.user) throw new Error('La modification n’a pas été confirmée.');
      user = { ...user, ...result.user };
      render(); editing(false);
      Vistagram.message(message, VSocial.demo ? 'Aperçu modifié, sans enregistrement.' : 'Ton profil a bien été mis à jour.', true);
    } catch (error) { Vistagram.message(message, error.message); }
    finally { saving = false; cancel.disabled = false; Vistagram.busy(submit, false); }
  });
  const logout = document.getElementById('logout-btn');
  if (VSocial.demo) {
    document.getElementById('session-label').textContent = 'Aperçu du profil';
    logout.innerHTML = Vistagram.icon('logout') + 'Quitter l’aperçu';
  }
  logout.addEventListener('click', async () => {
    if (logout.disabled) return;
    Vistagram.busy(logout, true, 'Déconnexion…');
    try {
      if (!VSocial.demo) await VSocial.request('/api/auth/logout', { method: 'POST' });
      location.href = 'login.html';
    } catch (error) { Vistagram.message(document.getElementById('logout-message'), error.message); }
    finally { Vistagram.busy(logout, false); }
  });

  const deleteAccountBtn = document.getElementById('delete-account-btn');
  const deleteAccountDialog = document.getElementById('confirm-delete-account');
  let deletingAccount = false;
  deleteAccountBtn.addEventListener('click', () => {
    if (deletingAccount) return;
    deleteAccountDialog.querySelector('.form-message').hidden = true;
    deleteAccountDialog.showModal();
  });
  deleteAccountDialog.querySelector('[data-cancel-delete-account]').addEventListener('click', () => {
    if (!deletingAccount) deleteAccountDialog.close();
  });
  deleteAccountDialog.addEventListener('cancel', event => { if (deletingAccount) event.preventDefault(); });
  deleteAccountDialog.querySelector('[data-confirm-delete-account]').addEventListener('click', async () => {
    if (deletingAccount) return;
    if (VSocial.demo) { Vistagram.message(deleteAccountDialog.querySelector('.form-message'), 'Connecte-toi à ton compte pour le supprimer.'); return; }
    deletingAccount = true;
    const confirmBtn = deleteAccountDialog.querySelector('[data-confirm-delete-account]');
    const cancelBtn = deleteAccountDialog.querySelector('[data-cancel-delete-account]');
    cancelBtn.disabled = true;
    Vistagram.busy(confirmBtn, true, 'Suppression…');
    try {
      await VSocial.request('/api/users/me', { method: 'DELETE' });
      location.href = 'login.html';
    } catch (error) {
      Vistagram.message(deleteAccountDialog.querySelector('.form-message'), error.message);
      deletingAccount = false;
      cancelBtn.disabled = false;
      Vistagram.busy(confirmBtn, false);
    }
  });
  render();
  if (location.hash === '#mes-informations' || location.hash === '#apparence') selectTab('info');

  const results = await Promise.allSettled([VSocial.getPosts(), VSocial.demo ? Promise.resolve({ friends: VConnections.demoFriends }) : VSocial.request('/api/friends')]);
  if (results[0].status === 'fulfilled') {
    const posts = results[0].value.filter(post => post.author.id === user.id);
    document.getElementById('my-post-count').textContent = posts.length;
    document.getElementById('my-posts-empty').hidden = posts.length !== 0;
    const grid = document.getElementById('my-posts');
    for (const post of posts) {
      const a = document.createElement('a');
      a.href = VSocial.link('feed.html?post=' + post.id);
      a.className = 'explore-tile';
      a.setAttribute('aria-label', 'Ouvrir ma publication : ' + post.content.slice(0, 80));
      const media = VSocial.mediaElement(post);
      if (media) {
        if (media.tagName === 'VIDEO') { media.controls = false; media.muted = true; }
        a.append(media);
      } else a.append(VSocial.text('span', post.content.slice(0, 160), 'text-tile'));
      a.append(VSocial.text('span', post.visibility === 'FRIENDS' ? 'Réservé aux amis' : 'Public'));
      grid.append(a);
    }
  } else Vistagram.message(document.getElementById('profile-posts-error'), 'Tes publications n’ont pas pu être chargées. Recharge la page pour réessayer.');
  if (results[1].status === 'fulfilled') document.getElementById('my-friend-count').textContent = results[1].value.friends.length;
  else document.getElementById('my-friend-count').title = 'Nombre d’amis indisponible';
})();
