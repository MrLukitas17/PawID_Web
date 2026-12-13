/* Exclusivamente QA: el contenido vive en memoria y nunca se escribe en Supabase. */
(function(){
  const seed=/*fixture*/[];
  const original=window.fetch.bind(window);
  window.articlesTest={rows:seed.map((row,index)=>({...row,id:'20000000-0000-4000-8000-'+String(index+1).padStart(12,'0')})),requests:[],fail:false,delay:0,returnDrafts:false};
  function rows(){try{const admin=parent.document.querySelector('#article-test-admin')?.contentWindow.adminTest;if(admin)return admin.articles;}catch{}return window.articlesTest.rows;}
  window.fetch=async function(input,options={}){
    const url=new URL(typeof input==='string'?input:input.url,location.href);
    if(url.pathname!=='/rest/v1/articulos_sitio')return original(input,options);
    const state=window.articlesTest;state.requests.push({url:url.href,method:options.method,headers:options.headers,credentials:options.credentials});
    const snapshot=structuredClone(state.returnDrafts?rows():rows().filter(row=>row.publicado===true));
    if(state.delay)await new Promise(resolve=>setTimeout(resolve,state.delay));
    if(options.signal?.aborted)throw new DOMException('Abortado','AbortError');
    return new Response(JSON.stringify(state.fail?{error:'Error simulado'}:snapshot),{status:state.fail?503:200,headers:{'Content-Type':'application/json'}});
  };
})();
