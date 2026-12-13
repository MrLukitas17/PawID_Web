/* Año del copyright. El pie pertenece a Inicio y sigue su visibilidad nativa. */
(() => {
  'use strict';
  const footer=document.querySelector('.pawid-site-footer');
  if (!footer) return;
  footer.querySelectorAll('[data-footer-year]').forEach(node=>{node.textContent=String(new Date().getFullYear());});
})();
