'use strict';
(async () => {
  if (!await VSocial.ready) return;
  const dialog = document.getElementById('story-viewer');
  const input = document.getElementById('story-file');
  const image = document.getElementById('story-viewer-image');
  const message = document.getElementById('story-error');
  let objectUrl;
  document.getElementById('open-story').addEventListener('click', () => {
    if (objectUrl) { URL.revokeObjectURL(objectUrl); objectUrl = undefined; }
    image.src = 'assets/images/alpine-sunset.png';
    document.getElementById('story-viewer-title').textContent = 'Aperçu Vistagram';
    dialog.showModal();
  });
  input.addEventListener('change', () => {
    const file = input.files[0];
    message.hidden = true;
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif'].includes(file.type) || !file.size || file.size > 50 * 1024 * 1024) {
      Vistagram.message(message, 'Choisis une photo JPG, PNG, WebP, GIF ou AVIF de moins de 50 Mo.');
      return;
    }
    if (objectUrl) URL.revokeObjectURL(objectUrl);
    objectUrl = URL.createObjectURL(file);
    image.src = objectUrl;
    document.getElementById('story-viewer-title').textContent = VSocial.user.username + ' · aperçu';
    dialog.showModal();
  });
  image.addEventListener('error', () => {
    dialog.close();
    Vistagram.message(message, 'Cette photo ne peut pas être affichée. Choisis une autre image.');
  });
})();
