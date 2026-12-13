window.registrationTest={files:[],created:[],uploads:0,active:0,failNext:false};
localStorage.setItem('pawid_server_session','a'.repeat(64));
window.supabase={createClient:()=>({
  functions:{async invoke(_name,{body}){
    const state=window.registrationTest,ok=data=>({data:{ok:true,...data}});
    if(body.action==='health')return ok({ready:true,version:3});
    if(body.action==='session')return ok({user:{id:'owner',nombre:'Tutor',email:'owner@test.cl'}});
    if(body.action==='prepare-photo-upload'){
      const path='owner/'+(state.files.length+1)+'.webp',url='https://photo.test/'+path;
      state.files.push({name:body.name,size:body.size,type:body.type,url,path});
      return ok({bucket:'mascotas-fotos',path,token:'signed',url});
    }
    if(body.action==='create-pet'){state.created.push(body.update);return ok({pet:{id:'new'}});}
    throw Error('Acción no simulada: '+body.action);
  }},
  storage:{from:()=>({async uploadToSignedUrl(){
    const state=window.registrationTest,fail=state.failNext;state.failNext=false;state.uploads++;state.active++;
    await new Promise(resolve=>setTimeout(resolve,50));state.active--;return {error:fail?Error('Error de prueba'):null};
  }})}
})};
