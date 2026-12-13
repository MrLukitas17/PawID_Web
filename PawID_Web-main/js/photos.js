/* Selectores compartidos: las URLs guardadas se conservan hasta quitarlas. */
(function (root) {
  const MAX_PHOTOS = 8;
  const prepared = new WeakMap();
  let imageQueue = Promise.resolve();
  async function animatedPNG(file) {
    const bytes = new Uint8Array(await file.arrayBuffer()), data = new DataView(bytes.buffer);
    for (let offset = 8; offset + 12 <= bytes.length;) {
      const length = data.getUint32(offset), type = String.fromCharCode(...bytes.subarray(offset + 4, offset + 8));
      if (type === 'acTL') return true;
      if (type === 'IDAT' || length > bytes.length - offset - 12) break;
      offset += length + 12;
    }
    return false;
  }
  async function encodePhoto(file) {
    let bitmap, canvas;
    try {
      if (file.type === 'image/png' && await animatedPNG(file)) return file;
      bitmap = await root.createImageBitmap(file, {imageOrientation: 'from-image'});
      const scale = Math.min(1, 2048 / Math.max(bitmap.width, bitmap.height));
      const width = Math.max(1, Math.round(bitmap.width * scale)), height = Math.max(1, Math.round(bitmap.height * scale));
      canvas = root.OffscreenCanvas ? new root.OffscreenCanvas(width, height) : document.createElement('canvas');
      canvas.width = width; canvas.height = height;
      const context = canvas.getContext('2d');
      context.imageSmoothingQuality = 'high'; context.drawImage(bitmap, 0, 0, width, height);
      const type = file.type === 'image/png' ? 'image/webp' : 'image/jpeg';
      const blob = canvas.convertToBlob ? await canvas.convertToBlob({type, quality: .9}) : await new Promise(resolve => canvas.toBlob(resolve, type, .9));
      if (!blob || blob.type !== type || blob.size >= file.size * .9) return file;
      const name = file.name.replace(/\.[^.]+$/, '') + (type === 'image/webp' ? '.webp' : '.jpg');
      return new root.File([blob], name, {type, lastModified: file.lastModified});
    } catch { return file; }
    finally { bitmap?.close(); if (canvas) { canvas.width = 1; canvas.height = 1; } }
  }
  function prepareUpload(file) {
    if (!file || file.size < 409600 || file.size > 10485760 || !['image/jpeg', 'image/jpg', 'image/png'].includes(file.type) || !root.createImageBitmap || !root.File) return Promise.resolve(file);
    if (!prepared.has(file)) {
      // Una decodificación a la vez limita la memoria en móviles. Las subidas sí se solapan.
      const work = imageQueue.then(() => encodePhoto(file));
      prepared.set(file, work); imageQueue = work.then(() => {}, () => {});
    }
    return prepared.get(file);
  }
  function petImages(pet) {
    const saved = Array.isArray(pet?.fotos) ? pet.fotos.filter(Boolean) : [];
    return saved.length ? saved : (pet?.foto_path ? [pet.foto_path] : []);
  }
  function createPicker(input, container, notify = message => alert(message)) {
    let entries = [], busy = false, saving = null;
    const release = entry => { if (entry.preview) URL.revokeObjectURL(entry.preview); };
    function render() {
      container.replaceChildren();
      entries.forEach((entry, index) => {
        const figure = document.createElement('figure');
        const img = document.createElement('img');
        img.src = entry.url || entry.preview;
        img.alt = 'Foto ' + (index + 1);
        img.decoding = 'async';
        const remove = document.createElement('button');
        remove.type = 'button'; remove.textContent = 'Quitar foto ' + (index + 1); remove.disabled = busy;
        remove.onclick = () => { if (busy) return; release(entry); entries.splice(index, 1); render(); };
        figure.append(img, remove); container.append(figure);
      });
    }
    input.addEventListener('change', () => {
      const files = Array.from(input.files || []);
      if (entries.length + files.length > MAX_PHOTOS || files.some(f => !f.type.startsWith('image/') || f.size > 10485760)) {
        notify('Selecciona hasta 8 imágenes de máximo 10 MB cada una.');
      } else if (!busy) {
        entries.push(...files.map(file => ({ file, preview: URL.createObjectURL(file) })));
        render();
      }
      input.value = '';
    });
    return {
      reset(urls = []) { entries.forEach(release); entries = urls.map(url => ({url})); input.value = ''; render(); },
      setBusy(value) { busy = value; input.disabled = value; render(); },
      save(upload) {
        if (saving) return saving;
        const selected = entries.slice();
        saving = (async () => {
          let index = 0, failure, failed = false;
          async function worker() {
            while (!failed && index < selected.length) {
              const entry = selected[index++];
              try { if (!entry.url) entry.url = await upload(entry.file); }
              catch (error) { if (!failed) { failed = true; failure = error; } }
            }
          }
          await Promise.all([worker(), worker()]);
          if (failed) throw failure;
          return selected.map(entry => entry.url);
        })().finally(() => { saving = null; });
        return saving;
      }
    };
  }
  function mountCarousel(container, urls, name = 'Mascota') {
    container.replaceChildren();
    container.classList.add('pet-carousel');
    let index = 0;
    const img = document.createElement('img'); img.alt = name;
    if (!urls.length) { container.textContent = '🐾'; container.onkeydown = null; return; }
    const controls = document.createElement('div'); controls.className = 'pet-carousel-controls';
    const prev = document.createElement('button'), next = document.createElement('button'), position = document.createElement('span');
    prev.type = next.type = 'button'; prev.textContent = '❮'; next.textContent = '❯';
    prev.setAttribute('aria-label', 'Foto anterior'); next.setAttribute('aria-label', 'Foto siguiente');
    position.setAttribute('aria-live', 'polite');
    const show = delta => { index = (index + delta + urls.length) % urls.length; img.src = urls[index]; position.textContent = (index + 1) + ' / ' + urls.length; };
    prev.onclick = () => show(-1); next.onclick = () => show(1);
    prev.hidden = next.hidden = urls.length < 2;
    controls.append(prev, position, next); container.append(img, controls);
    container.onkeydown = e => { if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); show(e.key === 'ArrowLeft' ? -1 : 1); } };
    show(0);
  }
  root.PawPhotos = { createPicker, petImages, mountCarousel, prepareUpload };
})(window);
