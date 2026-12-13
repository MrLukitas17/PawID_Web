/* Lectura pública de artículos publicados. Las escrituras pertenecen a pawid-admin. */
(function(root){
  'use strict';
  const FIELDS='id,clave,titulo,contenido,url_fuente,imagen_url,publicado,created_at,updated_at';
  const FEATURES={'ley-cholito':0,'registro-nacional':1};
  function webURL(value){
    if(typeof value!=='string'||!value.trim()||value.length>2048)return '';
    try{const url=new URL(value.trim());return ['https:','http:'].includes(url.protocol)&&!url.username&&!url.password?url.href:'';}catch{return '';}
  }
  function publishedRows(rows){
    if(!Array.isArray(rows))throw Error('No se pudieron cargar los artículos.');
    return rows.filter(row=>row&&row.publicado===true&&typeof row.id==='string'&&typeof row.titulo==='string'&&row.titulo.trim()&&typeof row.contenido==='string'&&row.contenido.trim()).map(row=>({
      id:row.id,clave:Object.hasOwn(FEATURES,row.clave)?row.clave:null,titulo:row.titulo.trim().slice(0,180),contenido:row.contenido.trim().slice(0,30000),url_fuente:webURL(row.url_fuente),imagen_url:webURL(row.imagen_url),publicado:true,updated_at:row.updated_at||row.created_at||null
    })).sort((a,b)=>(FEATURES[a.clave]??2)-(FEATURES[b.clave]??2));
  }
  function parseContent(text){
    const blocks=String(text||'').replace(/\r\n?/g,'\n').trim().split(/\n\s*\n/).filter(Boolean),intro=blocks.shift()||'',steps=[],rest=[];
    for(const block of blocks){const item=/^\d+[.)]\s+([^\n]+)\n([\s\S]+)$/.exec(block);if(item&&steps.length<3)steps.push({title:item[1].trim(),description:item[2].trim()});else rest.push(block);}
    return {intro,steps,rest};
  }
  function createReader({url,key,fetcher=root.fetch?.bind(root)}){
    const endpoint=new URL('/rest/v1/articulos_sitio',url);
    endpoint.search=new URLSearchParams({select:FIELDS,publicado:'eq.true',order:'created_at.desc,id.desc',limit:'100'}).toString();
    return async function read(signal){
      const response=await fetcher(endpoint.href,{method:'GET',headers:{apikey:key,Accept:'application/json'},cache:'no-store',credentials:'omit',signal});
      if(!response.ok)throw Error('No pudimos cargar los artículos. Intenta nuevamente.');
      return publishedRows(await response.json());
    };
  }
  function node(tag,className,text){const el=root.document.createElement(tag);if(className)el.className=className;if(text!==undefined)el.textContent=text;return el;}
  function appendTextLinks(container,text){
    const pattern=/https?:\/\/[^\s<>]+/g;let end=0;
    for(const match of text.matchAll(pattern)){
      container.append(root.document.createTextNode(text.slice(end,match.index)));
      const raw=match[0].replace(/[.,;!?]+$/,''),safe=webURL(raw);
      if(safe){const link=node('a','',raw);link.href=safe;link.target='_blank';link.rel='noopener noreferrer';container.append(link,root.document.createTextNode(match[0].slice(raw.length)));}else container.append(root.document.createTextNode(match[0]));
      end=match.index+match[0].length;
    }
    container.append(root.document.createTextNode(text.slice(end)));
  }
  function card(row){
    const law=row.clave==='ley-cholito',registry=row.clave==='registro-nacional',featured=law||registry;
    const article=node('article','pet-guide');article.dataset.articleId=row.id;
    const poster=node('div','guide-poster '+(law?'guide-poster-law':registry?'guide-poster-register':'guide-poster-article'));
    const pill=node('span','guide-pill',law?'LEY N.º 21.020 · LEY CHOLITO':registry?'IDENTIFICACIÓN Y REGISTRO':'CUIDADO Y COMUNIDAD');
    const title=node('h3','',row.titulo),content=parseContent(row.contenido);
    poster.append(pill,title,node('p',law?'guide-law-intro':registry?'register-intro':'article-intro',content.intro));
    if(row.imagen_url){
      const image=node('img','guide-article-image');image.src=row.imagen_url;image.alt=row.titulo;image.loading='lazy';image.referrerPolicy='no-referrer';image.addEventListener('error',()=>{image.hidden=true;});poster.append(image);
    }
    if(content.steps.length){
      const list=node('ol',registry?'register-steps':'guide-pillars');list.setAttribute('aria-label','Pasos del artículo');
      content.steps.forEach((step,index)=>{const item=node('li'),number=node(registry?'b':'span',registry?'':'pillar-number',String(index+1).padStart(2,'0')),body=node('div');number.setAttribute('aria-hidden','true');body.append(node('strong','',step.title),node('p','',step.description));item.append(number,body);list.append(item);});poster.append(list);
    }
    if(law){const art=node('div','guide-pets','🐕 🐈 🐕‍🦺 🐈‍⬛');art.setAttribute('aria-hidden','true');poster.append(art);}
    if(registry){const art=node('div','register-animals');art.setAttribute('aria-hidden','true');art.append(node('span','','🐈'),node('span','','🐕'));poster.append(art);}
    if(registry){
      const mark=node('div','guide-register-mark'),svg=root.document.createElementNS('http://www.w3.org/2000/svg','svg');
      mark.setAttribute('aria-hidden','true');svg.setAttribute('class','pawid-icon');svg.setAttribute('viewBox','0 0 24 24');
      for(const [tag,attributes] of [['rect',{x:2,y:4,width:20,height:16,rx:2}],['circle',{cx:8,cy:10,r:2}],['path',{d:'M5 16c0-4 6-4 6 0M14 9h5M14 13h5M14 17h3'}]]){const shape=root.document.createElementNS('http://www.w3.org/2000/svg',tag);for(const [key,value] of Object.entries(attributes))shape.setAttribute(key,value);svg.append(shape);}
      mark.append(svg);poster.append(mark);
    }
    if(row.url_fuente){const link=node('a','guide-direct-link',law?'Conocer la Ley Cholito ↗':registry?'Ir al Registro Nacional ↗':'Abrir artículo ↗');link.href=row.url_fuente;link.target='_blank';link.rel='noopener noreferrer';poster.append(link);}
    const detailBlocks=featured?content.rest:row.contenido.split(/\n\s*\n/);
    if(detailBlocks.length){const details=node('details','guide-more'),body=node('div','guide-more-content');details.append(node('summary','',law?'Más sobre la Ley Cholito':registry?'Más información y requisitos':'Leer artículo completo'));for(const text of detailBlocks){const paragraph=node('p','article-paragraph');appendTextLinks(paragraph,text);body.append(paragraph);}details.append(body);poster.append(details);}
    article.append(poster);return article;
  }
  const api={webURL,publishedRows,parseContent,createReader,card};
  if(typeof module!=='undefined'&&module.exports)module.exports=api;
  root.PawArticles=api;
  if(!root.document)return;
  const container=root.document.querySelector('#home-articles');if(!container)return;
  const view=root.document.querySelector('#view-inicio'),status=root.document.querySelector('#home-articles-status'),retry=root.document.querySelector('#home-articles-retry');
  let reader,controller,request=0,channel,timer,rendered=null;
  function visible(){return view.classList.contains('active-view')&&!root.document.hidden;}
  async function refresh(){
    clearTimeout(timer);
    const current=++request;controller?.abort();controller=new AbortController();
    container.setAttribute('aria-busy','true');status.hidden=container.childElementCount>0;status.textContent='Cargando artículos…';retry.hidden=true;
    try{
      if(!reader)reader=createReader({url:root.PawIDConfig.supabaseUrl,key:root.PawIDConfig.publishableKey});
      const rows=await reader(controller.signal);if(current!==request)return;
      const signature=JSON.stringify(rows);
      if(signature!==rendered){container.replaceChildren(...rows.map(card));rendered=signature;}
      status.hidden=rows.length>0;status.textContent=rows.length?'':'Todavía no hay artículos publicados.';
    }catch(error){if(current!==request||error.name==='AbortError')return;rendered=null;container.replaceChildren();status.hidden=false;status.textContent='No pudimos cargar los artículos. Intenta nuevamente.';retry.hidden=false;}
    finally{if(current===request)container.setAttribute('aria-busy','false');}
  }
  api.refresh=refresh;
  function scheduleRefresh(){if(!visible())return;clearTimeout(timer);timer=setTimeout(()=>{if(visible())refresh();},60);}
  retry.addEventListener('click',refresh);
  new MutationObserver(scheduleRefresh).observe(view,{attributes:true,attributeFilter:['class']});
  root.addEventListener('focus',scheduleRefresh);
  root.addEventListener('pageshow',event=>{if(event.persisted)scheduleRefresh();});
  root.document.addEventListener('visibilitychange',scheduleRefresh);
  if(root.BroadcastChannel){channel=new BroadcastChannel('pawid-articulos-publicados');channel.addEventListener('message',scheduleRefresh);}
  api.ready=visible()?refresh():Promise.resolve();
})(typeof window!=='undefined'?window:globalThis);
