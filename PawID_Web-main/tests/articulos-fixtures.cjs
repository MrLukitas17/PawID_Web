const fs=require('node:fs'),path=require('node:path');
const mime=file=>({'.css':'text/css','.svg':'image/svg+xml','.jpg':'image/jpeg','.png':'image/png','.webp':'image/webp','.woff2':'font/woff2'}[path.extname(file)]||'application/octet-stream');
function prepare(root){
  const artifacts=path.join(root,'tests/browser-artifacts');fs.mkdirSync(artifacts,{recursive:true});
  const data=file=>'data:'+mime(file)+';base64,'+fs.readFileSync(file).toString('base64');
  const seeds=fs.readFileSync(path.join(root,'tests/fixtures/articulos-inicio.json'),'utf8');
  const publicMock=fs.readFileSync(path.join(root,'tests/browser-mocks.js'),'utf8')+'\n'+fs.readFileSync(path.join(root,'tests/ui-improvements-mocks.js'),'utf8')+'\n'+fs.readFileSync(path.join(root,'tests/articulos-mocks.js'),'utf8').replace('/*fixture*/[]',seeds);
  const adminMock=fs.readFileSync(path.join(root,'tests/admin-browser-mocks.js'),'utf8').replace('__ADMIN_TEST_PHOTO__',fs.readFileSync(path.join(root,'img/pluto.png')).toString('base64'))+
    '\nsessionStorage.removeItem("pawid-admin-auth-v1");window.adminTest.articles='+seeds+'.map((row,index)=>({...row,id:"20000000-0000-4000-8000-"+String(index+1).padStart(12,"0"),created_at:"2026-12-02",updated_at:"2026-12-02"}));window.adminTest.articles.push({id:"20000000-0000-4000-8000-000000000003",titulo:"Borrador privado",contenido:"Este contenido no debe mostrarse al público",publicado:false});';
  function bundle(page,mock){
    let html=fs.readFileSync(path.join(root,'templates',page+'.html'),'utf8');
    html=html.replace(/<link rel="stylesheet" href="([^"?]+)[^"]*"[^>]*>/g,(_tag,href)=>{
      const file=path.join(root,href.slice(1));let css=fs.readFileSync(file,'utf8');
      css=css.replace(/url\(\s*(?:"([^"]*)"|'([^']*)'|([^'"\)]+))\s*\)/g,(original,a,b,c)=>{const url=a||b||c;if(/^(?:data:|https?:|#)/.test(url))return original;const asset=url.startsWith('/')?path.join(root,url.slice(1)):path.resolve(path.dirname(file),url);return fs.existsSync(asset)?'url("'+data(asset)+'")':original;});
      return '<style>'+css+'</style>';
    }).replace(/src="(\/img\/[^"?]+)"/g,(_tag,src)=>'src="'+data(path.join(root,src.slice(1)))+'"');
    const scripts=[];
    html=html.replace(/<script(?: defer)? src="([^"]+)"[^>]*><\/script>/g,(_tag,src)=>{if(src.includes('@supabase/'))scripts.push('<script>'+mock+'</script>');else if(!src.startsWith('https://'))scripts.push('<script>'+fs.readFileSync(path.join(root,src.split('?')[0].slice(1)),'utf8')+'</script>');return '';});
    return html.replace('</body>',()=>scripts.join('\n')+'</body>');
  }
  fs.writeFileSync(path.join(artifacts,'articles-admin.html'),bundle('admin',adminMock));
  fs.writeFileSync(path.join(artifacts,'articles-public.html'),bundle('index',publicMock));
  fs.writeFileSync(path.join(artifacts,'articles-review.html'),'<!doctype html><html><head><meta charset="utf-8"><style>body{margin:0}iframe{position:absolute;top:0;left:0;width:100%;height:100vh;border:0}#article-test-admin{left:-20000px}</style></head><body><iframe id="article-test-admin" src="articles-admin.html?acceso=administrador#login"></iframe><iframe id="article-test-public" src="articles-public.html"></iframe></body></html>');
  return {bundle};
}
module.exports={prepare};
