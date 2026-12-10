import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { resolve, extname, sep } from 'node:path';
import { makeQuoteService } from './quotes.mjs';

const dir=resolve(process.env.STATIC_DIR || 'out');
const port=Number(process.env.PORT || 3082);
const quotes=makeQuoteService();
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json; charset=utf-8','.txt':'text/plain; charset=utf-8','.svg':'image/svg+xml','.ico':'image/x-icon','.woff2':'font/woff2'};
const server=createServer(async (req,res)=>{
  const reply=(status,body,headers={})=>{res.writeHead(status,{'X-Content-Type-Options':'nosniff',...headers});res.end(req.method==='HEAD'?undefined:body);};
  try {
    if(req.method!=='GET'&&req.method!=='HEAD')return reply(405,'Method not allowed',{Allow:'GET, HEAD'});
    const url=new URL(req.url,'http://localhost');
    if(url.pathname==='/api/quotes'){
      const query=url.searchParams.get('symbols')||'';
      if(query.length>1100)return reply(400,'Invalid symbols');
      return reply(200,JSON.stringify(await quotes(query.split(','))),{'Content-Type':types['.json'],'Cache-Control':'no-store'});
    }
    const path=decodeURIComponent(url.pathname);
    const file=resolve(dir,'.'+(path==='/'?'/index.html':path));
    if(!file.startsWith(dir+sep))return reply(404,'Not found');
    let body;
    try {body=await readFile(file);}catch{return reply(404,'Not found');}
    return reply(200,body,{'Content-Type':types[extname(file)]||'application/octet-stream','Cache-Control':path.startsWith('/_next/static/')?'public, max-age=31536000, immutable':'no-cache'});
  } catch {return reply(400,'Bad request');}
});
server.listen(port,'0.0.0.0');
