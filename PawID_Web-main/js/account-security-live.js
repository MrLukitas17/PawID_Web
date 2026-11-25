/* Verificación real por correo. La sesión temporal de Auth vive solo en memoria. */
(function(root){
  'use strict';
  const clean=value=>String(value||'').trim().toLowerCase();
  function create({clientFactory,now=()=>Date.now()}={}){
    let challenge=null,generation=0;
    const makeClient=clientFactory||(()=>root.supabase.createClient(root.PawIDConfig.supabaseUrl,root.PawIDConfig.publishableKey,{
      auth:{storageKey:'pawid-security-verification-v1',persistSession:false,autoRefreshToken:false,detectSessionInUrl:false,flowType:'implicit'}
    }));
    function manual(user){
      if(!user?.id||!user.email)throw Error('Inicia sesión para continuar.');
      if(clean(user.proveedor)==='google')throw Error('Las credenciales de esta cuenta se administran en Google.');
    }
    function active(user){
      manual(user);
      if(!challenge||challenge.owner!==String(user.id)||challenge.email!==clean(user.email))throw Error('Primero solicita un código para esta cuenta.');
      if(now()>=challenge.expiresAt)throw Error('La verificación venció. Solicita un código nuevo.');
      return challenge;
    }
    function unchanged(current){if(challenge!==current)throw Error('La operación fue cancelada. Vuelve a verificar tu cuenta.');}
    function mailError(error){return /rate|seconds|too many/i.test(error?.message||'')?'Espera un momento antes de solicitar otro correo.':'No se pudo enviar el correo. Intenta nuevamente.';}
    async function dispose(client,scope='local'){try{await client?.auth.signOut({scope});}catch{}}
    async function reset(){generation++;const previous=challenge;challenge=null;await dispose(previous?.client);}
    async function finish(current,action){
      const {data:session,error:sessionError}=await current.client.auth.getSession();
      if(sessionError||!session?.session?.access_token)throw Error('La sesión de verificación venció. Solicita otro código.');
      const {data,error}=await current.client.functions.invoke('pawid-cuenta',{body:{action},headers:{Authorization:'Bearer '+session.session.access_token}});
      if(error||data?.ok!==true)throw Error('El cambio de credenciales se guardó, pero falta finalizar el cierre de las sesiones. Vuelve a pulsar Guardar para terminar.');
      unchanged(current);challenge=null;generation++;await dispose(current.client,'global');
      return {kind:current.kind,changed:true};
    }
    async function identity(current){
      const {data,error}=await current.client.auth.getUser();unchanged(current);
      if(error||!data?.user?.id||!data.user.email_confirmed_at)throw Error('No se pudo verificar la cuenta con Supabase. Solicita un código nuevo.');
      if(current.authId&&data.user.id!==current.authId)throw Error('La sesión no corresponde a la cuenta verificada.');
      return data.user;
    }
    return{
      mode:'supabase',reset,
      async start(user,kind){
        manual(user);if(!['email','password'].includes(kind))throw Error('Selecciona qué dato quieres cambiar.');
        await reset();const version=++generation,client=makeClient();
        const current={owner:String(user.id),email:clean(user.email),kind,client,expiresAt:now()+10*60*1000,verified:false};
        // El cambio de correo usa su propio mensaje email_change, nunca recovery.
        if(kind==='email'){challenge=current;return{email:current.email,kind,requiresPassword:true};}
        const {error}=await client.auth.resetPasswordForEmail(current.email);
        if(version!==generation){await dispose(client);throw Error('La operación fue cancelada.');}
        if(error){await dispose(client);throw Error(mailError(error));}
        challenge=current;return{email:current.email,kind};
      },
      async verify(user,code){
        const current=active(user),token=String(code||'').trim();
        if(current.kind!=='password')throw Error('Para cambiar el correo, confirma primero tu contraseña actual.');
        if(!/^\d{6,10}$/.test(token))throw Error('Ingresa el código que recibiste por correo.');
        const {data,error}=await current.client.auth.verifyOtp({email:current.email,token,type:'recovery'});unchanged(current);
        if(error||!data?.session?.access_token)throw Error('El código no es válido o ya venció.');
        const confirmed=await identity(current);
        if(clean(confirmed.email)!==current.email){await reset();throw Error('El código no corresponde a esta cuenta.');}
        current.authId=confirmed.id;current.verified=true;return{kind:current.kind};
      },
      async complete(user,values){
        const current=active(user);
        if(current.kind==='email'){
          const email=clean(values.email);
          if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||email.length>254)throw Error('Ingresa un correo válido.');
          if(email===current.email)throw Error('Ingresa un correo distinto al actual.');
          if(!current.verified){
            if(typeof values.currentPassword!=='string'||!values.currentPassword||values.currentPassword.length>128)throw Error('Ingresa tu contraseña actual para autorizar el cambio de correo.');
            const {data,error}=await current.client.auth.signInWithPassword({email:current.email,password:values.currentPassword});unchanged(current);
            if(error||!data?.session?.access_token)throw Error('La contraseña actual no es correcta.');
            const confirmed=await identity(current);
            if(clean(confirmed.email)!==current.email){await reset();throw Error('La contraseña no corresponde a esta cuenta.');}
            current.authId=confirmed.id;current.verified=true;
          }else{await identity(current);}
          if(!current.pendingEmail){
            const {error}=await current.client.auth.updateUser({email});unchanged(current);
            if(error)throw Error(/registered|exists|already/i.test(error.message||'')?'Ese correo ya está asociado a una cuenta.':mailError(error));
            current.pendingEmail=email;
          }
          return{kind:'email',pending:true,email:current.pendingEmail};
        }
        if(!current.verified)throw Error('Verifica el código antes de cambiar tus datos.');
        const confirmed=await identity(current);
        if(!current.committed){
          const password=values.password;
          if(typeof password!=='string'||password.length<10||password.length>128||!/[A-Z]/.test(password)||!/[a-z]/.test(password)||!/\d/.test(password)||!/[^A-Za-z0-9]/.test(password))throw Error('Usa al menos 10 caracteres, una mayúscula, una minúscula, un número y un carácter especial.');
          if(password!==values.confirmPassword)throw Error('Las contraseñas no coinciden.');
          if(clean(confirmed.email)!==current.email)throw Error('La cuenta cambió. Solicita una verificación nueva.');
          const {error}=await current.client.auth.updateUser({password});unchanged(current);
          if(error)throw Error(/same/i.test(error.message||'')?'La nueva contraseña debe ser distinta de la anterior.':'No se pudo cambiar la contraseña. Revisa los requisitos.');
          current.committed=true;
        }
        return finish(current,'cerrar_sesiones');
      },
      async confirmEmail(user,{oldCode='',newCode=''}={}){
        const current=active(user);if(current.kind!=='email'||!current.verified||!current.pendingEmail)throw Error('Primero solicita el cambio de correo.');
        current.confirmedEmails ||= new Set();
        for(const[email,value]of[[current.email,oldCode],[current.pendingEmail,newCode]]){
          if(current.confirmedEmails.has(email))continue;
          const token=String(value||'').trim();if(!token)continue;
          if(!/^\d{6,10}$/.test(token))throw Error('Ingresa el código completo del correo correspondiente.');
          const {error}=await current.client.auth.verifyOtp({email,token,type:'email_change'});unchanged(current);
          if(error)throw Error('Un código de cambio de correo no es válido o ya venció.');
          current.confirmedEmails.add(email);
        }
        const confirmed=await identity(current);
        if(clean(confirmed.email)!==current.pendingEmail||confirmed.new_email)return{kind:'email',pending:true,email:current.pendingEmail};
        return finish(current,'sincronizar_correo');
      }
    };
  }
  if(typeof module!=='undefined'&&module.exports){module.exports={create};return;}
  root.PawAccountSecurity={create};
})(typeof window!=='undefined'?window:globalThis);
