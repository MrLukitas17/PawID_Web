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
    socket.addEventListener('message',event=>{const message=JSON.parse(event.data);if(message.method==='Runtime.exceptionThrown')console.error(JSON.stringify(message.params.exceptionDetails));});
    await call('Page.enable');await call('Runtime.enable');await call('Page.bringToFront');await call('Emulation.setFocusEmulationEnabled',{enabled:true});


    const mock=fs.readFileSync(path.join(stage,'tests/performance-registration-mocks.js'),'utf8');
    const {bundle}=require('./articulos-fixtures.cjs').prepare(stage);
    const registerHTML=bundle('registrar-mascota',mock).replace('location.href = "/templates/index.html#mascotas";','window.registrationDestination = "/templates/index.html#mascotas";');
    const photoData='data:image/png;base64,'+fs.readFileSync(path.join(stage,'img/adopciones-companeros.png')).toString('base64');
    const reports=[];
    for(const width of [1280,390]){
      await call('Emulation.setDeviceMetricsOverride',{width,height:960,deviceScaleFactor:1,mobile:false});
      await call('Page.navigate',{url:pathToFileURL(path.join(artifacts,'articles-review.html')).href});
      await ready('document.querySelector("#article-test-public")?.contentWindow.PawArticles');
      const report=await run(async(photoData,registerHTML)=>{
        const pw=document.querySelector('#article-test-public').contentWindow,pd=pw.document,checks=[];
        const check=(value,label)=>{if(!value)throw Error(label);checks.push(label);};
        const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
        const until=async fn=>{for(let i=0;i<250;i++){if(fn())return;await wait(20);}throw Error('No terminó la operación de rendimiento.');};
        await pw.PawArticles.ready;await pw.PawArticles.refresh();
        check(pw.eval('typeof pawStore')!=='undefined','La aplicación está cargada: '+(pd.querySelector('#browser-check-results')?.textContent||'sin diagnóstico'));
        const article=pd.querySelector('#home-articles .pet-guide'),before=pw.articlesTest.requests.length;
        pw.dispatchEvent(new pw.Event('focus'));pd.dispatchEvent(new pw.Event('visibilitychange'));pd.querySelector('#view-inicio').classList.add('active-view');
        await wait(180);
        check(pw.articlesTest.requests.length-before===1,'Foco, visibilidad y navegación coincidentes producen una sola lectura de artículos');
        check(pd.querySelector('#home-articles .pet-guide')===article,'Una lectura sin cambios conserva las tarjetas y evita volver a cargar sus imágenes');
        await pw.eval('(async()=>{currentUser=await pawStore.login("owner@test.cl","prueba-local");updateSessionUI();return refreshPetsView();})()');
        await until(()=>pd.querySelector('.pet-card-catalog'));
        await pw.eval('window.performancePetReads=0;const previousPerformanceInvoke=mockClient.functions.invoke;mockClient.functions.invoke=async function(name,options){if(options.body.action==="list-pets"){window.performancePetReads++;await new Promise(resolve=>setTimeout(resolve,60));}return previousPerformanceInvoke.call(this,name,options);};showView("inicio");');
        const pet=pd.querySelector('.pet-card-catalog');
        pw.eval('showView("mascotas")');
        check(pd.querySelector('.pet-card-catalog')===pet,'Cambiar a Mis Mascotas conserva las fichas visibles mientras consulta datos nuevos');
        await wait(160);check(pw.performancePetReads===1,'Entrar en Mis Mascotas no repite la consulta por el cambio de hash');
        const pending=pw.eval('refreshPetsView()');pw.eval('currentUser=null;updateSessionUI()');await pending;
        check(!pd.querySelector('.pet-card-catalog')&&pd.querySelector('#mascotas-panel').hidden,'Una respuesta tardía de mascotas no reaparece después de cerrar la sesión');
        const blob=await(await pw.fetch(photoData)).blob(),original=new pw.File([blob],'primera.png',{type:'image/png'});
        const optimized=await pw.PawPhotos.prepareUpload(original),bitmap=await pw.createImageBitmap(optimized);
        check(optimized.type==='image/webp'&&optimized.size<original.size*.9&&bitmap.width===1254&&bitmap.height===1254,'La fotografía PNG se hace más ligera conservando dimensiones y transparencia');bitmap.close();
        check(await pw.PawPhotos.prepareUpload(original)===optimized,'Reintentar utiliza la foto ya preparada sin volver a comprimirla');
        const canvas=pd.createElement('canvas');canvas.width=2400;canvas.height=1800;
        const ctx=canvas.getContext('2d'),pixels=ctx.createImageData(2400,1800);let state=1234;
        for(let i=0;i<pixels.data.length;i+=4){state=(Math.imul(1664525,state)+1013904223)>>>0;pixels.data[i]=state&255;pixels.data[i+1]=(state>>>8)&255;pixels.data[i+2]=(state>>>16)&255;pixels.data[i+3]=255;}
        ctx.putImageData(pixels,0,0);const jpeg=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',.95));
        const large=new pw.File([jpeg],'camara.jpg',{type:'image/jpeg'}),smaller=await pw.PawPhotos.prepareUpload(large),resized=await pw.createImageBitmap(smaller);
        check(smaller.size<large.size*.9&&resized.width===2048&&resized.height===1536,'Una foto grande de cámara reduce su peso y mantiene su proporción');resized.close();canvas.width=canvas.height=1;
        const gif=new pw.File([new Uint8Array(500000)],'animacion.gif',{type:'image/gif'});
        check(await pw.PawPhotos.prepareUpload(gif)===gif,'Las animaciones y los formatos que no se optimizan conservan el archivo original');
        const decode=pw.createImageBitmap;pw.createImageBitmap=async()=>{throw Error('Formato no compatible');};
        const unsupported=new pw.File([blob],'sin-decodificador.png',{type:'image/png'});
        check(await pw.PawPhotos.prepareUpload(unsupported)===unsupported,'Si el navegador no puede optimizar una foto, se conserva para la subida normal');pw.createImageBitmap=decode;
        const registration=document.createElement('iframe');registration.style.cssText='position:absolute;top:0;left:0;width:100%;height:100vh;z-index:5';registration.srcdoc=registerHTML;document.body.append(registration);
        await until(()=>registration.contentWindow.registrationTest&&registration.contentDocument.querySelector('#register-pet-card')&&!registration.contentDocument.querySelector('#register-pet-card').hidden);
        const rw=registration.contentWindow,rd=rw.document,dt=new rw.DataTransfer();
        dt.items.add(new rw.File([blob],'primera.png',{type:'image/png'}));dt.items.add(new rw.File([blob],'segunda.png',{type:'image/png'}));
        rd.querySelector('#inputFoto').files=dt.files;rd.querySelector('#inputFoto').dispatchEvent(new rw.Event('change'));
        rd.querySelector('#nombre').value='Mascota de prueba';rd.querySelector('#especie').value='Perro';rd.querySelector('#raza').value='Mestizo';rd.querySelector('#fechaNacimiento').value='2024-01-01';
        const submit=()=>rd.querySelector('#formMascota').dispatchEvent(new rw.Event('submit',{bubbles:true,cancelable:true}));
        rw.registrationTest.failNext=true;submit();await until(()=>!rd.querySelector('#btnGuardar').disabled&&!rd.querySelector('#mensajeEstado').hidden);
        check(!rw.registrationTest.created.length&&rw.registrationTest.active===0,'Un error de subida conserva el formulario y espera las fotos que están en curso');
        submit();submit();await until(()=>rw.registrationDestination);
        check(rw.registrationTest.created.length===1,'Un doble envío registra una sola mascota');
        const created=rw.registrationTest.created[0],names=created.fotos.map(url=>rw.registrationTest.files.find(file=>file.url===url).name);
        check(names.join()==='primera.webp,segunda.webp'&&rw.registrationTest.uploads===3,'El reintento mantiene el orden y no repite la fotografía guardada');
        check(rw.registrationTest.files.every(file=>file.size<blob.size*.9)&&created.nombre==='Mascota de prueba'&&created.especie==='Perro','El registro real del formulario envía fotos más pequeñas y conserva los datos de la mascota');
        check(rw.registrationDestination==='/templates/index.html#mascotas'&&rw.sessionStorage.getItem('mensaje_exito_mascota'),'El guardado correcto vuelve a Mis Mascotas con su mensaje de éxito');
        check(rd.documentElement.scrollWidth<=innerWidth,'El formulario conserva su ajuste en escritorio y móvil');
        registration.remove();
        return {checks,png:{before:original.size,after:optimized.size},jpeg:{before:large.size,after:smaller.size},petReads:pw.performancePetReads};
      },photoData,registerHTML);
      reports.push({width,...report});console.log(JSON.stringify({width,ok:true,...report}));
    }
    fs.writeFileSync(path.join(artifacts,'performance-resultados.json'),JSON.stringify({ok:true,reports},null,2));
  }finally{if(call)await call('Browser.close').catch(()=>{});else browser.kill();socket?.close();}
})().catch(error=>{console.error(error.stack);process.exitCode=1;});
