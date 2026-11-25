// Solo lectura: comprueba CORS y el rechazo de llamadas sin sesión válida.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
(async()=>{
  const config=fs.readFileSync(path.join(__dirname,'../js/config.js'),'utf8');
  const base=/supabaseUrl:\s*'([^']+)'/.exec(config)[1],key=/publishableKey:\s*'([^']+)'/.exec(config)[1];
  const url=base+'/functions/v1/pawid-cuenta';
  const preflight=await fetch(url,{method:'OPTIONS',headers:{Origin:'http://localhost:5500','Access-Control-Request-Method':'POST','Access-Control-Request-Headers':'apikey,authorization,content-type'},signal:AbortSignal.timeout(20000)});
  assert.equal(preflight.status,204);assert.equal(preflight.headers.get('access-control-allow-origin'),'http://localhost:5500');
  for(const auth of [null,'Bearer jwt-invalido']){
    const response=await fetch(url,{method:'POST',headers:{apikey:key,'Content-Type':'application/json',...(auth?{Authorization:auth}:{})},body:JSON.stringify({action:'cerrar_sesiones'}),signal:AbortSignal.timeout(20000)});
    assert.equal(response.status,401,'Una solicitud sin JWT válido debe rechazarse antes de operar.');
  }
  const denied=await fetch(url,{method:'OPTIONS',headers:{Origin:'https://sitio-ajeno.vercel.app'},signal:AbortSignal.timeout(20000)});
  assert.equal(denied.status,403);assert.equal(denied.headers.get('access-control-allow-origin'),null);
  console.log(JSON.stringify({ok:true,funcion:'pawid-cuenta',cors_local:preflight.status,sin_jwt:401,jwt_invalido:401,origen_ajeno:denied.status,datos_modificados:false}));
})().catch(error=>{console.error(error.cause?.code||error.message);process.exitCode=1;});
