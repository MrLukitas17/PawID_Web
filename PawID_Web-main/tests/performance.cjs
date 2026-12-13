const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const read=file=>fs.readFileSync(path.join(__dirname,'..',file),'utf8');
const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
function storeFixture(){
  const values=new Map([['pawid_server_session','session-a']]);
  const storage={getItem:key=>values.get(key)||null,setItem:(key,value)=>values.set(key,value),removeItem:key=>values.delete(key)};
  const requests=[];let sequence=0;
  const client={functions:{invoke:async(_name,{body,headers})=>{
    if(body.action==='health')return {data:{ok:true,ready:true,version:3}};
    if(body.action==='list-pets')return new Promise(resolve=>requests.push({resolve,token:headers['x-pawid-session'],sequence:++sequence}));
    return {data:{ok:true,pet:{id:'pet'}}};
  }}};
  const root={localStorage:storage};new Function('window',read('js/store.js'))(root);
  return {store:root.PawStore.create(client,{storage}),requests,storage,root,client};
}
function pickerFixture(){
  function element(){return {value:'',children:[],append(...items){this.children.push(...items);},replaceChildren(){this.children=[];},addEventListener(event,listener){this[event]=listener;}};}
  const root={},input=element(),box=element();
  new Function('window','document','URL',read('js/photos.js'))(root,{createElement:element},{createObjectURL:file=>'blob:'+file.name,revokeObjectURL(){}});
  const picker=root.PawPhotos.createPicker(input,box);
  input.files=['a','b','c','d'].map(name=>({name,type:'image/jpeg',size:10}));input.change();
  return {picker,root};
}
test('Consultas simultáneas de mascotas comparten una petición; después siempre vuelven al servidor',async()=>{
  const {store,requests}=storeFixture();await store.ready();
  const first=store.listPets(),second=store.listPets();await pause(0);assert.equal(requests.length,1);
  requests[0].resolve({data:{ok:true,items:[{id:'one'}]}});assert.deepEqual(await first,await second);
  const next=store.listPets();await pause(0);assert.equal(requests.length,2);requests[1].resolve({data:{ok:true,items:[]}});await next;
});
test('Dos sesiones nunca comparten una lectura y un 401 antiguo no cierra la nueva sesión',async()=>{
  const {store,requests,storage}=storeFixture();await store.ready();
  const first=store.listPets();const failed=assert.rejects(first);await pause(0);
  storage.setItem('pawid_server_session','session-b');const second=store.listPets();await pause(0);
  assert.equal(requests.length,2);assert.deepEqual(requests.map(row=>row.token),['session-a','session-b']);
  requests[0].resolve({error:{context:{status:401,json:async()=>({message:'Vencida'})}}});await failed;
  assert.equal(storage.getItem('pawid_server_session'),'session-b');requests[1].resolve({data:{ok:true,items:[{id:'b'}]}});assert.equal((await second)[0].id,'b');
});
test('Guardar una mascota obliga a consultar nuevamente aunque exista una lectura previa pendiente',async()=>{
  const {store,requests}=storeFixture();await store.ready();const old=store.listPets();await pause(0);
  await store.savePet('pet',{nombre:'Nuevo'});const current=store.listPets();await pause(0);assert.equal(requests.length,2);
  requests[1].resolve({data:{ok:true,items:[{nombre:'Nuevo'}]}});assert.equal((await current)[0].nombre,'Nuevo');requests[0].resolve({data:{ok:true,items:[{nombre:'Anterior'}]}});await old;
});
test('Un fallo de lectura se puede reintentar y no deja una respuesta fallida guardada',async()=>{
  const {store,requests}=storeFixture();await store.ready();const first=store.listPets(),failed=assert.rejects(first);await pause(0);
  requests[0].resolve({error:{context:{status:500,json:async()=>({message:'Fallo temporal'})}}});await failed;
  const next=store.listPets();await pause(0);assert.equal(requests.length,2);requests[1].resolve({data:{ok:true,items:[]}});await next;
});
test('Las fotos se suben de dos en dos, conservan el orden y un doble envío comparte la operación',async()=>{
  const {picker}=pickerFixture();let active=0,maximum=0,calls=0;
  const upload=async file=>{calls++;active++;maximum=Math.max(maximum,active);await pause(file.name==='a'?20:5);active--;return 'https://photos/'+file.name;};
  const first=picker.save(upload),second=picker.save(upload);assert.equal(first,second);
  assert.deepEqual(await first,['a','b','c','d'].map(name=>'https://photos/'+name));assert.equal(calls,4);assert.equal(maximum,2);
  await picker.save(upload);assert.equal(calls,4);
});
test('Una subida fallida espera a las fotos en curso y el reintento conserva las que ya se guardaron',async()=>{
  const {picker}=pickerFixture();const successful=[];let running=0;
  await assert.rejects(picker.save(async file=>{running++;try{if(file.name==='a')throw Error('Fallo');await pause(10);successful.push(file.name);return 'https://photos/'+file.name;}finally{running--;}}),/Fallo/);
  assert.equal(running,0);assert.deepEqual(successful,['b']);
  const retried=[];const urls=await picker.save(async file=>{retried.push(file.name);return 'https://photos/'+file.name;});
  assert.deepEqual(retried,['a','c','d']);assert.deepEqual(urls,['a','b','c','d'].map(name=>'https://photos/'+name));
});
test('Un PNG con control de animación conserva su archivo sin decodificarlo ni perder fotogramas',async()=>{
  const {root}=pickerFixture();let decoded=0;const bytes=new Uint8Array(40),data=new DataView(bytes.buffer);
  data.setUint32(8,8);bytes.set([97,99,84,76],12);
  root.File=function(){};root.createImageBitmap=async()=>{decoded++;throw Error('No debería decodificarse');};
  const file={type:'image/png',size:500000,arrayBuffer:async()=>bytes.buffer};
  assert.equal(await root.PawPhotos.prepareUpload(file),file);assert.equal(decoded,0);
});
test('La capa de subidas utiliza el archivo preparado sin cambiar el protocolo de autorización',async()=>{
  const {store,root,client}=storeFixture();let prepared=0,uploaded;
  root.PawPhotos={prepareUpload:async file=>{prepared++;assert.equal(file.name,'original.jpg');return {name:'foto.jpg',size:200,type:'image/jpeg'};}};
  const original=client.functions.invoke;
  client.functions.invoke=async(name,options)=>{if(options.body.action!=='prepare-photo-upload')return original(name,options);assert.deepEqual(options.body,{action:'prepare-photo-upload',name:'foto.jpg',size:200,type:'image/jpeg'});return {data:{ok:true,bucket:'mascotas-fotos',path:'owner/photo.jpg',token:'signed',url:'https://photos/photo.jpg'}};};
  client.storage={from:bucket=>{assert.equal(bucket,'mascotas-fotos');return {uploadToSignedUrl:async(p,token,file)=>{assert.equal(p,'owner/photo.jpg');assert.equal(token,'signed');uploaded=file;return {error:null};}};}};
  assert.equal(await store.uploadPhoto({name:'original.jpg',size:2000,type:'image/jpeg'}),'https://photos/photo.jpg');assert.equal(prepared,1);assert.equal(uploaded.size,200);
});
