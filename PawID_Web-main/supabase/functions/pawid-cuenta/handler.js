// Finaliza cambios verificados por Auth. No recibe credenciales, correos ni IDs.
export function createHandler({admin, origins}) {
  const allowed=new Set(origins),actions=new Set(['sincronizar_correo','cerrar_sesiones']);
  return async request=>{
    const origin=request.headers.get('origin');
    const headers={'Content-Type':'application/json','Cache-Control':'no-store',Vary:'Origin'};
    if(origin&&allowed.has(origin))Object.assign(headers,{'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Methods':'POST, OPTIONS','Access-Control-Allow-Headers':'authorization, apikey, content-type, x-client-info'});
    const reply=(body,status=200)=>new Response(JSON.stringify(body),{status,headers});
    if(origin&&!allowed.has(origin))return reply({ok:false,error:'Origen no autorizado.'},403);
    if(request.method==='OPTIONS'&&origin)return new Response(null,{status:204,headers});
    if(request.method!=='POST')return reply({ok:false,error:'Método no permitido.'},405);
    const bearer=/^Bearer\s+(\S+)$/i.exec(request.headers.get('authorization')||'')?.[1];
    if(!bearer||bearer.length>8192)return reply({ok:false,error:'Verifica tu cuenta para continuar.'},401);
    try{
      const {data,error}=await admin.auth.getUser(bearer),identity=data?.user;
      if(error||!identity?.id||!identity.email||!identity.email_confirmed_at||identity.is_anonymous)return reply({ok:false,error:'La sesión de verificación no es válida.'},401);
      if(identity.app_metadata?.provider==='google')return reply({ok:false,error:'Administra las credenciales de Google desde tu cuenta de Google.'},403);
      if(!request.headers.get('content-type')?.toLowerCase().startsWith('application/json'))return reply({ok:false,error:'Envía un objeto JSON.'},415);
      const raw=await request.text();if(raw.length>512)return reply({ok:false,error:'Solicitud demasiado grande.'},413);
      let body;try{body=JSON.parse(raw);}catch{return reply({ok:false,error:'JSON inválido.'},400);}
      if(!body||Array.isArray(body)||typeof body!=='object'||Object.keys(body).length!==1||!actions.has(body.action))return reply({ok:false,error:'Acción no permitida.'},400);
      const profile=await admin.from('usuarios').select('id,auth_id,proveedor').eq('auth_id',identity.id).maybeSingle();
      if(profile.error)throw new Error();
      if(!profile.data?.id||profile.data.proveedor==='google')return reply({ok:false,error:'No se pudo autorizar el perfil de esta cuenta.'},403);
      if(body.action==='sincronizar_correo'){
        if(identity.new_email&&identity.new_email.toLowerCase()!==identity.email.toLowerCase())return reply({ok:false,error:'Confirma primero el cambio en los correos recibidos.'},409);
        const updated=await admin.from('usuarios').update({email:identity.email.trim().toLowerCase()}).eq('id',profile.data.id).eq('auth_id',identity.id).select('id').single();
        if(updated.error||!updated.data?.id)throw new Error();
      }
      const closed=await admin.from('pawid_web_sessions').delete().eq('owner_id',String(profile.data.id));
      if(closed.error)throw new Error();
      return reply({ok:true});
    }catch{return reply({ok:false,error:'No se pudo finalizar el cambio. Intenta nuevamente.'},500);}
  };
}
