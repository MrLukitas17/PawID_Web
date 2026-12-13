const http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const root=fs.realpathSync(path.resolve(__dirname,'..'));
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json; charset=utf-8','.svg':'image/svg+xml','.jpg':'image/jpeg','.jpeg':'image/jpeg','.png':'image/png','.webp':'image/webp','.woff2':'font/woff2','.woff':'font/woff','.ico':'image/x-icon'};
const server=http.createServer((req,res)=>{
  if(!['GET','HEAD'].includes(req.method)){res.writeHead(405).end();return;}
  try{
    const pathname=decodeURIComponent(new URL(req.url,'http://localhost').pathname),relative=pathname==='/'?'index.html':pathname.slice(1);
    if(!/^(?:index\.html|(?:templates|js|css|fonts|img)\/[^\\]+)$/.test(relative)||relative.split('/').some(segment=>segment.startsWith('.'))){res.writeHead(404).end();return;}
    const file=fs.realpathSync(path.resolve(root,relative));
    if(!file.startsWith(root+path.sep)||!fs.statSync(file).isFile()){res.writeHead(404).end();return;}
    res.writeHead(200,{'Content-Type':types[path.extname(file).toLowerCase()]||'application/octet-stream','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});
    if(req.method==='HEAD')res.end();else fs.createReadStream(file).on('error',()=>res.destroy()).pipe(res);
  }catch{res.writeHead(404).end();}
});
server.on('error',error=>{console.error(error.code==='EADDRINUSE'?'El puerto 5500 ya está ocupado.':error.message);process.exitCode=1;});
if(process.argv.includes('--check')){
  const request=http.get({hostname:'127.0.0.1',port:5500,path:'/templates/index.html',agent:false},response=>{
    let content='';response.setEncoding('utf8');response.on('data',chunk=>{content+=chunk;if(content.length>2000000)request.destroy();});
    response.on('end',()=>{process.exitCode=response.statusCode===200&&content.includes('id="view-inicio"')?0:2;});
    response.on('error',()=>{process.exitCode=1;});
  });
  request.setTimeout(1500,()=>request.destroy());request.on('error',()=>{process.exitCode=1;});
}else{server.listen(5500,'127.0.0.1',()=>console.log('PawID: http://localhost:5500/'));}

