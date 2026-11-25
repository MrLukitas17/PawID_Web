const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const {create}=require('../js/account-security-live.js');
const user={id:'profile-owner',email:'owner@example.test',proveedor:'email'};
const validPassword={password:'NuevaClave123!',confirmPassword:'NuevaClave123!'};
function setup(){
  const state={calls:[],clock:0,verified:false,pending:'',confirmed:new Set(),authId:'auth-owner',email:user.email};
  const client={auth:{
    async resetPasswordForEmail(email){state.calls.push(['send',email]);return{error:state.sendError?{message:'SMTP secreto'}:null};},
    async signInWithPassword(credentials){state.calls.push(['reauth',{...credentials}]);if(credentials.password!=='ActualClave123!')return{error:{message:'invalid'}};state.verified=true;return{data:{session:{access_token:'jwt-verificado'}}};},
    async verifyOtp(values){
      state.calls.push(['verify',{...values}]);
      if(values.type==='recovery'){
        if(values.token!=='809172')return{error:{message:'invalid'}};
        state.verified=true;return{data:{session:{access_token:'jwt-verificado'}}};
      }
      const correct=values.email===user.email?'702915':'908172';
      if(values.token!==correct)return{error:{message:'invalid'}};
      state.confirmed.add(values.email);
      if(state.confirmed.has(user.email)&&state.confirmed.has(state.pending)){state.email=state.pending;state.pending='';}
      return{data:{user:null,session:null},error:null};
    },
    async getUser(){return{data:{user:state.verified?{id:state.authId,email:state.email,email_confirmed_at:'2026-11-23',new_email:state.pending}:null},error:state.identityError?{}:null};},
    async updateUser(values){state.calls.push(['update',{...values}]);if(values.email)state.pending=values.email;return{error:state.updateError?{}:null};},
    async getSession(){return{data:{session:state.noSession?null:{access_token:'jwt-verificado'}}};},
    async signOut(options){state.calls.push(['signOut',options]);return{error:null};}
  },functions:{async invoke(name,options){state.calls.push(['finish',name,structuredClone(options)]);return state.finishError?{error:{message:'interno'}}:{data:{ok:true}};}}};
  return{state,client,service:create({clientFactory:()=>client,now:()=>state.clock})};
}
async function verified(kind='password'){
  const context=setup();await context.service.start(user,kind);if(kind==='password')await context.service.verify(user,'809172');return context;
}
test('Solo una cuenta manual con sesión puede iniciar un cambio',async()=>{
  const {service,state}=setup();
  for(const account of [null,{...user,id:''},{...user,proveedor:'google'}])await assert.rejects(service.start(account,'password'));
  await assert.rejects(service.start(user,'sql'));assert.equal(state.calls.length,0);
});
test('Solicita un código real a Auth sin exponer el código en la respuesta',async()=>{
  const {service,state}=setup();const result=await service.start(user,'password');
  assert.deepEqual(state.calls[0],['send',user.email]);assert.deepEqual(result,{email:user.email,kind:'password'});
  assert.ok(!JSON.stringify(result).includes('809172'));
});
test('Fallo del correo no desbloquea el cambio ni revela el error de SMTP',async()=>{
  const {service,state}=setup();state.sendError=true;
  await assert.rejects(service.start(user,'password'),error=>!error.message.includes('secreto'));
  await assert.rejects(service.complete(user,{email:'new@example.test'}));
});
test('No hay un código fijo válido: Auth rechaza el antiguo código de demostración',async()=>{
  const {service,state}=setup();await service.start(user,'password');
  await assert.rejects(service.verify(user,'123456'));await assert.rejects(service.complete(user,validPassword));
  assert.ok(!state.calls.some(call=>call[0]==='update'));
});
test('La verificación queda ligada a la cuenta que pidió el código y a su vencimiento',async()=>{
  const {service,state}=setup();await service.start(user,'password');
  await assert.rejects(service.verify({...user,id:'otro'},'809172'));
  state.clock=600001;await assert.rejects(service.verify(user,'809172'));
});
test('La identidad se comprueba con getUser después de validar el OTP',async()=>{
  const {service,state}=setup();await service.start(user,'password');state.email='otro@example.test';
  await assert.rejects(service.verify(user,'809172'));assert.ok(!state.calls.some(call=>call[0]==='update'));
});
test('La contraseña exige complejidad y coincidencia antes de enviarla a Supabase',async()=>{
  const {service,state}=await verified();
  for(const password of ['Abc1!','sinmayuscula123!','SINMINUSCULA123!','SinNumero!!!!','SinSimbolo1234'])await assert.rejects(service.complete(user,{password,confirmPassword:password}));
  await assert.rejects(service.complete(user,{...validPassword,confirmPassword:'OtraClave123!'}));
  assert.ok(!state.calls.some(call=>call[0]==='update'));
});
test('Guarda la contraseña en Auth, finaliza solo con JWT y cierra las sesiones',async()=>{
  const {service,state}=await verified();const result=await service.complete(user,validPassword);
  assert.deepEqual(result,{kind:'password',changed:true});
  const call=state.calls.find(call=>call[0]==='finish');
  assert.equal(call[1],'pawid-cuenta');assert.deepEqual(call[2].body,{action:'cerrar_sesiones'});
  assert.equal(call[2].headers.Authorization,'Bearer jwt-verificado');
  assert.ok(!JSON.stringify(call).includes(validPassword.password));
  assert.ok(state.calls.some(call=>call[0]==='signOut'&&call[1].scope==='global'));
  await assert.rejects(service.complete(user,validPassword));
});
test('Si falla la finalización, reintenta sin volver a guardar la contraseña',async()=>{
  const {service,state}=await verified();state.finishError=true;
  await assert.rejects(service.complete(user,validPassword));state.finishError=false;
  await service.complete(user,validPassword);assert.equal(state.calls.filter(call=>call[0]==='update').length,1);
});
test('Pedir cambio de correo no lo anuncia como confirmado ni sincroniza un correo pendiente',async()=>{
  const {service,state}=await verified('email');const result=await service.complete(user,{email:'new@example.test',currentPassword:'ActualClave123!'});
  assert.equal(result.pending,true);assert.equal(state.email,user.email);
  const waiting=await service.confirmEmail(user);assert.equal(waiting.pending,true);
  assert.ok(!state.calls.some(call=>call[0]==='finish'));
});
test('El cambio de correo espera las confirmaciones y soporta reintentar el segundo código',async()=>{
  const {service,state}=await verified('email');await service.complete(user,{email:'new@example.test',currentPassword:'ActualClave123!'});
  await assert.rejects(service.confirmEmail(user,{oldCode:'702915',newCode:'000000'}));
  const result=await service.confirmEmail(user,{oldCode:'702915',newCode:'908172'});
  assert.deepEqual(result,{kind:'email',changed:true});assert.equal(state.email,'new@example.test');
  assert.equal(state.calls.filter(call=>call[0]==='verify'&&call[1].type==='email_change'&&call[1].email===user.email).length,1);
  assert.deepEqual(state.calls.find(call=>call[0]==='finish')[2].body,{action:'sincronizar_correo'});
});
test('Cancelar destruye la sesión temporal e impide reutilizar una verificación',async()=>{
  const {service,state}=await verified();await service.reset();await assert.rejects(service.complete(user,validPassword));
  assert.ok(state.calls.some(call=>call[0]==='signOut'&&call[1].scope==='local'));
});
test('Cambiar correo nunca solicita un mensaje de recuperación de contraseña',async()=>{
  const {service,state}=setup();const result=await service.start(user,'email');
  assert.equal(result.requiresPassword,true);assert.ok(!state.calls.some(call=>call[0]==='send'));
  await assert.rejects(service.verify(user,'809172'));
  await service.complete(user,{email:'new@example.test',currentPassword:'ActualClave123!'});
  assert.ok(!state.calls.some(call=>call[0]==='send'));
  assert.deepEqual(state.calls.find(call=>call[0]==='update'),['update',{email:'new@example.test'}]);
});
test('El cambio de correo exige la contraseña actual, nunca se autoriza por el correo escrito',async()=>{
  const {service,state}=await verified('email');
  await assert.rejects(service.complete(user,{email:'new@example.test'}));
  await assert.rejects(service.complete(user,{email:'new@example.test',currentPassword:'incorrecta'}));
  assert.ok(!state.calls.some(call=>call[0]==='update'));
  state.identityError=true;
  await assert.rejects(service.complete(user,{email:'new@example.test',currentPassword:'ActualClave123!'}));
  assert.ok(!state.calls.some(call=>call[0]==='update'));
});
test('El cliente de seguridad no persiste claves ni usa la sesión de Google o de administración',()=>{
  const source=fs.readFileSync(path.join(__dirname,'../js/account-security-live.js'),'utf8');
  assert.ok(source.includes('persistSession:false'));assert.ok(source.includes('detectSessionInUrl:false'));
  assert.ok(!source.includes('localStorage'));assert.ok(!source.includes('SUPABASE_SERVICE_ROLE_KEY'));
});
