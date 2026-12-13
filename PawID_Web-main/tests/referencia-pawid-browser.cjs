const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),assert=require('node:assert/strict');
const {spawn}=require('node:child_process'),{pathToFileURL}=require('node:url');
const stage=path.resolve(__dirname,'..'),artifacts=path.join(stage,'tests/browser-artifacts');
const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const img=name=>'data:image/png;base64,'+fs.readFileSync(path.join(stage,'img',name)).toString('base64');
const dog=img('pluto.png'),cat=img('nelson.png');
const posts=[
  {id:'max',ownerId:'other',name:'Max',species:'Perro',breed:'Mestizo',age:'2 años',images:[dog],image:dog,description:'Cariñoso, sociable y juguetón.',size:'Mediano',comuna:'Maipú',region:'Región Metropolitana de Santiago',adopted:false,created_at:'2026-11-27'},
  {id:'luna',ownerId:'other',name:'Luna',species:'Gato',breed:'Común europeo',age:'8 meses',images:[cat],image:cat,description:'Tranquila y muy regalona.',size:'Pequeño',comuna:'Macul',region:'Región Metropolitana de Santiago',adopted:false,created_at:'2026-11-26'},
  {id:'milo',ownerId:'other',name:'Milo',species:'Perro',breed:'Mestizo',age:'4 meses',images:[dog],image:dog,description:'Curioso y lleno de energía.',size:'Pequeño',comuna:'Puente Alto',region:'Región Metropolitana de Santiago',adopted:false,created_at:'2026-11-25'}
];
const homes=[
  {id:'home-1',ownerId:'owner',name:'Un hogar con cariño',description:'Un espacio tranquilo y seguro.',species:'Perro',size:'Mediano',comuna:'Santiago',region:'Región Metropolitana de Santiago',availability:'Disponible'},
  {id:'home-2',ownerId:'other',name:'Casa de acogida',description:'Casa con patio y compañía.',species:'Gato',size:'Pequeño',comuna:'Maipú',region:'Región Metropolitana de Santiago',availability:'Disponible'},
  {id:'home-3',ownerId:'other',name:'Familia temporal',description:'Cuidado y atención durante su estadía.',species:'Gato',size:'Pequeño',comuna:'Pucón',region:'Región de La Araucanía',availability:'Disponible'},
  {id:'home-4',ownerId:'other',name:'Tiempo y compañía',description:'Acompañamos a tu mascota.',species:'Hámster',size:'Pequeño',comuna:'Andacollo',region:'Región de Coquimbo',availability:'Disponible'}
];
(async()=>{
  const profile=fs.mkdtempSync(path.join(os.tmpdir(),'pawid-references-'));
  const browser=spawn('C:/Program Files/Google/Chrome/Application/chrome.exe',['--headless=new','--disable-gpu','--disable-background-networking','--no-first-run','--no-default-browser-check','--hide-scrollbars','--allow-file-access-from-files','--remote-debugging-port=0','--user-data-dir='+profile,'about:blank'],{windowsHide:true,stdio:'ignore'});
  let call,socket;
  try {
    const portFile=path.join(profile,'DevToolsActivePort');
    for(let i=0;i<100&&!fs.existsSync(portFile);i++)await pause(100);
    const port=fs.readFileSync(portFile,'utf8').split('\n')[0];
    const targets=await(await fetch('http://127.0.0.1:'+port+'/json/list')).json();
    socket=new WebSocket(targets.find(target=>target.type==='page').webSocketDebuggerUrl);
    await new Promise((resolve,reject)=>{socket.addEventListener('open',resolve,{once:true});socket.addEventListener('error',reject,{once:true});});
    const pending=new Map();let sequence=0;
    socket.addEventListener('message',event=>{const response=JSON.parse(event.data),request=pending.get(response.id);if(request){pending.delete(response.id);clearTimeout(request.timer);response.error?request.reject(Error(response.error.message)):request.resolve(response.result);}});
    call=(method,params={})=>new Promise((resolve,reject)=>{const id=++sequence,timer=setTimeout(()=>{pending.delete(id);reject(Error(method+' timeout'));},15000);pending.set(id,{resolve,reject,timer});socket.send(JSON.stringify({id,method,params}));});
    const evaluate=async expression=>{const response=await call('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(response.exceptionDetails)throw Error(JSON.stringify(response.exceptionDetails));return response.result.value;};
    const ready=async expression=>{for(let i=0;i<100;i++){if(await evaluate(expression))return;await pause(100);}throw Error('No terminó de cargar: '+expression);};
    const run=async(fn,...args)=>evaluate("window.eval("+JSON.stringify('('+fn.toString()+')('+args.map(arg=>JSON.stringify(arg)).join(',')+')')+")");
    await call('Page.enable');await call('Runtime.enable');await call('Page.bringToFront');await call('Emulation.setFocusEmulationEnabled',{enabled:true});
    const reports=[];
    for(const width of (process.argv.includes('--mobile')?[390]:[1672,1280,768,390])){
      const fixtureWidth=1280;
      await call('Emulation.setDeviceMetricsOverride',{width,height:960,deviceScaleFactor:1,mobile:false});
      await call('Page.navigate',{url:pathToFileURL(path.join(artifacts,'ui-content-'+fixtureWidth+'.html')).href});
      await ready("Boolean(document.querySelector('#browser-check-results')?.textContent)");
      const originalReport=await evaluate("JSON.parse(document.querySelector('#browser-check-results').textContent)");
      assert.ok(originalReport.ok,originalReport.error);
      await run(async(postRows,homeRows,dogPhoto)=>{
        closeProfile();document.querySelectorAll('.modal').forEach(modal=>{modal.hidden=true;});
        currentUser=await pawStore.login('owner@test.cl','password');localStorage.setItem('pawid_user',JSON.stringify(currentUser));updateSessionUI();
        localStorage.setItem('pawid_test_posts',JSON.stringify(postRows));localStorage.setItem('pawid_test_homes',JSON.stringify(homeRows));
        const pets=JSON.parse(localStorage.getItem('pawid_test_pets'));pets[0]={...pets[0],nombre:'Daisy',especie:'Perro',raza:'Pug Carlino',foto_path:dogPhoto,fotos:[dogPhoto],fecha_nacimiento:'2024-02-08'};localStorage.setItem('pawid_test_pets',JSON.stringify(pets));
        await loadAdoptions();await refreshPetsView();await document.fonts.ready;
      },posts,homes,dog);
      await pause(150);
      const checks=await run(async()=>{
        const checks=[],check=(value,label)=>{if(!value)throw Error(label);checks.push(label);};
        const $=selector=>document.querySelector(selector),wait=()=>new Promise(resolve=>setTimeout(resolve,50));
        check(document.fonts.check('900 16px "Nunito Sans"'),'La tipografía local está cargada');
        check(document.querySelectorAll('.main-nav .nav-link svg').length===4,'Las cuatro rutas mantienen sus iconos');
        $('.nav-link[data-view="inicio"]').click();
        check($('#view-inicio').classList.contains('active-view')&&$('.main-nav .active').dataset.view==='inicio','La navegación conserva las vistas y el estado activo');
        check(getComputedStyle($('.main-nav .active')).backgroundImage.includes('linear-gradient'),'La pestaña activa tiene el acabado menta');
        check($('.guide-poster-law > .guide-pillars').children.length===3&&$('.guide-poster-law > .guide-pillars').textContent.includes('Educación de la ciudadanía'),'Los tres ejes de tenencia responsable se muestran sin abrir el desplegable');
        $('.guide-poster-law summary').click();check($('.guide-poster-law details').open,'Los detalles de la Ley se despliegan');$('.guide-poster-law summary').click();
        showView('mascotas');await wait();
        check($('.pawid-site-footer').getClientRects().length===0,'Mis Mascotas no muestra el pie exclusivo de Inicio');
        check($('.pet-actions [data-view-pet] svg')&&$('.pet-actions [data-edit-pet] svg')&&$('.pet-actions [data-delete-pet] svg'),'Los botones de la mascota conservan acciones e iconos');
        showView('hogares');await wait();
        check($('.home-banner-art img').naturalWidth>0,'La cabecera de hogares carga la fotografía');
        check(document.querySelectorAll('.home-card').length===4&&document.querySelectorAll('.home-avatar svg').length===4,'Las fichas muestran casas, sin sustituir datos');
        check([...document.querySelectorAll('.home-meta .tag')].every(tag=>tag.querySelector('svg')),'Especie, tamaño y ubicación conservan sus etiquetas');
        const bookmark=$('.home-bookmark');bookmark.click();check(bookmark.getAttribute('aria-pressed')==='true','Guardar un hogar cambia su marcador');
        renderHomes();await wait();check($('.home-bookmark').getAttribute('aria-pressed')==='true','El marcador se conserva al actualizar las fichas');
        $('.home-bookmark').click();check($('.home-bookmark').getAttribute('aria-pressed')==='false','Se puede retirar un hogar de guardados');
        $('#home-sort').value='name';$('#home-sort').dispatchEvent(new Event('change'));await wait();check($('.home-card h3').textContent==='Casa de acogida','El orden alfabético funciona con los datos actuales');
        $('#home-sort').value='recent';$('#home-sort').dispatchEvent(new Event('change'));await wait();check($('.home-card h3').textContent==='Un hogar con cariño','Más recientes conserva el orden del servidor');
        $('.home-card [data-view-home] svg').dispatchEvent(new MouseEvent('click',{bubbles:true}));check(!$('#home-detail-modal').hidden&&$('#home-detail-name').textContent==='Un hogar con cariño','El icono Ver ficha abre el detalle original');$('#home-detail-modal').hidden=true;
        $('#home-show-mine').click();await wait();check(document.querySelectorAll('.home-card').length===1&&$('[data-toggle-home]')&&$('[data-edit-publication]')&&$('[data-delete-publication]'),'Mis publicaciones conserva las operaciones del propietario');$('#home-show-all').click();await wait();
        const toggle=$('.pawid-notifications-toggle');toggle.click();check(!$('.pawid-notifications-panel').hidden&&$('.pawid-notifications-summary').textContent.includes('4 hogares'),'La campana refleja publicaciones reales del listado');
        check($('.pawid-notification-dot').hidden,'Abrir las novedades las marca como vistas');document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}));check($('.pawid-notifications-panel').hidden,'Escape cierra las novedades');
        return checks;
      });
      reports.push({width,checks:checks.length,results:checks});
      for(const view of ['inicio','mascotas','adopciones','hogares']){
        await run(name=>{showView(name);scrollTo({top:0,behavior:'instant'});document.activeElement?.blur();},view);await pause(120);
        const metrics=await run(()=>({width:innerWidth,content:document.documentElement.scrollWidth,height:document.documentElement.scrollHeight,nav:document.querySelector('.main-nav').getBoundingClientRect().toJSON(),title:document.querySelector('.active-view h1')?.textContent}));
        if(metrics.content>width) console.log(JSON.stringify(await run(()=>[...document.querySelectorAll('body *')].filter(element=>{const r=element.getBoundingClientRect();return r.width>0&&(r.right>innerWidth+.05||r.left<-.05);}).map(element=>({tag:element.tagName,id:element.id,className:element.className,bounds:element.getBoundingClientRect().toJSON()})).slice(0,20))));
        const height=Math.max(960,metrics.height);
        const screenshot=await call('Page.captureScreenshot',{format:'png',captureBeyondViewport:true,clip:{x:0,y:0,width,height,scale:1}});
        fs.writeFileSync(path.join(artifacts,'referencia-'+view+'-'+width+'.png'),Buffer.from(screenshot.data,'base64'));
        console.log(JSON.stringify({view,...metrics}));
        assert.ok(metrics.content<=width,'Desbordamiento en '+view+' a '+width+': '+metrics.content);
      }
    }
    fs.writeFileSync(path.join(artifacts,'referencias-resultados.json'),JSON.stringify({ok:true,reports},null,2));
    console.log(JSON.stringify({ok:true,checks:reports.reduce((sum,row)=>sum+row.checks,0),widths:reports.map(row=>row.width)}));
  }finally{if(call)await call('Browser.close').catch(()=>{});else browser.kill();socket?.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
