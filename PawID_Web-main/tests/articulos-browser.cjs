const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {spawn}=require('node:child_process'),{pathToFileURL}=require('node:url');
const stage=path.resolve(__dirname,'..'),artifacts=path.join(stage,'tests/browser-artifacts');
const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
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

    require('./articulos-fixtures.cjs').prepare(stage);
    const reports=[];
    for(const width of [1280,390]){
      await call('Emulation.setDeviceMetricsOverride',{width,height:960,deviceScaleFactor:1,mobile:false});
      await call('Page.navigate',{url:pathToFileURL(path.join(artifacts,'articles-review.html')).href});
      await ready("document.querySelector('#article-test-admin')?.contentWindow.adminTest&&document.querySelector('#article-test-public')?.contentWindow.PawArticles&&!document.querySelector('#article-test-admin').contentDocument.querySelector('#admin-login-fields').disabled");
      const checks=await run(async()=>{
        const aw=document.querySelector('#article-test-admin').contentWindow,pw=document.querySelector('#article-test-public').contentWindow,ad=aw.document,pd=pw.document,results=[];
        const check=(value,label)=>{if(!value)throw Error(label);results.push(label);};
        const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
        const until=async fn=>{for(let i=0;i<150;i++){if(fn())return;await wait(20);}throw Error('No finalizo la operacion');};
        const set=(id,value)=>{const field=ad.getElementById(id);field.value=value;field.dispatchEvent(new aw.Event('input',{bubbles:true}));};
        const submit=()=>ad.querySelector('#admin-article-form').dispatchEvent(new aw.Event('submit',{bubbles:true,cancelable:true}));
        const saved=()=>until(()=>!ad.querySelector('#admin-article-dialog').open&&ad.querySelector('#admin-loading').hidden);
        const refresh=()=>pw.PawArticles.refresh();
        const edit=id=>ad.querySelector('[data-record-id="'+id+'"] [data-action="edit"]').click();
        await pw.PawArticles.ready;await refresh();
        check(pd.querySelectorAll('#home-articles .pet-guide').length===2,'El inicio anonimo muestra las dos tarjetas publicadas y excluye el borrador');
        check(pd.querySelectorAll('.guide-poster-law > ol > li').length===3&&pd.querySelectorAll('.guide-poster-register > ol > li').length===3,'Las tarjetas originales conservan los tres pasos y el diseno');
        check([...pd.querySelectorAll('#home-articles .guide-direct-link')].every(link=>link.rel.includes('noopener')&&link.protocol==='https:'),'Los enlaces oficiales abren con proteccion de nueva pestana');
        ad.querySelector('#admin-email').value='admin@example.test';ad.querySelector('#admin-password').value='prueba-local';ad.querySelector('#admin-login-form').dispatchEvent(new aw.Event('submit',{bubbles:true,cancelable:true}));
        await until(()=>!ad.querySelector('#admin-dashboard').hidden);
        ad.querySelector('.admin-nav [data-section="articulos"]').click();await until(()=>!ad.querySelector('#admin-records-view').hidden&&ad.querySelector('#admin-loading').hidden);
        check(ad.querySelectorAll('#admin-records .admin-record-card').length===3,'El administrador ve los publicados del inicio y los borradores');
        const law=aw.adminTest.articles.find(row=>row.clave==='ley-cholito');
        edit(law.id);check(ad.querySelector('#admin-article-source').value===law.url_fuente,'Editar recupera el enlace del articulo existente');
        set('admin-article-name','Ley Cholito actualizada');set('admin-article-source','https://registratumascota.cl/preguntas_frecuentes.xhtml');submit();await saved();
        pw.dispatchEvent(new pw.Event('focus'));await until(()=>pd.querySelector('.guide-poster-law h3')?.textContent==='Ley Cholito actualizada');
        check(law.clave==='ley-cholito'&&pd.querySelector('.guide-poster-law .guide-direct-link').href===law.url_fuente,'Al volver al inicio aparecen el titulo y enlace actualizados sin cambiar la identidad de la tarjeta');
        ad.querySelector('#admin-new-article').click();set('admin-article-name','Acompana a tu mascota');set('admin-article-content','Informacion de cuidado.\n\nUn articulo nuevo.');set('admin-article-source','https://registratumascota.cl/');ad.querySelector('#admin-article-published').checked=true;submit();await saved();await refresh();
        const created=aw.adminTest.articles.find(row=>row.titulo==='Acompana a tu mascota');
        check(created&&pd.querySelector('[data-article-id="'+created.id+'"]'),'Un articulo nuevo publicado aparece en el inicio');
        edit(created.id);ad.querySelector('#admin-article-published').checked=false;submit();await saved();await refresh();
        check(!pd.querySelector('[data-article-id="'+created.id+'"]')&&aw.adminTest.articles.includes(created),'Guardar borrador retira el articulo publico y lo conserva en administracion');
        edit(created.id);ad.querySelector('#admin-article-published').checked=true;submit();await saved();await refresh();
        check(pd.querySelector('[data-article-id="'+created.id+'"]'),'Volver a publicar recupera el articulo en Inicio');
        ad.querySelector('[data-record-id="'+created.id+'"] [data-action="delete"]').click();ad.querySelector('#admin-confirm-cancel').click();
        check(aw.adminTest.articles.includes(created),'Cancelar la eliminacion conserva el articulo');
        ad.querySelector('[data-record-id="'+created.id+'"] [data-action="delete"]').click();ad.querySelector('#admin-confirm-delete').click();await until(()=>!ad.querySelector('#admin-confirm-dialog').open&&ad.querySelector('#admin-loading').hidden);await refresh();
        check(!pd.querySelector('[data-article-id="'+created.id+'"]')&&aw.adminTest.calls.some(row=>row.body.action==='eliminar_articulo'&&row.body.id===created.id&&row.body.confirmar===true),'Confirmar elimina el articulo del panel y del inicio');
        ad.querySelector('#admin-new-article').click();set('admin-article-name','Enlace inseguro');set('admin-article-content','Contenido');set('admin-article-source','javascript:alert(1)');const calls=aw.adminTest.calls.length;submit();await wait(30);
        check(!ad.querySelector('#admin-article-source').validity.valid&&aw.adminTest.calls.length===calls,'El enlace ejecutable se rechaza antes de enviar la operacion');
        set('admin-article-source','data:image/png;base64,aGVsbG8=');submit();await wait(30);
        check(!ad.querySelector('#admin-article-source').validity.valid&&ad.querySelector('#admin-article-link-preview').hidden&&aw.adminTest.calls.length===calls,'Una imagen incrustada tampoco se acepta como enlace de articulo');ad.querySelector('#admin-article-close').click();
        const attack={id:'attack',titulo:'<img src=x onerror=alert(1)>',contenido:'Texto\n\n<script>window.__xss=true</script>',publicado:true,url_fuente:'javascript:alert(1)',imagen_url:'javascript:alert(1)'};aw.adminTest.articles.push(attack);await refresh();
        const attackCard=pd.querySelector('[data-article-id="attack"]');check(attackCard.textContent.includes('<img')&&!attackCard.querySelector('img,script,a.guide-direct-link')&&!pw.__xss,'El contenido y los enlaces manipulados no ejecutan HTML ni JavaScript');aw.adminTest.articles.splice(aw.adminTest.articles.indexOf(attack),1);
        const registry=aw.adminTest.articles.find(row=>row.clave==='registro-nacional');ad.querySelector('[data-record-id="'+registry.id+'"] [data-action="delete"]').click();ad.querySelector('#admin-confirm-delete').click();await until(()=>!ad.querySelector('#admin-confirm-dialog').open&&ad.querySelector('#admin-loading').hidden);await refresh();
        check(!pd.querySelector('.guide-poster-register'),'Eliminar una tarjeta inicial no la resucita desde HTML fijo');
        edit(law.id);ad.querySelector('#admin-article-published').checked=false;submit();await saved();await refresh();
        check(!pd.querySelector('#home-articles .pet-guide')&&!pd.querySelector('#home-articles-status').hidden&&pd.querySelector('#home-articles-status').textContent.includes('publicados'),'Sin publicados se muestra el estado vacio y no contenido antiguo');
        pw.articlesTest.fail=true;await refresh();check(!pd.querySelector('#home-articles-retry').hidden&&!pd.querySelector('#home-articles .pet-guide'),'Un fallo de lectura muestra reintentar y no conserva articulos despublicados');pw.articlesTest.fail=false;pd.querySelector('#home-articles-retry').click();await until(()=>pd.querySelector('#home-articles-retry').hidden&&pd.querySelector('#home-articles').getAttribute('aria-busy')==='false');
        check(!pd.querySelector('#home-articles .pet-guide'),'Reintentar respeta que no hay articulos publicados');
        check(pw.articlesTest.requests.every(row=>row.method==='GET'&&row.credentials==='omit'&&!Object.hasOwn(row.headers,'Authorization')),'La lectura publica no recibe el JWT ni la sesion administrativa');
        check(pd.documentElement.scrollWidth<=innerWidth&&ad.documentElement.scrollWidth<=innerWidth,'El inicio y el panel no tienen desbordamiento horizontal');
        return results;
      });
      reports.push({width,checks:checks.length,results:checks});console.log(JSON.stringify({width,ok:true,checks:checks.length}));
      const seeds=JSON.parse(fs.readFileSync(path.join(stage,'tests/fixtures/articulos-inicio.json'),'utf8'));
      await run(async seeds=>{const aw=document.querySelector('#article-test-admin').contentWindow,pw=document.querySelector('#article-test-public').contentWindow;aw.adminTest.articles=seeds.map((row,index)=>({...row,id:'20000000-0000-4000-8000-'+String(index+1).padStart(12,'0'),created_at:'2026-12-02',updated_at:'2026-12-02'}));aw.document.querySelector('#admin-refresh').click();await pw.PawArticles.refresh();},seeds);
      await pause(80);
      for(const view of ['public','admin']){
        await run(view=>{document.querySelector('#article-test-admin').style.left=view==='admin'?'0px':'-20000px';document.querySelector('#article-test-public').style.left=view==='public'?'0px':'-20000px';if(view==='public'){const pw=document.querySelector('#article-test-public').contentWindow;pw.scrollTo({top:pw.document.querySelector('.pet-guides').offsetTop-90,behavior:'instant'});}},view);
        const shot=await call('Page.captureScreenshot',{format:'png',captureBeyondViewport:true,clip:{x:0,y:0,width,height:960,scale:1}});
        fs.writeFileSync(path.join(artifacts,'articulos-'+view+'-'+width+'.png'),Buffer.from(shot.data,'base64'));
      }
    }
    fs.writeFileSync(path.join(artifacts,'articulos-resultados.json'),JSON.stringify({ok:true,reports},null,2));
  }finally{if(call)await call('Browser.close').catch(()=>{});else browser.kill();socket?.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
