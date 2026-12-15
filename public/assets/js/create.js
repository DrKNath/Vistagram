'use strict';
(async () => {
  if (!await VSocial.ready) return;
  const form = document.getElementById('publication-form');
  const input = document.getElementById('media-file');
  const drop = document.getElementById('drop-zone');
  const stage = document.getElementById('preview-stage');
  const image = document.getElementById('image-preview');
  const video = document.getElementById('video-preview');
  const photoOptions = document.getElementById('photo-options');
  const content = document.getElementById('post-content');
  const blur = document.getElementById('blur');
  const brightness = document.getElementById('brightness');
  const format = document.getElementById('image-format');
  const message = document.getElementById('publish-message');
  const previewError = document.getElementById('preview-error');
  const submit = document.getElementById('publish-button');
  const formats = { original: {}, square: { width: 1080, height: 1080 }, portrait: { width: 1080, height: 1350 }, landscape: { width: 1080, height: 608 } };
  const extensions = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', gif: 'image/gif', avif: 'image/avif', mp4: 'video/mp4', webm: 'video/webm', mov: 'video/quicktime', mkv: 'video/x-matroska' };
  let file;
  let objectUrl;
  let filter = '';
  let rotate = 0;
  let pending = false;
  let dirty = false;
  let uploaded;
  // Le serveur attend la luminosité dans le champ « modulate » (option Sharp).
  function options() { return { ...formats[format.value], filter, blur: Number(blur.value), rotate, modulate: Number(brightness.value) }; }
  function isImage() { return Boolean(file?.type.startsWith('image/')); }
  function updatePreview() {
    document.querySelectorAll('[data-filter]').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.filter === filter)));
    document.getElementById('selected-filter-name').textContent = { '': 'Original', grayscale: 'Noir & blanc', sepia: 'Sépia' }[filter];
    document.getElementById('blur-value').textContent = Number(blur.value).toLocaleString('fr-FR');
    document.querySelectorAll('[data-rotate]').forEach(button => button.setAttribute('aria-pressed', String(Number(button.dataset.rotate) === rotate)));
    document.getElementById('rotate-value').textContent = `${rotate}°`;
    document.getElementById('brightness-value').textContent = Number(brightness.value).toLocaleString('fr-FR');
    const preset = formats[format.value];
    if (isImage() && preset.width) {
      stage.dataset.crop = format.value;
      stage.style.aspectRatio = `${preset.width}/${preset.height}`;
    } else { delete stage.dataset.crop; stage.style.aspectRatio = ''; }
    // CSS gives immediate feedback. Sharp processes the original file once on upload.
    const ratio = image.naturalWidth ? (image.clientWidth / image.naturalWidth) : 1;
    image.style.filter = `${filter === 'grayscale' ? 'grayscale(1)' : filter === 'sepia' ? 'sepia(1)' : ''} blur(${Number(blur.value) * ratio}px) brightness(${Number(brightness.value)})`;
    // Rotation : à 90° ou 270°, l'image prend les dimensions inversées du cadre
    // avant de tourner, pour tenir dans l'aperçu (comme Sharp, qui tourne avant de recadrer).
    const sideways = rotate === 90 || rotate === 270;
    image.style.transform = rotate ? `rotate(${rotate}deg)` : '';
    image.style.flex = sideways ? 'none' : '';
    image.style.maxWidth = sideways ? 'none' : '';
    image.style.maxHeight = sideways ? 'none' : '';
    image.style.width = sideways ? `${stage.clientHeight}px` : '';
    image.style.height = sideways ? `${stage.clientWidth}px` : '';
  }
  function reset() { filter = ''; rotate = 0; blur.value = '0'; brightness.value = '1'; format.value = 'original'; updatePreview(); }
  function releaseMedia() {
    video.pause();
    video.removeAttribute('src');
    video.load();
    image.removeAttribute('src');
    if (objectUrl) URL.revokeObjectURL(objectUrl);
    objectUrl = undefined;
  }
  function choose(selected) {
    if (pending || !selected) return;
    Vistagram.message(previewError, '');
    const type = selected.type || extensions[selected.name.split('.').pop().toLowerCase()];
    if (!Object.values(extensions).includes(type)) {
      Vistagram.message(previewError, 'Choisis une image JPG, PNG, WebP, GIF ou AVIF, ou une vidéo MP4, WebM, MOV ou MKV.');
      return;
    }
    if (!selected.size || selected.size > 50 * 1024 * 1024) {
      Vistagram.message(previewError, 'Le fichier doit contenir des données et ne pas dépasser 50 Mo.');
      return;
    }
    releaseMedia();
    file = selected.type ? selected : new File([selected], selected.name, { type });
    objectUrl = URL.createObjectURL(file);
    uploaded = undefined;
    dirty = true;
    const photo = isImage();
    image.hidden = !photo;
    video.hidden = photo;
    if (photo) image.src = objectUrl;
    else video.src = objectUrl;
    drop.hidden = true;
    stage.hidden = false;
    document.getElementById('media-filebar').hidden = false;
    document.getElementById('file-name').textContent = file.name;
    document.getElementById('media-badge').textContent = photo ? 'Photo' : 'Vidéo';
    document.getElementById('photo-hint').textContent = photo ? 'Les retouches s’appliquent à ta photo.' : 'Les filtres et le flou sont disponibles pour les photos uniquement.';
    photoOptions.disabled = !photo;
    document.querySelectorAll('.filter-thumb').forEach(img => { img.src = photo ? objectUrl : 'assets/images/alpine-sunset.png'; });
    reset();
  }
  image.addEventListener('load', updatePreview);
  image.addEventListener('error', () => {
    if (file && isImage() && objectUrl) Vistagram.message(previewError, 'L’aperçu de cette image ne peut pas être affiché. Essaie une autre image JPG ou PNG.');
  });
  video.addEventListener('error', () => {
    if (file && !isImage() && objectUrl) Vistagram.message(previewError, 'Ce navigateur ne peut pas prévisualiser cette vidéo. Le format MP4 ou WebM est conseillé pour la lecture.');
  });
  input.addEventListener('change', () => choose(input.files[0]));
  drop.addEventListener('click', () => { if (!pending) input.click(); });
  drop.addEventListener('keydown', e => { if (['Enter', ' '].includes(e.key)) { e.preventDefault(); if (!pending) input.click(); } });
  for (const name of ['dragenter', 'dragover']) drop.addEventListener(name, e => { e.preventDefault(); drop.classList.add('dragging'); });
  drop.addEventListener('dragleave', () => drop.classList.remove('dragging'));
  drop.addEventListener('drop', e => { e.preventDefault(); drop.classList.remove('dragging'); choose(e.dataTransfer.files[0]); });
  document.getElementById('change-file').addEventListener('click', () => input.click());
  document.getElementById('remove-file').addEventListener('click', () => {
    releaseMedia(); file = undefined; input.value = ''; uploaded = undefined;
    drop.hidden = false; stage.hidden = true; photoOptions.disabled = true;
    document.getElementById('media-filebar').hidden = true;
    document.getElementById('media-badge').textContent = 'Photo · vidéo · texte';
    document.getElementById('photo-hint').textContent = 'Les retouches s’activent quand tu choisis une photo.';
    document.querySelectorAll('.filter-thumb').forEach(img => { img.src = 'assets/images/alpine-sunset.png'; });
    previewError.hidden = true; reset();
  });
  document.querySelectorAll('[data-filter]').forEach(button => button.addEventListener('click', () => { filter = button.dataset.filter; dirty = true; updatePreview(); }));
  blur.addEventListener('input', () => { dirty = true; updatePreview(); });
  document.querySelectorAll('[data-rotate]').forEach(button => button.addEventListener('click', () => { rotate = Number(button.dataset.rotate); dirty = true; updatePreview(); }));
  brightness.addEventListener('input', () => { dirty = true; updatePreview(); });
  window.addEventListener('resize', () => { if (rotate) updatePreview(); });
  format.addEventListener('change', () => { dirty = true; updatePreview(); });
  document.getElementById('reset-filters').addEventListener('click', reset);
  document.getElementById('text-only').addEventListener('click', () => content.focus());
  content.addEventListener('input', () => { dirty = true; document.getElementById('caption-count').textContent = `${content.value.length.toLocaleString('fr-FR')} / 2 000`; });
  window.addEventListener('beforeunload', event => { if (dirty) { event.preventDefault(); event.returnValue = ''; } });

  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (pending || !form.reportValidity()) return;
    Vistagram.message(message, '');
    document.getElementById('check-feed').hidden = true;
    if (!content.value.trim()) { Vistagram.message(message, 'Ajoute quelques mots à ta publication.'); return; }
    if (VSocial.demo) { Vistagram.message(message, 'Connecte-toi à ton compte pour publier. Tu peux tester les retouches dans cet aperçu.'); return; }
    pending = true;
    const controls = [...form.querySelectorAll('input,select,textarea,button')].map(el => [el, el.disabled]);
    const payload = { content: content.value.trim(), visibility: form.elements.visibility.value };
    const settings = isImage() ? options() : {};
    const uploadKey = JSON.stringify(settings);
    controls.forEach(([el]) => { el.disabled = true; });
    Vistagram.busy(submit, true, 'Publication…');
    const status = document.getElementById('publish-status');
    let phase = 'upload';
    try {
      if (file) {
        if (!uploaded || uploaded.file !== file || uploaded.key !== uploadKey) {
          status.textContent = isImage() ? 'Envoi de la photo et application des retouches…' : 'Envoi de la vidéo…';
          const data = new FormData();
          data.append('file', file);
          if (isImage()) for (const [key, value] of Object.entries(settings)) if (value) data.append(key, String(value));
          const result = await VSocial.request('/api/media/uploads', { method: 'POST', body: data, timeoutMs: 120000 });
          if (!result.mediaUrl) throw new Error('Le média n’a pas pu être préparé.');
          uploaded = { file, key: uploadKey, url: result.mediaUrl };
        }
        payload.mediaUrl = uploaded.url;
      }
      phase = 'post';
      status.textContent = 'Enregistrement de ton moment…';
      const result = await VSocial.request('/api/posts', { method: 'POST', body: JSON.stringify(payload) });
      if (!result.post?.id) throw new Error('La publication n’a pas pu être confirmée.');
      dirty = false;
      location.href = 'feed.html?published=' + encodeURIComponent(result.post.id);
    } catch (error) {
      const uncertain = phase === 'post' && (!error.status || error.status >= 500);
      Vistagram.message(message, uncertain ? 'La publication n’a pas pu être confirmée. Vérifie ton fil avant de réessayer pour éviter un doublon.' : error.message);
      document.getElementById('check-feed').hidden = !uncertain;
    } finally {
      pending = false;
      status.textContent = '';
      Vistagram.busy(submit, false);
      controls.forEach(([el, disabled]) => { el.disabled = disabled; });
      photoOptions.disabled = !isImage();
    }
  });
})();
