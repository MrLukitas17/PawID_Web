/* Capa de presentación: mantiene los controles y las operaciones originales de PawID. */
(() => {
  'use strict';
  if (!document.body.classList.contains('pawid-visual')) return;
  const paths = {
    home: '<path d="m3 10 9-7 9 7M5 9v12h5v-7h4v7h5V9"/>',
    paw: '<ellipse cx="6" cy="7" rx="2" ry="2.7"/><ellipse cx="12" cy="4.5" rx="2" ry="2.7"/><ellipse cx="18" cy="7" rx="2" ry="2.7"/><path d="M6.5 16c-3 5 2 6 5.5 4 3.5 2 8.5 1 5.5-4L15 12c-1.5-2-4.5-2-6 0Z"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    circlePlus: '<circle cx="12" cy="12" r="9"/><path d="M12 8v8M8 12h8"/>',
    eye: '<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>',
    pencil: '<path d="m16 3 5 5M3 21l5-1L21 7a2 2 0 0 0-5-5L3 16Z"/>',
    trash: '<path d="M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7M14 10v7"/>',
    document: '<path d="M14 2H4v20h16V8ZM14 2v6h6M8 12h8M8 16h8M8 8h2"/>',
    user: '<circle cx="12" cy="7" r="4"/><path d="M3 22v-3a9 9 0 0 1 18 0v3"/>',
    grid: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
    layers: '<path d="m12 2 10 6-10 6L2 8ZM2 12l10 6 10-6M2 16l10 6 10-6"/>',
    pin: '<path d="M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="3"/>',
    map: '<path d="m2 5 6-3 8 3 6-3v17l-6 3-8-3-6 3ZM8 2v17M16 5v17"/>',
    search: '<circle cx="10" cy="10" r="7"/><path d="m15 15 7 7"/>',
    bookmark: '<path d="M5 3h14v19l-7-4-7 4Z"/>'
  };
  function icon(name) {
    const holder = document.createElement('template');
    // Only the closed, static icon map is inserted as markup; record data uses textContent.
    holder.innerHTML = '<svg class="pawid-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">'+paths[name]+'</svg>';
    return holder.content.firstElementChild;
  }
  function decorateButton(button, name, label) {
    if (!button || button.dataset.pawidIcon) return;
    const text = document.createElement('span');
    text.textContent = label || button.textContent.trim();
    button.replaceChildren(icon(name), text);
    button.dataset.pawidIcon = name;
  }
  [['new-pet-link','plus','Registrar mascota'],['new-adoption','circlePlus'],['adoption-apply-filters','search'],
    ['home-apply-filters','search'],['new-home','circlePlus']]
    .forEach(([id,name,label]) => decorateButton(document.getElementById(id),name,label));
  const homeLabels = document.querySelectorAll('.home-filters > label');
  ['search','paw','layers','pin','map'].forEach((name,index) => {
    if (!homeLabels[index]) return;
    const label = document.createElement('span');
    label.className = 'pawid-filter-label';
    label.append(icon(name),document.createTextNode(homeLabels[index].firstChild.textContent.trim()));
    homeLabels[index].firstChild.replaceWith(label);
  });
  const searchSymbol = document.querySelector('.home-filters .filter-search-box > span');
  if (searchSymbol) searchSymbol.replaceChildren(icon('search'));
  function decoratePets() {
    document.querySelectorAll('.pet-card-catalog').forEach(card => {
      const species = card.querySelector('.pet-species-label');
      if (species && !species.querySelector('svg')) species.prepend(icon('paw'));
      [['data-view-pet','document'],['data-edit-pet','pencil'],['data-delete-pet','trash']]
        .forEach(([attr,name]) => decorateButton(card.querySelector('['+attr+']'), name));
    });
  }
  const pets = document.getElementById('lista-mascotas');
  if (pets) { new MutationObserver(decoratePets).observe(pets,{childList:true}); decoratePets(); }

  const homes = document.getElementById('temporary-home-list');
  const sort = document.getElementById('home-sort');
  const preferenceKey = () => 'pawid-hogares-guardados-v1:'+(typeof currentUser !== 'undefined' && currentUser?.id || 'visitante');
  function readSaved() {
    try {
      const ids = JSON.parse(localStorage.getItem(preferenceKey()) || '[]');
      return new Set(Array.isArray(ids) ? ids.filter(id => typeof id==='string' && id.length<200).slice(0,300) : []);
    } catch { return new Set(); }
  }
  function homeRows() { return typeof getHomes === 'function' ? getHomes() : []; }
  const observer = new MutationObserver(refreshHomes);
  function refreshHomes() {
    if (!homes) return;
    observer.disconnect();
    try {
      const rows = homeRows(), saved = readSaved();
      const positions = new Map(rows.map((row,index) => [String(row.id),index]));
      const cards = [...homes.querySelectorAll('.home-card')];
      cards.forEach(card => {
        const id = card.querySelector('[data-view-home]')?.dataset.viewHome;
        if (!id) return;
        card.dataset.homeId = id;
        const avatar = card.querySelector('.home-avatar');
        if (avatar && !avatar.querySelector('svg')) { avatar.replaceChildren(icon('home')); avatar.setAttribute('aria-hidden','true'); }
        [...card.querySelectorAll('.home-meta .tag')].forEach((tag,index) => { if (!tag.querySelector('svg')) tag.prepend(icon(['paw','layers','pin'][index] || 'home')); });
        decorateButton(card.querySelector('[data-view-home]'),'eye');
        let bookmark = card.querySelector('.home-bookmark');
        if (!bookmark) {
          bookmark = document.createElement('button'); bookmark.type='button'; bookmark.className='home-bookmark';
          bookmark.append(icon('bookmark')); card.append(bookmark);
          bookmark.addEventListener('click', () => {
            const ids = readSaved(); ids.has(id) ? ids.delete(id) : ids.add(id);
            try { localStorage.setItem(preferenceKey(),JSON.stringify([...ids].slice(-300))); }
            catch { bookmark.setAttribute('aria-label','No se pudo guardar este hogar en el navegador'); return; }
            bookmark.setAttribute('aria-pressed',String(ids.has(id)));
            bookmark.setAttribute('aria-label',ids.has(id)?'Quitar hogar de guardados':'Guardar hogar temporal');
          });
        }
        bookmark.setAttribute('aria-pressed',String(saved.has(id)));
        bookmark.setAttribute('aria-label',saved.has(id)?'Quitar hogar de guardados':'Guardar hogar temporal');
      });
      cards.sort((a,b) => {
        const aRow=rows[positions.get(a.dataset.homeId)], bRow=rows[positions.get(b.dataset.homeId)];
        if (sort?.value==='name') return (aRow?.name || '').localeCompare(bRow?.name || '', 'es');
        const order=(positions.get(a.dataset.homeId) ?? 0)-(positions.get(b.dataset.homeId) ?? 0);
        return sort?.value==='oldest' ? -order : order;
      }).forEach(card => homes.append(card));
    } finally { observer.observe(homes,{childList:true}); }
    updateNotifications();
  }
  sort?.addEventListener('change',refreshHomes);
  if (homes) { observer.observe(homes,{childList:true}); refreshHomes(); }
  const homeStatus=document.getElementById('home-status-message');
  if (homeStatus) {
    const quietStatus=()=>homeStatus.classList.toggle('pawid-status-quiet',!homeStatus.classList.contains('error') && homeStatus.textContent.trim()==='Publicaciones actualizadas.');
    new MutationObserver(quietStatus).observe(homeStatus,{childList:true,characterData:true,subtree:true});quietStatus();
  }

  const notifications = document.querySelector('.pawid-notifications');
  const toggle = notifications?.querySelector('button');
  const panel = notifications?.querySelector('.pawid-notifications-panel');
  const seenKey = 'pawid-novedades-vistas-v1';
  function publicPosts() {
    const adoptions = typeof getAdoptions==='function' ? getAdoptions().filter(row=>!row.adopted) : [];
    const available = homeRows().filter(row=>String(row.availability).toLocaleLowerCase('es')==='disponible');
    return {adoptions,available};
  }
  function signature(posts) { return JSON.stringify([...posts.adoptions.map(row=>'a:'+row.id),...posts.available.map(row=>'h:'+row.id)].sort()); }
  function updateNotifications() {
    // refreshHomes may run before these controls have been initialized.
    const root=document.querySelector('.pawid-notifications');
    if (!root) return;
    const posts=publicPosts(), count=posts.adoptions.length+posts.available.length;
    root.querySelector('.pawid-notifications-summary').textContent=count
      ? posts.adoptions.length+' mascotas en adopción y '+posts.available.length+' hogares disponibles en la comunidad.'
      : 'Todavía no hay publicaciones disponibles. Puedes volver a consultar más tarde.';
    let unseen=false;
    try { unseen=count>0 && localStorage.getItem('pawid-novedades-vistas-v1')!==signature(posts); } catch { /* Preferences can be unavailable. */ }
    root.querySelector('.pawid-notification-dot').hidden=!unseen;
  }
  function closeNotifications() { if (!panel) return; panel.hidden=true; toggle.setAttribute('aria-expanded','false'); }
  toggle?.addEventListener('click',()=>{
    const open=panel.hidden; panel.hidden=!open; toggle.setAttribute('aria-expanded',String(open));
    if (open) {
      document.getElementById('account-menu')?.setAttribute('hidden','');
      try { localStorage.setItem(seenKey,signature(publicPosts())); } catch { /* Optional preference only. */ }
      updateNotifications();
    }
  });
  document.addEventListener('click',event=>{ if (notifications && !notifications.contains(event.target)) closeNotifications(); });
  document.addEventListener('keydown',event=>{ if (event.key==='Escape' && panel && !panel.hidden) {closeNotifications();toggle.focus();} });
  panel?.addEventListener('click',event=>{
    const link=event.target.closest('a');
    if (link && typeof showView==='function') { event.preventDefault();showView(link.hash.slice(1));closeNotifications(); }
  });
  const adoptions=document.getElementById('adoption-list');
  if (adoptions) new MutationObserver(updateNotifications).observe(adoptions,{childList:true});
  window.addEventListener('storage',()=>{refreshHomes();updateNotifications();});
  updateNotifications();
})();
