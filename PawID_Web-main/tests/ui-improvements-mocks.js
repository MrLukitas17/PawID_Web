// Solo QA: el correo y las credenciales se simulan aquí, nunca en el producto.
window.securityTest={calls:[],email:'owner@test.cl',pending:'',verified:false,confirmed:new Set()};
const siteClientFactory=window.supabase.createClient;
window.supabase.createClient=(url,key,options)=>{
  if(options?.auth?.storageKey!=='pawid-security-verification-v1')return siteClientFactory(url,key,options);
  const state=window.securityTest;
  return{auth:{
    async resetPasswordForEmail(email){state.calls.push(['send',email]);state.email=email;state.pending='';state.confirmed.clear();state.verified=false;await new Promise(resolve=>setTimeout(resolve,12));return{error:null};},
    async signInWithPassword(credentials){state.calls.push(['reauth',credentials]);if(credentials.password!=='ActualClave123!')return{error:{message:'invalid'}};state.email=credentials.email;state.pending='';state.confirmed.clear();state.verified=true;return{data:{session:{access_token:'security-test-jwt'}}};},
    async verifyOtp(values){
      state.calls.push(['verify',values]);
      if(values.type==='recovery'){if(values.token!=='809172')return{error:{message:'invalid'}};state.verified=true;return{data:{session:{access_token:'security-test-jwt'}}};}
      const correct=values.email===state.email?'702915':'908172';
      if(values.token!==correct)return{error:{message:'invalid'}};
      state.confirmed.add(values.email);
      if(state.confirmed.has(state.email)&&state.confirmed.has(state.pending)){state.email=state.pending;state.pending='';}
      return{data:{user:null,session:null},error:null};
    },
    async getUser(){return{data:{user:state.verified?{id:'auth-owner',email:state.email,email_confirmed_at:'2026-11-23',new_email:state.pending}:null}};},
    async getSession(){return{data:{session:{access_token:'security-test-jwt'}}};},
    async updateUser(values){state.calls.push(['update',structuredClone(values)]);if(values.email)state.pending=values.email;return{error:null};},
    async signOut(options){state.calls.push(['signOut',options]);return{error:null};}
  },functions:{async invoke(name,options){
    if(name!=='pawid-cuenta'||options.headers.Authorization!=='Bearer security-test-jwt')throw Error('Finalización insegura en el cliente.');
    state.calls.push(['finish',name,structuredClone(options)]);
    if(options.body.action==='sincronizar_correo')testOwner.email=state.email;
    return{data:{ok:true}};
  }}};
};
