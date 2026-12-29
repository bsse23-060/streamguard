import http from 'node:http';import fs from 'node:fs/promises';import path from 'node:path';import {fileURLToPath} from 'node:url';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const allowed=new Set(['index.html','styles.css','app.mjs','src/engine.mjs','src/benchmark.mjs','src/replay.mjs','src/trace-ui.mjs','data/evaluation.json','data/sensitivity.json','assets/icon.svg']);
const mime={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.mjs':'application/javascript; charset=utf-8','.json':'application/json','.svg':'image/svg+xml'};
const server=http.createServer(async(req,res)=>{try{const p=new URL(req.url,'http://127.0.0.1').pathname.slice(1)||'index.html';if(!allowed.has(p)||!['GET','HEAD'].includes(req.method)){res.writeHead(404).end();return}const b=await fs.readFile(path.join(root,p));res.writeHead(200,{'Content-Type':mime[path.extname(p)],'X-Content-Type-Options':'nosniff'}).end(req.method==='HEAD'?undefined:b)}catch{res.writeHead(500).end()}});
server.listen(Number(process.env.PORT||4175),'127.0.0.1',()=>console.log('http://127.0.0.1:'+server.address().port));
