/* Local development adapter. Netlify adapter uses the same Request/Response handlers from api/index.js. */
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
const root=resolve(fileURLToPath(new URL('../',import.meta.url)));
try{process.loadEnvFile(join(root,'.env'));}catch{}
const {GET,POST}=await import('../api/index.js');
const publicDir=join(root,'public');
const types={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'application/javascript; charset=utf-8','.svg':'image/svg+xml','.png':'image/png'};
const port=Number(process.env.PORT)||8787;
createServer(async (req,res)=>{
  try{
    const url=new URL(req.url,`http://${req.headers.host||'127.0.0.1:8787'}`);
    if(url.pathname==='/api'){
      const chunks=[];for await(const part of req)chunks.push(part);
      const body=Buffer.concat(chunks);
      const headers=new Headers();for(const [k,v] of Object.entries(req.headers))if(v!==undefined)headers.set(k,Array.isArray(v)?v.join(', '):v);
      const request=new Request(url,{method:req.method,headers,body:['GET','HEAD'].includes(req.method)?undefined:body});
      const output=await (req.method==='POST'?POST(request):GET(request));
      res.writeHead(output.status,Object.fromEntries(output.headers));res.end(Buffer.from(await output.arrayBuffer()));return;
    }
    const selected=url.pathname==='/'?'/index.html':url.pathname;
    const full=resolve(publicDir,'.'+selected);
    if(!full.startsWith(publicDir+'/')){res.writeHead(404);res.end('Not found');return;}
    const data=await readFile(full);
    res.writeHead(200,{'content-type':types[extname(full)]||'application/octet-stream','cache-control':'no-store'});res.end(data);
  }catch(error){res.writeHead(error.code==='ENOENT'?404:500);res.end('Not found');}
}).listen(port,'127.0.0.1',()=>console.log(`ReplyPilot local server: http://127.0.0.1:${port} (requires Neon env for live features)`));
