const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {webURL,publishedRows,parseContent,createReader}=require('../js/articulos-sitio.js');
const seeds=JSON.parse(fs.readFileSync(path.join(__dirname,'fixtures/articulos-inicio.json'),'utf8'));
test('Las dos tarjetas existentes conservan sus pasos, estado y enlaces oficiales',()=>{
  assert.equal(seeds.length,2);
  assert.deepEqual(seeds.map(row=>row.clave),['ley-cholito','registro-nacional']);
  for(const row of seeds){assert.equal(row.publicado,true);assert.equal(parseContent(row.contenido).steps.length,3);assert.equal(new URL(row.url_fuente).protocol,'https:');assert.ok(parseContent(row.contenido).rest.length);}
});
test('Los enlaces rechazan código, rutas relativas, credenciales y valores que no son texto',()=>{
  for(const url of ['javascript:alert(1)','data:text/html,test','//evil.test','/ruta','https://u:p@ejemplo.cl/',{},'https://ejemplo.cl/'+ 'a'.repeat(2048)])assert.equal(webURL(url),'');
  assert.equal(webURL(' https://registratumascota.cl '),'https://registratumascota.cl/');
});
test('El lector público solo solicita columnas de artículos publicados y no adjunta sesiones',async()=>{
  let request;
  const read=createReader({url:'https://proyecto.supabase.co',key:'public-test-key',fetcher:async(url,options)=>{request={url:new URL(url),options};return {ok:true,json:async()=>[{...seeds[0],id:'public-id'}]};}});
  const rows=await read();assert.equal(rows.length,1);
  assert.equal(request.url.pathname,'/rest/v1/articulos_sitio');assert.equal(request.url.searchParams.get('publicado'),'eq.true');
  assert.equal(request.options.method,'GET');assert.equal(request.options.credentials,'omit');assert.equal(request.options.cache,'no-store');
  assert.deepEqual(request.options.headers,{apikey:'public-test-key',Accept:'application/json'});
  assert.ok(!request.url.searchParams.get('select').includes('*'));assert.ok(!request.url.searchParams.get('select').includes('password'));
});
test('Un borrador o una respuesta con columnas inesperadas no se propagan al inicio',()=>{
  const rows=publishedRows([{...seeds[0],id:'one',password:'secret',service_role:'secret'}, {...seeds[1],id:'two',publicado:false},{...seeds[1],id:'three',publicado:'true'},{id:'bad',publicado:true,titulo:'',contenido:'contenido'}]);
  assert.equal(rows.length,1);assert.ok(!JSON.stringify(rows).includes('secret'));assert.ok(!('password' in rows[0]));
});
test('Las tarjetas base mantienen su orden y una lista vacía permanece vacía',()=>{
  const rows=publishedRows([{...seeds[1],id:'r'},{...seeds[0],id:'l'},{...seeds[0],id:'g',clave:null}]);
  assert.deepEqual(rows.map(row=>row.id),['l','r','g']);assert.deepEqual(publishedRows([]),[]);
});
test('El contenido se interpreta como texto y pasos, sin evaluar HTML',()=>{
  const result=parseContent('Introducción\n\n1. Primer paso\nExplicación\n\n<script>alert(1)</script>');
  assert.equal(result.intro,'Introducción');assert.deepEqual(result.steps,[{title:'Primer paso',description:'Explicación'}]);assert.deepEqual(result.rest,['<script>alert(1)</script>']);
});
test('La lectura fallida o una respuesta malformada informa el error',async()=>{
  await assert.rejects(createReader({url:'https://test.supabase.co',key:'public',fetcher:async()=>({ok:false})})(),/cargar/);
  await assert.rejects(createReader({url:'https://test.supabase.co',key:'public',fetcher:async()=>({ok:true,json:async()=>({items:[]})})})(),/cargar/);
});
test('La propuesta SQL solo amplía y registra artículos; conserva políticas y otras tablas',()=>{
  const sql=fs.readFileSync(path.join(__dirname,'../supabase/propuestas/articulos_inicio.sql'),'utf8');
  assert.match(sql,/add column if not exists clave text/);assert.match(sql,/add column if not exists url_fuente text/);assert.match(sql,/on conflict \(clave\) do nothing/);
  assert.equal((sql.match(/alter table /gi)||[]).length,1);assert.equal((sql.match(/insert into /gi)||[]).length,1);
  assert.ok(!/create policy|drop policy|grant |revoke |delete from |update public\.|auth\.users|public\.usuarios|public\.mascotas/i.test(sql));
});
