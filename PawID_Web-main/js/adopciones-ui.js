/* Presentación del catálogo. Reutiliza los filtros y acciones existentes de app.js. */
(function () {
  'use strict';
  const root = document.querySelector('#view-adopciones');
  const list = root?.querySelector('#adoption-list');
  if (!root || !list) return;
  const $ = selector => root.querySelector(selector);
  const species = $('#adoption-species-filter');
  const storagePrefix = 'pawid-adopciones-guardadas-v1:';
  const memory = new Map();
  const collator = new Intl.Collator('es', {sensitivity: 'base', numeric: true});
  let category = 'todos';
  const normalizeText = value => String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase();
  const rows = () => typeof getAdoptions === 'function' ? getAdoptions() : [];
  const nativeRender = () => { if (typeof renderAdoptions === 'function') renderAdoptions(); };
  function storageKey() {
    const userId = typeof currentUser !== 'undefined' && currentUser?.id;
    return storagePrefix + (userId ? String(userId) : 'visitante');
  }
  function favorites() {
    const key = storageKey();
    if (memory.has(key)) return new Set(memory.get(key));
    let values = [];
    try {
      const saved = JSON.parse(localStorage.getItem(key) || '[]');
      if (Array.isArray(saved)) values = saved.filter(id => typeof id === 'string' && id.length <= 128).slice(0, 500);
    } catch { /* Los favoritos siguen disponibles en memoria si el almacenamiento está bloqueado. */ }
    memory.set(key, values);
    return new Set(values);
  }
  function saveFavorites(values) {
    const key = storageKey(), saved = [...values].slice(-500);
    memory.set(key, saved);
    try { localStorage.setItem(key, JSON.stringify(saved)); } catch { /* Preferencia visual, sin afectar la sesión. */ }
  }
  function icon(name) {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.classList.add('adoption-icon'); svg.setAttribute('aria-hidden', 'true');
    const use = document.createElementNS('http://www.w3.org/2000/svg', 'use');
    use.setAttribute('href', '#adopt-' + name); svg.append(use); return svg;
  }
  function decorate(card, row, saved) {
    const view = card.querySelector('[data-view-adoption]');
    if (!view) return;
    const id = String(view.dataset.viewAdoption), name = row?.name || card.querySelector('h2')?.textContent || 'esta mascota';
    card.dataset.adoptionId = id;
    if (!card.dataset.catalogReady) {
      const title = card.querySelector('.adoption-card-title-row');
      const favorite = document.createElement('button'); favorite.type = 'button';
      favorite.className = 'adoption-favorite'; favorite.dataset.adoptionFavorite = id;
      favorite.append(icon('heart')); title.append(favorite);
      card.querySelector('h2').title = name;
      const quick = document.createElement('div'); quick.className = 'adoption-card-quick';
      const badge = card.querySelector('.adoption-type-badge'), age = card.querySelector('.adoption-age');
      if (badge) quick.append(badge); if (age) quick.append(age);
      title.after(quick);
      const footer = document.createElement('div'); footer.className = 'adoption-card-footer';
      view.before(footer); footer.append(view);
      const label = document.createElement('span'); label.textContent = 'Conocer a ' + name;
      view.replaceChildren(label, icon('arrow')); view.setAttribute('aria-label', 'Conocer a ' + name);
      card.querySelectorAll('.adoption-card-meta > span').forEach(item => { item.title = item.textContent.trim(); });
      card.querySelectorAll('.adoption-card-image img').forEach(image => { image.loading = 'lazy'; image.decoding = 'async'; });
      card.dataset.catalogReady = 'true';
    }
    const favorite = card.querySelector('[data-adoption-favorite]'), selected = saved.has(id);
    favorite.setAttribute('aria-pressed', String(selected));
    const label = (selected ? 'Quitar de favoritos a ' : 'Guardar en favoritos a ') + name;
    favorite.setAttribute('aria-label', label); favorite.title = label;
  }
  function updateBreedOptions(items) {
    const options = $('#adoption-breed-options');
    const values = [...new Set(items.map(row => String(row.breed || '').trim()).filter(Boolean))].sort(collator.compare).slice(0, 150);
    const signature = JSON.stringify(values);
    if (options.dataset.values === signature) return;
    options.replaceChildren(...values.map(value => { const option = document.createElement('option'); option.value = value; return option; }));
    options.dataset.values = signature;
  }
  function updateStatus() {
    const status = $('#adoption-status-message');
    status.classList.toggle('adoption-status-note', status.textContent.trim() === 'Publicaciones actualizadas.');
  }
  function refresh() {
    observer.disconnect();
    try {
      const items = rows(), byId = new Map(items.map((row, index) => [String(row.id), {row, index}]));
      const saved = favorites(), cards = [...list.querySelectorAll('.adoption-card')];
      cards.forEach(card => {
        const id = String(card.querySelector('[data-view-adoption]')?.dataset.viewAdoption || '');
        const row = byId.get(id)?.row;
        decorate(card, row, saved);
        const kind = normalizeText(row?.species);
        card.hidden = category === 'otros' && ['perro', 'gato'].includes(kind);
      });
      const order = $('#adoption-sort').value;
      cards.sort((a, b) => {
        const first = byId.get(a.dataset.adoptionId), second = byId.get(b.dataset.adoptionId);
        if (order === 'name') return collator.compare(first?.row.name || '', second?.row.name || '');
        const date = row => { const value = row?.createdAt || row?.created_at; const time = value ? new Date(value).getTime() : 0; return Number.isFinite(time) ? time : 0; };
        const firstDate = date(first?.row), secondDate = date(second?.row);
        const difference = firstDate && secondDate ? secondDate - firstDate : (first?.index || 0) - (second?.index || 0);
        return order === 'oldest' ? -difference : difference;
      });
      cards.forEach(card => list.append(card));
      const visible = cards.filter(card => !card.hidden), count = visible.length;
      const mine = $('#adoption-show-mine').classList.contains('active');
      $('#adoption-results-title').textContent = mine ? 'Mis publicaciones' : 'Mascotas en adopción';
      $('#adoption-result-count').textContent = mine
        ? count + (count === 1 ? ' publicación coincide con tu búsqueda' : ' publicaciones coinciden con tu búsqueda')
        : count + (count === 1 ? ' compañero espera un hogar' : ' compañeros esperan un hogar');
      let empty = list.querySelector('.adoption-empty');
      if (!count && cards.length) {
        if (!empty) { empty = document.createElement('div'); empty.className = 'empty-state adoption-empty adoption-design-empty'; list.append(empty); }
        const title = document.createElement('h3'), description = document.createElement('p'), clear = document.createElement('button');
        title.textContent = 'No encontramos mascotas con esos filtros';
        description.textContent = 'Prueba con otra especie, ubicación o tamaño. Todos los filtros son opcionales.';
        clear.type = 'button'; clear.className = 'btn btn-outline'; clear.textContent = 'Limpiar filtros'; clear.addEventListener('click', clearFilters);
        empty.replaceChildren(title, description, clear);
      }
      if (empty) empty.hidden = count > 0;
      root.querySelectorAll('[data-adoption-category]').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.adoptionCategory === category)));
      $('#adoption-specific-species').hidden = category !== 'otros';
      $('#adoption-owner-controls').hidden = $('#adoption-show-mine').hidden && $('#new-adoption').hidden;
      for (const selector of ['#adoption-region-filter', '#adoption-comuna-filter', '#adoption-size-filter']) {
        const first = $(selector).options[0]; if (first?.value === '') first.textContent = 'Seleccionar';
      }
      updateBreedOptions(items); updateStatus();
    } finally { observer.observe(list, {childList: true}); }
  }
  function clearFilters() {
    category = 'todos';
    for (const selector of ['#adoption-search', '#adoption-species-filter', '#adoption-breed-filter', '#adoption-size-filter', '#adoption-region-filter', '#adoption-comuna-filter']) $(selector).value = '';
    $('#adoption-region-filter').dispatchEvent(new Event('change', {bubbles: true}));
    nativeRender(); refresh();
  }
  function search() {
    nativeRender(); refresh();
    const heading = $('#adoption-results-title'); heading.focus({preventScroll: true});
    heading.scrollIntoView({behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start'});
  }
  const observer = new MutationObserver(refresh);
  root.querySelectorAll('[data-adoption-category]').forEach(button => button.addEventListener('click', () => {
    category = button.dataset.adoptionCategory;
    species.value = ['perro', 'gato'].includes(category) ? category : '';
    species.dispatchEvent(new Event('change', {bubbles: true})); refresh();
  }));
  species.addEventListener('change', () => {
    const value = normalizeText(species.value);
    category = ['perro', 'gato'].includes(value) ? value : value || category === 'otros' ? 'otros' : 'todos';
    refresh();
  });
  $('#adoption-sort').addEventListener('change', refresh);
  $('#adoption-clear-filters').addEventListener('click', clearFilters);
  $('#adoption-apply-filters').addEventListener('click', search);
  $('#adoption-search').addEventListener('keydown', event => { if (event.key === 'Enter') { event.preventDefault(); search(); } });
  list.addEventListener('click', event => {
    const button = event.target.closest('[data-adoption-favorite]');
    if (!button) return;
    const saved = favorites(), id = button.dataset.adoptionFavorite;
    saved.has(id) ? saved.delete(id) : saved.add(id);
    saveFavorites(saved); refresh();
  });
  window.addEventListener('storage', event => { if (event.key?.startsWith(storagePrefix)) { memory.delete(event.key); refresh(); } });
  new MutationObserver(updateStatus).observe($('#adoption-status-message'), {childList: true, characterData: true, subtree: true});
  refresh();
})();
