const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const handler=import('data:text/javascript;base64,'+Buffer.from(fs.readFileSync(path.join(__dirname,'../supabase/functions/pawid-cuenta/handler.js'),'utf8')).toString('base64'));
async function setup(){
  const state={queries:[],identity:{id:'auth-owner',email:'new@example.test',email_confirmed_at:'2026-11-23',app_metadata:{provider:'email'}},profile:{id:'profile-owner',auth_id:'auth-owner',proveedor:'email'}};
  const admin={auth:{async getUser(token){return token==='valid-jwt'?{data:{user:state.identity}}:{error:{message:'secreto'}};}},from(table){
    const query={table,operation:'select',filters:[],values:null};
    const chain={select(){return chain;},eq(key,value){query.filters.push([key,value]);return chain;},update(values){query.operation='update';query.values=values;return chain;},delete(){query.operation='delete';return chain;},
      async maybeSingle(){state.queries.push(query);return{data:state.profile?.auth_id===query.filters.find(f=>f[0]==='auth_id')?.[1]?state.profile:null,error:state.queryError?{}:null};},
      async single(){state.queries.push(query);return{data:state.profile?{id:state.profile.id}:null,error:state.queryError?{}:null};},
      then(resolve,reject){state.queries.push(query);return Promise.resolve({error:state.queryError?{}:null}).then(resolve,reject);}};return chain;
  }};
  return{state,run:(await handler).createHandler({admin,origins:['http://localhost:5500']})};
}
const request=(body={action:'sincronizar_correo'},options={})=>new Request('https://local.test/pawid-cuenta',{method:'POST',headers:{Origin:'http://localhost:5500','Content-Type':'application/json',Authorization:'Bearer valid-jwt',...options.headers},body:JSON.stringify(body)});
test('Sin JWT o con token inválido no consulta ni modifica tablas',async()=>{
  for(const Authorization of ['', 'Bearer invalido']){const {state,run}=await setup();const response=await run(request(undefined,{headers:{Authorization}}));assert.equal(response.status,401);assert.equal(state.queries.length,0);assert.ok(!(await response.text()).includes('secreto'));}
});
test('Exige correo confirmado y rechaza identidades anónimas o de Google',async()=>{
  for(const change of [{email_confirmed_at:null},{is_anonymous:true},{app_metadata:{provider:'google'}}]){const {state,run}=await setup();Object.assign(state.identity,change);const response=await run(request());assert.ok([401,403].includes(response.status));assert.equal(state.queries.length,0);}
});
test('Las acciones son cerradas y no aceptan correo, tablas, IDs, contraseñas o SQL',async()=>{
  for(const body of [{action:'sql'},{action:'sincronizar_correo',email:'otro@test.cl'},{action:'cerrar_sesiones',id:'otro'},{action:'toString'},{action:'sincronizar_correo',table:'usuarios'},{action:'cerrar_sesiones',password:'secreto'}]){const {state,run}=await setup();assert.equal((await run(request(body))).status,400);assert.equal(state.queries.length,0);}
});
test('El perfil se obtiene únicamente por el UUID validado en Supabase Auth',async()=>{
  const {state,run}=await setup();state.profile.auth_id='otro';assert.equal((await run(request())).status,403);assert.equal(state.queries.length,1);assert.deepEqual(state.queries[0].filters,[['auth_id','auth-owner']]);
});
test('Solo sincroniza el correo confirmado de Auth y borra las sesiones de ese perfil',async()=>{
  const {state,run}=await setup();const response=await run(request());assert.equal(response.status,200);assert.deepEqual(await response.json(),{ok:true});
  assert.deepEqual(state.queries[1],{table:'usuarios',operation:'update',filters:[['id','profile-owner'],['auth_id','auth-owner']],values:{email:'new@example.test'}});
  assert.deepEqual(state.queries[2],{table:'pawid_web_sessions',operation:'delete',filters:[['owner_id','profile-owner']],values:null});
});
test('Un cambio de correo pendiente no actualiza el perfil ni cierra sesiones',async()=>{
  const {state,run}=await setup();state.identity.new_email='pending@example.test';assert.equal((await run(request())).status,409);assert.ok(state.queries.every(q=>q.operation==='select'));
});
test('Cerrar sesiones no actualiza correos, contraseñas, mascotas ni publicaciones',async()=>{
  const {state,run}=await setup();assert.equal((await run(request({action:'cerrar_sesiones'}))).status,200);assert.deepEqual(state.queries.map(q=>[q.table,q.operation]),[['usuarios','select'],['pawid_web_sessions','delete']]);
});
test('CORS solo refleja el origen exacto permitido y admite preflight sin datos',async()=>{
  const {state,run}=await setup();const denied=await run(request(undefined,{headers:{Origin:'https://otro.vercel.app'}}));assert.equal(denied.status,403);assert.equal(denied.headers.get('access-control-allow-origin'),null);
  const preflight=await run(new Request('https://local.test',{method:'OPTIONS',headers:{Origin:'http://localhost:5500'}}));assert.equal(preflight.status,204);assert.equal(preflight.headers.get('access-control-allow-origin'),'http://localhost:5500');assert.equal(state.queries.length,0);
});
test('No expone errores internos y las respuestas no se almacenan en caché',async()=>{
  const {state,run}=await setup();state.queryError=true;const response=await run(request());assert.equal(response.status,500);assert.equal(response.headers.get('cache-control'),'no-store');assert.ok(!(await response.text()).includes('secreto'));
});
