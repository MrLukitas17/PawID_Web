setTimeout(async()=>{
  const checks=[],$=selector=>document.querySelector(selector);
  function check(value,label){if(!value)throw Error(label);checks.push(label);}
  const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
  async function until(fn){for(let i=0;i<70;i++){if(fn())return;await wait(25);}throw Error('La interfaz no terminó la operación.');}
  function submit(selector){$(selector).dispatchEvent(new Event('submit',{bubbles:true,cancelable:true}));}
  async function login(){currentUser=await pawStore.login('owner@test.cl','password');localStorage.setItem('pawid_user',JSON.stringify(currentUser));updateSessionUI();}
  function report(error){const output=document.createElement('pre');output.id='browser-check-results';output.hidden=true;output.textContent=JSON.stringify({ok:!error,width:innerWidth,checks:checks.length,results:checks,...(error?{error:error.stack||String(error)}:{})});document.body.append(output);if(parent!==window)parent.postMessage({pawidBrowserReport:output.textContent},'*');}
  try{
    await document.fonts.ready;
    await window.PawArticles.ready;
    await loadAdoptions();
    await until(()=>$('.brand-logo').complete&&$('.brand-logo').naturalWidth>0);
    check($('.brand img.brand-logo').naturalWidth>0&&!$('.brand .brand-mark'),'La barra utiliza el archivo original del logo PawID');
    check($('a[href="https://registratumascota.cl/"]')&&!$('a[href="https://www.registratumascota.cl/"]'),'Registro Nacional enlaza al dominio oficial sin www');
    const footer=$('.pawid-site-footer');
    showView('inicio');
    check(footer.getClientRects().length>0&&['Carolina Arancibia','Lucas Gonzalez','Matias Herrera','Cristobal Toro'].every(name=>footer.textContent.includes(name)),'Inicio muestra el copyright y los nombres de los cuatro creadores');
    const hiddenOnOtherViews=['mascotas','adopciones','hogares','login','registro'].every(view=>{showView(view);return footer.getClientRects().length===0;});
    check(hiddenOnOtherViews,'El pie no aparece en Mis Mascotas, Adopciones, Hogares ni en los formularios de acceso');
    showView('inicio');
    check(document.querySelectorAll('.pawid-site-footer').length===1&&footer.getClientRects().length>0,'Volver a Inicio recupera el pie sin duplicarlo');
    const infoFrame=document.createElement('iframe');infoFrame.style.cssText='position:fixed;left:-20000px;top:0;width:'+innerWidth+'px;height:600px;border:0';
    infoFrame.src=window.pawInfoPreviewPath;document.body.append(infoFrame);await new Promise((resolve,reject)=>{infoFrame.onload=resolve;setTimeout(()=>reject(Error('No cargó Conocer más')),3000);});
    const info=infoFrame.contentDocument;
    check(Math.abs($('.topbar-inner').getBoundingClientRect().left-info.querySelector('.topbar-inner').getBoundingClientRect().left)<2,'Inicio y Conocer más conservan la misma posición de la barra');
    check(Math.abs($('.main-nav').getBoundingClientRect().left-info.querySelector('.main-nav').getBoundingClientRect().left)<2,'El menú mantiene su alineación al abrir Conocer más');
    check(info.querySelector('.brand-logo')&&info.querySelector('a[href="https://registratumascota.cl/"]'),'Conocer más reutiliza el logo y el enlace oficial');
    const posts=readPosts();posts.push({...posts[1],id:'third',name:'Ficha con un nombre largo que debe mantenerse dentro de su tarjeta',description:'Descripción breve.'});localStorage.setItem('pawid_test_posts',JSON.stringify(posts));
    await loadAdoptions();showView('adopciones');await wait(50);
    const cards=[...document.querySelectorAll('#adoption-list .adoption-card')];
    check(cards.length===3&&new Set(cards.map(card=>Math.round(card.getBoundingClientRect().height))).size===1,'Las tres fichas de adopción tienen exactamente la misma altura');
    check(cards.every(card=>card.getBoundingClientRect().height===444),'Las fichas de adopción mantienen el nuevo tamaño compacto de 444 píxeles');
    check(cards.every(card=>getComputedStyle(card.querySelector('.adoption-owner-actions')).display==='none'),'La vista pública elimina el espacio de acciones vacías');
    check(cards.every(card=>card.querySelector('.adoption-view-button').getBoundingClientRect().bottom<=card.getBoundingClientRect().bottom),'Ver ficha queda dentro de cada tarjeta');
    await until(()=>$('#adoption-hero-image').complete&&$('#adoption-hero-image').naturalWidth>0&&cards.every(card=>card.dataset.catalogReady==='true'));
    check($('#adoption-intro-title').textContent.includes('Un nuevo hogar')&&$('#adoption-hero-image').naturalWidth>0,'Adopciones muestra la bienvenida con la ilustración de perro y gato');
    check(document.querySelectorAll('[data-adoption-category]').length===4&&cards.every(card=>card.querySelector('.adoption-card-quick .adoption-type-badge')),'Las categorías y etiquetas de las tarjetas siguen el nuevo diseño');
    check(document.documentElement.scrollWidth<=innerWidth,'El nuevo catálogo se adapta a la pantalla sin desplazamiento horizontal');
    const originalAdoptionPosts=readPosts(),metro=[...$('#adoption-region-filter').options].find(option=>option.value.includes('Metropolitana')).value;
    const fixtures=[
      {...originalAdoptionPosts[0],id:'design-dog',name:'Max',species:'Perro',breed:'Mestizo',size:'Mediano',region:metro,comuna:'Maipú',created_at:'2026-11-25',adopted:false},
      {...originalAdoptionPosts[0],id:'design-cat',name:'Luna',species:'Gato',breed:'Común europeo',size:'Pequeño',region:metro,comuna:'Macul',created_at:'2026-11-23',adopted:false},
      {...originalAdoptionPosts[0],id:'design-rabbit',name:'Alma',species:'Conejo',breed:'Enano',size:'Pequeño',region:metro,comuna:'Santiago',created_at:'2026-11-24',adopted:false}
    ];
    localStorage.setItem('pawid_test_posts',JSON.stringify(fixtures));await loadAdoptions();
    const visibleAdoptions=()=>[...document.querySelectorAll('#adoption-list .adoption-card')].filter(card=>!card.hidden);
    const visibleNames=()=>visibleAdoptions().map(card=>card.querySelector('h2').textContent);
    await until(()=>visibleAdoptions().every(card=>card.dataset.catalogReady==='true'));
    check(visibleNames().join(',')==='Max,Alma,Luna'&&$('#adoption-result-count').textContent.startsWith('3 '),'El contador y el orden por fecha reflejan las publicaciones disponibles');
    $('[data-adoption-category="perro"]').click();check(visibleNames().join(',')==='Max','La categoría Perros utiliza el filtro original de especie');
    $('[data-adoption-category="gato"]').click();check(visibleNames().join(',')==='Luna','La categoría Gatos muestra únicamente sus mascotas');
    $('[data-adoption-category="otros"]').click();check(visibleNames().join(',')==='Alma'&&!$('#adoption-specific-species').hidden,'Otros agrupa las demás especies y conserva su selector específico');
    $('#adoption-species-filter').value='conejo';$('#adoption-species-filter').dispatchEvent(new Event('change',{bubbles:true}));check(visibleNames().join(',')==='Alma','El selector específico permite seguir buscando conejos y otras especies');
    $('#adoption-clear-filters').click();check(visibleAdoptions().length===3&&$('#adoption-specific-species').hidden,'Limpiar filtros restaura todas las especies y el contador');
    $('#adoption-breed-filter').value='europeo';$('#adoption-breed-filter').dispatchEvent(new Event('input',{bubbles:true}));await until(()=>visibleAdoptions().length===1);check(visibleNames()[0]==='Luna'&&$('#adoption-breed-options').options.length===3,'Raza conserva búsqueda libre y añade sugerencias de las publicaciones');
    $('#adoption-clear-filters').click();$('#adoption-region-filter').value=metro;$('#adoption-region-filter').dispatchEvent(new Event('change',{bubbles:true}));
    $('#adoption-comuna-filter').value='Maipú';$('#adoption-comuna-filter').dispatchEvent(new Event('change',{bubbles:true}));await until(()=>visibleAdoptions().length===1);check(visibleNames()[0]==='Max','Región y comuna conservan sus filtros dependientes');
    $('#adoption-clear-filters').click();$('#adoption-size-filter').value='mediano';$('#adoption-size-filter').dispatchEvent(new Event('change',{bubbles:true}));await until(()=>visibleAdoptions().length===1);check(visibleNames()[0]==='Max','El nuevo panel conserva el filtro de tamaño');
    $('#adoption-clear-filters').click();$('#adoption-sort').value='oldest';$('#adoption-sort').dispatchEvent(new Event('change'));check(visibleNames().join(',')==='Luna,Alma,Max','El selector permite ordenar por las publicaciones más antiguas');
    $('#adoption-sort').value='name';$('#adoption-sort').dispatchEvent(new Event('change'));check(visibleNames().join(',')==='Alma,Luna,Max','El selector permite ordenar alfabéticamente');
    $('[data-adoption-favorite="design-dog"]').click();check($('[data-adoption-favorite="design-dog"]').getAttribute('aria-pressed')==='true'&&JSON.parse(localStorage.getItem('pawid-adopciones-guardadas-v1:visitante')).join(',')==='design-dog','El corazón guarda solo el identificador de la mascota como preferencia de favoritos');
    renderAdoptions();await until(()=>$('[data-adoption-favorite="design-dog"]')?.getAttribute('aria-pressed')==='true');check(true,'Los favoritos se conservan al volver a dibujar las tarjetas');
    check(!$('#adoption-hero-image').parentElement.parentElement.querySelector('.adoption-saved-toggle'),'El encabezado de adopciones ya no muestra el botón de guardados');
    $('[data-adoption-favorite="design-dog"]').click();check(visibleAdoptions().length===3&&$('[data-adoption-favorite="design-dog"]').getAttribute('aria-pressed')==='false','Quitar un favorito conserva todas las mascotas del catálogo');
    $('#adoption-search').value='Max';$('#adoption-search').dispatchEvent(new Event('input',{bubbles:true}));$('#adoption-apply-filters').click();check(visibleNames().join(',')==='Max'&&document.activeElement===$('#adoption-results-title'),'Buscar muestra los resultados y lleva el foco al encabezado');
    visibleAdoptions()[0].querySelector('[data-view-adoption]').click();check(!$('#adoption-detail-modal').hidden&&$('#adoption-detail-name').textContent==='Max','Conocer a la mascota abre la ficha original con todos sus datos');$('#adoption-detail-close').click();
    $('#adoption-clear-filters').click();$('#adoption-sort').value='recent';localStorage.setItem('pawid_test_posts',JSON.stringify(originalAdoptionPosts));await loadAdoptions();
    await login();showView('adopciones');await loadAdoptions();
    await until(()=>!$('#adoption-owner-controls').hidden);
    $('#adoption-show-mine').click();await until(()=>document.querySelectorAll('#adoption-list .adoption-card').length===1&&$('#adoption-list .adoption-card').dataset.catalogReady==='true');
    const ownedCard=$('#adoption-list .adoption-card');
    check(ownedCard.getBoundingClientRect().height===544&&ownedCard.querySelectorAll('.adoption-owner-actions button').length===3,'Mis publicaciones conserva espacio y acciones de editar, adoptar y eliminar');
    ownedCard.querySelector('[data-edit-publication]').click();await until(()=>!$('#publication-modal').hidden);check(!$('#publication-modal').hidden,'Editar desde la tarjeta nueva abre el editor original');$('#publication-close').click();
    $('#adoption-list [data-adopted]').click();await until(()=>readPosts().find(row=>row.id==='post').adopted&&$('#adoption-list .adoption-card').classList.contains('is-inactive'));
    check($('#adoption-list [data-adopted]').textContent.includes('Reactivar')&&readPosts().find(row=>row.id==='post').images.length===2,'Marcar adoptada conserva la publicación, sus fotos y la opción de reactivar');
    $('#adoption-list [data-adopted]').click();await until(()=>!readPosts().find(row=>row.id==='post').adopted&&!$('#adoption-list .adoption-card').classList.contains('is-inactive'));
    check($('#adoption-list [data-adopted]').textContent.includes('Marcar'),'Reactivar sigue funcionando desde el diseño nuevo');
    $('#adoption-show-all').click();showView('mascotas');await refreshPetsView();await until(()=>$('#pet-list .pet-card')||document.querySelector('.pet-card-catalog'));
    const pet=document.querySelector('.pet-card-catalog');
    const species=getComputedStyle(pet.querySelector('.pet-species-label'));
    check(species.backgroundImage.includes('linear-gradient')&&species.color==='rgb(0, 92, 75)'&&Number(species.fontWeight)>=700&&species.borderRadius==='999px','La especie de la mascota se destaca con una etiqueta menta y buen contraste');
    check(!pet.querySelector('.pet-public-id')&&!pet.textContent.includes('ID:'),'La tarjeta de mascota no muestra el identificador interno');
    function photoFixture(width,height){const canvas=document.createElement('canvas');canvas.width=width;canvas.height=height;const context=canvas.getContext('2d');context.fillStyle='#dcefe6';context.fillRect(0,0,width,height);context.fillStyle='#0d6671';context.fillRect(0,0,width,70);context.fillStyle='#e98678';context.fillRect(0,height-70,width,70);context.fillStyle='#155e4c';context.font='bold 48px sans-serif';context.textAlign='center';context.fillText('FOTO COMPLETA',width/2,height/2);return canvas.toDataURL('image/png');}
    const portrait=photoFixture(600,1200),landscape=photoFixture(1200,600);
    async function verifyUniformCards(){
      const originalPhoto=pet.querySelector('.pet-photo-large img').src,added=[];
      pet.querySelector('.pet-photo-large img').src=portrait;
      for(const fixture of [landscape,photoFixture(600,600),null]){
        const clone=pet.cloneNode(true),frame=clone.querySelector('.pet-photo-large');
        if(fixture)frame.querySelector('img').src=fixture;
        else{const placeholder=document.createElement('div');placeholder.className='pet-photo-placeholder';placeholder.textContent='Sin foto';frame.replaceChildren(placeholder);}
        pet.parentElement.append(clone);added.push(clone);
      }
      const samples=[pet,...added];
      await until(()=>samples.every(card=>!card.querySelector('.pet-photo-large img')||(card.querySelector('.pet-photo-large img').complete&&card.querySelector('.pet-photo-large img').naturalWidth>0)));
      const sizes=samples.map(card=>{
        const box=card.getBoundingClientRect(),frame=card.querySelector('.pet-photo-large').getBoundingClientRect(),body=card.querySelector('.pet-card-body').getBoundingClientRect(),actions=card.querySelector('.pet-actions').getBoundingClientRect();
        return {width:frame.width,height:frame.height,left:frame.left-box.left,right:box.right-frame.right,top:frame.top-box.top,bottom:box.bottom-actions.bottom,body:body.top-box.top,gap:body.top-frame.bottom};
      });
      check(sizes.every(size=>Math.abs(size.width-sizes[0].width)<1&&Math.abs(size.height-size.width*3/4)<1),'Fotos verticales, horizontales, cuadradas y sin foto comparten un marco del mismo tamaño');
      check(sizes.every(size=>[size.left,size.right,size.top,size.bottom].every(margin=>Math.abs(margin-18)<1)&&Math.abs(size.gap-12)<1),'Todas las fichas conservan los mismos márgenes y separación entre foto e información');
      check(sizes.every(size=>Math.abs(size.body-sizes[0].body)<1),'La información empieza a la misma altura independientemente de la orientación');
      for(const card of samples.filter(card=>card.querySelector('.pet-photo-large img'))){
        const img=card.querySelector('.pet-photo-large img'),image=img.getBoundingClientRect(),frame=card.querySelector('.pet-photo-large').getBoundingClientRect(),style=getComputedStyle(img);
        check(style.objectFit==='contain'&&style.objectPosition==='50% 50%'&&['left','top'].every(edge=>Math.abs(image[edge]-frame[edge])<1)&&['right','bottom'].every(edge=>Math.abs(frame[edge]-image[edge])<1),'Cada foto se muestra completa y centrada dentro del mismo marco uniforme');
      }
      check(samples.every(card=>card.scrollWidth<=card.clientWidth)&&document.documentElement.scrollWidth<=innerWidth,'Las fichas se adaptan a la pantalla sin desbordamiento');
      added.forEach(card=>card.remove());pet.querySelector('.pet-photo-large img').src=originalPhoto;
    }
    await verifyUniformCards();
    const detailPet=mascotasUsuario.find(row=>row.id==='pet'),originalPhotos=detailPet.fotos;
    detailPet.fotos=[portrait,landscape];
    openPetDetail('pet');await until(()=>$('#detalle-mascota-foto > img').complete&&$('#detalle-mascota-foto > img').naturalWidth>0);
    check(!$('#detalle-mascota-nombre').textContent.includes('ID:'),'La ficha de mascota también oculta el ID');
    function fullDetailPhoto(){const box=$('#detalle-mascota-foto').getBoundingClientRect(),image=$('#detalle-mascota-foto > img').getBoundingClientRect(),controls=$('#detalle-mascota-foto .pet-carousel-controls').getBoundingClientRect();return image.left>=box.left-1&&image.right<=box.right+1&&image.top>=box.top-1&&image.bottom<=controls.top+1&&controls.bottom<=box.bottom+1&&getComputedStyle($('#detalle-mascota-foto > img')).objectFit==='cover';}
    check(fullDetailPhoto(),'Ver ficha rellena el recuadro con la foto vertical sin deformarla ni desbordarse');
    check($('#detalle-mascota-foto').getBoundingClientRect().height<=460,'La galería tiene una altura acotada y no crece con el tamaño original de la foto');
    $('#detalle-mascota-foto .pet-carousel-controls button:last-child').click();await until(()=>$('#detalle-mascota-foto > img').complete&&$('#detalle-mascota-foto > img').naturalWidth>0);
    check(fullDetailPhoto()&&$('#detalle-mascota-foto .pet-carousel-controls span').textContent==='2 / 2','La foto horizontal rellena el recuadro al avanzar en la galería');
    $('#detalle-mascota-foto').dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowLeft',bubbles:true,cancelable:true}));await until(()=>$('#detalle-mascota-foto > img').complete&&$('#detalle-mascota-foto > img').naturalWidth>0);
    check(fullDetailPhoto()&&$('#detalle-mascota-foto .pet-carousel-controls span').textContent==='1 / 2','La navegación con teclado conserva el ajuste de la fotografía');
    check($('#modal-detalle-mascota .modal-box').scrollWidth<=$('#modal-detalle-mascota .modal-box').clientWidth,'La ficha no tiene desbordamiento horizontal en escritorio o móvil');
    $('#modal-detalle-mascota').hidden=true;detailPet.fotos=originalPhotos;
    await openProfile();
    check($('#profile-email').disabled&&$('#profile-email').readOnly,'Correo de Información personal está deshabilitado y es de solo lectura');
    check(getComputedStyle($('#profile-email')).backgroundColor==='rgb(229, 231, 235)','El correo no editable se distingue con fondo gris');
    $('#profile-email').focus();check(document.activeElement!==$('#profile-email'),'El correo bloqueado no recibe edición por teclado');
    const emailStyle=getComputedStyle($('#profile-email'));
    check(emailStyle.cursor==='default'&&emailStyle.boxShadow==='none'&&emailStyle.outlineStyle==='none','El correo bloqueado no muestra cursor de prohibición ni resaltado rojo');
    check(!$('#profile-name').disabled&&!$('#profile-name').readOnly&&!$('#profile-phone').disabled&&!$('#profile-phone').readOnly,'Nombre y teléfono siguen siendo editables');
    $('#profile-name').value='Nombre actualizado';
    $('#profile-phone').value='9a12 34b5678';$('#profile-phone').dispatchEvent(new Event('input',{bubbles:true}));
    check($('#profile-phone').value==='912345678'&&$('#profile-phone').inputMode==='numeric'&&$('#profile-phone').maxLength===9,'El teléfono elimina letras y espacios y admite solo nueve dígitos');
    const letter=new InputEvent('beforeinput',{inputType:'insertText',data:'x',bubbles:true,cancelable:true});$('#profile-phone').dispatchEvent(letter);
    check(letter.defaultPrevented,'El teclado no permite escribir letras en el teléfono');
    submit('#profile-form');await until(()=>!$('#profile-save').disabled);
    check(currentUser.nombre==='Nombre actualizado'&&currentUser.telefono==='912345678'&&currentUser.email==='owner@test.cl','Guardar perfil actualiza nombre y teléfono y conserva el correo');
    selectAccountTab('security');
    check(!$('#account-security-pane').textContent.includes('Vista de prueba')&&!$('#account-security-pane').textContent.includes('123456')&&!$('#account-security-pane').textContent.includes('simulación'),'Seguridad no muestra textos ni códigos de demostración');
    check(accountSecurity.mode==='supabase','Seguridad carga el adaptador real de Supabase');
    await beginSecurity('password');
    check(securityTest.calls.some(call=>call[0]==='send'&&call[1]==='owner@test.cl'),'Cambiar contraseña solicita el correo de verificación a Auth');
    $('#security-code').value='123456';submit('#security-code-form');await until(()=>!securityBusy);
    check($('#security-change-form').hidden&&$('#security-message').classList.contains('error'),'El antiguo código de prueba no desbloquea el formulario');
    $('#security-code').value='809172';submit('#security-code-form');await until(()=>!securityBusy);
    check(!$('#security-password-fields').hidden&&$('#security-new-password').minLength===10,'OTP válido permite crear una contraseña con los requisitos vigentes');
    $('#security-new-password').value='NuevaClave123!';$('#security-confirm-password').value='NuevaClave123!';submit('#security-change-form');await until(()=>!securityBusy&&!currentUser);
    check($('#profile-modal').hidden&&$('#auth-error').textContent.includes('Contraseña actualizada'),'Cambio de contraseña finaliza y vuelve a iniciar sesión');
    check(securityTest.calls.some(call=>call[0]==='finish'&&call[2].body.action==='cerrar_sesiones'),'Las sesiones se cierran mediante la función autorizada');
    check(!JSON.stringify({...localStorage,...sessionStorage}).includes('NuevaClave123!'),'La contraseña nunca se guarda en el almacenamiento del navegador');
    await login();await openProfile();selectAccountTab('security');
    const recoveryEmailsBefore=securityTest.calls.filter(call=>call[0]==='send').length;await beginSecurity('email');
    check($('#security-code-form').hidden&&!$('#security-current-password-label').hidden&&$('#security-current-password').required,'Cambiar correo solicita la contraseña actual y no un código de recuperación');
    check(securityTest.calls.filter(call=>call[0]==='send').length===recoveryEmailsBefore,'Abrir Cambiar correo no envía mensajes de cambio de contraseña');
    $('#security-new-email').value='nuevo@test.cl';$('#security-current-password').value='incorrecta';submit('#security-change-form');await until(()=>!securityBusy);
    check($('#security-email-confirmation').hidden&&$('#security-message').textContent.includes('contraseña actual')&&!$('#security-current-password').value,'Una contraseña incorrecta no solicita cambio de correo y se limpia del formulario');
    $('#security-current-password').value='ActualClave123!';submit('#security-change-form');await until(()=>!securityBusy);
    check(securityTest.calls.filter(call=>call[0]==='send').length===recoveryEmailsBefore&&securityTest.calls.some(call=>call[0]==='update'&&call[1].email==='nuevo@test.cl'),'El cambio de correo usa updateUser para enviar su confirmación específica');
    check(!$('#security-email-confirmation').hidden&&currentUser.email==='owner@test.cl','El correo del perfil se conserva mientras falta confirmar el nuevo');
    $('#security-check-email').click();await until(()=>!securityBusy);check(currentUser&&$('#security-message').textContent.includes('pendiente'),'No anuncia éxito al comprobar un cambio todavía pendiente');
    $('#security-old-email-code').value='702915';$('#security-new-email-code').value='908172';submit('#security-email-confirmation');await until(()=>!securityBusy&&!currentUser);
    check($('#auth-error').textContent.includes('Correo actualizado')&&securityTest.calls.some(call=>call[0]==='finish'&&call[2].body.action==='sincronizar_correo'),'La confirmación completa sincroniza el correo desde el servidor y cierra sesión');
    await login();await openProfile();
    check(document.documentElement.scrollWidth<=innerWidth&&$('#profile-modal .modal-box').scrollWidth<=$('#profile-modal .modal-box').clientWidth,'Página y perfil se ajustan a escritorio y móvil sin desbordamiento');
    closeProfile();showView('mascotas');await refreshPetsView();await until(()=>document.querySelector('.pet-card-catalog .pet-photo-large img'));const finalPhoto=document.querySelector('.pet-card-catalog .pet-photo-large img');finalPhoto.src=portrait;await until(()=>finalPhoto.complete&&finalPhoto.naturalWidth>0);report();
  }catch(error){report(error);}
},100);
