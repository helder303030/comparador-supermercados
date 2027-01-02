// node perf.cjs <repo> : tempos com CPU 4x mais lento e estado grande
const {chromium,devices}=require('playwright');const http=require('http'),fs=require('fs'),path=require('path');const R=process.argv[2]||require('path').resolve(__dirname,'..'),S=process.env.ENSAIOS_ECRAS;
const T={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.json':'application/json','.png':'image/png'};const LAT=+process.argv[3]||0;let pedidos=0;
(async()=>{const s=http.createServer((q,r)=>{pedidos++;let u=decodeURIComponent(new URL(q.url,'http://x').pathname);if(u.endsWith('/'))u+='index.html';const f=path.join(R,u);setTimeout(()=>{if(!fs.existsSync(f)){r.writeHead(404);return r.end()}const et='"'+fs.statSync(f).mtimeMs+'"';if(q.headers['if-none-match']===et){r.writeHead(304,{etag:et});return r.end()}r.writeHead(200,{'content-type':T[path.extname(f)]||'text/plain',etag:et});r.end(fs.readFileSync(f))},LAT)});await new Promise(r=>s.listen(0,'127.0.0.1',r));const A='http://127.0.0.1:'+s.address().port+'/';
const b=await chromium.launch();const c=await b.newContext({...devices['Pixel 7'],locale:'pt-PT'});
const F={'precos.json':'precos.json','artigos.json':'artigos.json','nomes-auchan.json':'nomes-auchan.json','nomes-pingo-doce.json':'nomes-pingo-doce.json'};
await c.route(/raw\.githubusercontent/,r=>{const f=F[r.request().url().split('/').pop()];return f?r.fulfill({contentType:'application/json',headers:{'access-control-allow-origin':'*'},body:fs.readFileSync(process.env.ENSAIOS_DADOS+'/'+f)}):r.fulfill({status:404,body:''})});
await c.route(/gstatic|googleapis|apis\.google|pingodoce\.pt|auchan\.pt|continente\.pt/,r=>r.abort());
const p=await c.newPage();p.on('pageerror',e=>console.log('ERRO',e.message));p.setDefaultTimeout(30000);
await p.goto(A);await p.waitForSelector('.grupo');
await p.evaluate(async()=>{const e=await import('/app/estado.js'),P=await import('/app/precos.js');await P.carregarArtigos();const J=P.todosArtigos().filter(a=>a.loja!=='continente');
 const un=a=>{const q=a.embalagem||{};return q.peso_kg?'kg':q.volume_l?'L':'un'};
 e.alterar(x=>{const prop=[];for(let i=0;i<45;i++){const a=J[(i*397)%J.length];const q={id:'u'+i,nome:a.nome,categoria:'mercearia',metrica:un(a),variantes:[],variante_padrao:null,quantidade_padrao:1,artigos_juntos:[a.loja+'|'+a.id],so_juntos:i%2===0,criado:true,favorito:i<20};prop.push(q);x.db.produtos.push(q)}
 const it=y=>({produto_id:y.id,variante:y.variante_padrao??y.variantes[0]??null,quantidade:y.quantidade_padrao||1,unidade:y.metrica});
 const cat=x.db.produtos.filter(y=>!y.criado);x.lista=[...cat.filter((_,i)=>i%7===0).slice(0,28).map(it),...prop.slice(0,18).map(it)];
 for(let i=0;i<700;i++){const y=cat[i%cat.length];const o={id:'m'+i,loja:['continente','auchan','pingo-doce'][i%3],produto_id:y.id,variante:it(y).variante,nome:y.nome+' Marca '+i,marca:'Marca',preco_normal:1+i%9,preco_imediato:null,retorno_cartao:0,embalagem:{peso_kg:1},data:'2026-12-'+String(1+i%28).padStart(2,'0')};if(i<200)x.db.ofertas.push(o);x.db.historico.push({oferta_id:o.id,loja:o.loja,produto_id:o.produto_id,variante:o.variante,marca:'Marca',data:o.data,preco_normal:o.preco_normal,preco_imediato:null,retorno_cartao:0,embalagem:o.embalagem})}
 for(const [id,pr] of Object.entries(x.db.definicoes.perfis_ativos)){const q=x.db.perfis.find(z=>z.id===pr);if(q)q.num_cartoes=2}
 const d=x.db.perfis.find(z=>z.id==='base-pingo-doce').camada_c.patamares[0];d.ativo=true;
 })});
await p.evaluate(async()=>{const e=await import('/app/estado.js');const L=await import('/app/listas.js');e.alterar(x=>{x.db.listas.push({id:'outra',nome:'Pequena',criada:'2026-12-31T10:00:00Z',gravada:'2026-12-31T10:00:00Z',artigos:x.lista.slice(0,3),riscados:[]})})});
await p.waitForTimeout(2500);
const k=await c.newCDPSession(p);await k.send('Emulation.setCPUThrottlingRate',{rate:4});
// abrir
if(process.argv[4]!=='so-botoes'){for(let i=0;i<2;i++){pedidos=0;const t=Date.now();await p.goto(A);await p.waitForSelector('.grupo');const ms=Date.now()-t;console.log(ms<2500?'ok ':'FALHA','abrir em '+ms+' ms, pedidos '+pedidos);await p.waitForTimeout(3000)}}
await k.send('Profiler.enable');await k.send('Profiler.start');
const mede=async(n,f)=>{await p.evaluate(()=>{window.__l=[];window.__o?.disconnect();window.__o=new PerformanceObserver(l=>l.getEntries().forEach(e=>window.__l.push(Math.round(e.duration))));window.__o.observe({entryTypes:['longtask']})});const t=await p.evaluate(f);await p.waitForTimeout(1800);console.log(t<800?'ok ':'FALHA',n.padEnd(26),'até ao ecrã',t,'ms; bloqueios depois',JSON.stringify(await p.evaluate(()=>window.__l)))};
const toca=q=>`(async()=>{const el=document.querySelector(${JSON.stringify(q)});if(!el)return 'SEM '+${JSON.stringify(q)};const t=performance.now();el.click();await new Promise(r=>requestAnimationFrame(()=>setTimeout(r,0)));return Math.round(performance.now()-t)})()`;
await mede('abrir corredor','('+(()=>{const el=document.querySelector('.grupo [data-acao], .grupo button, .grupo');const t=performance.now();el.click();return new Promise(r=>requestAnimationFrame(()=>setTimeout(()=>r(Math.round(performance.now()-t)),0)))}).toString()+')()');
await mede('+1 (alterar)','(async()=>{const e=await import("/app/estado.js");const t=performance.now();e.alterar(x=>{x.lista[0].quantidade++});await new Promise(r=>requestAnimationFrame(()=>setTimeout(r,0)));return Math.round(performance.now()-t)})()');
await mede('favorito','(async()=>{const e=await import("/app/estado.js");const t=performance.now();e.alterar(x=>{x.db.produtos[3].favorito=!x.db.produtos[3].favorito});await new Promise(r=>requestAnimationFrame(()=>setTimeout(r,0)));return Math.round(performance.now()-t)})()');
for(const v of ['catalogo','descontos','orcamento','lojas','lista'])await mede('ir '+v,toca(`#nav [data-ir=${v}]`));
await p.evaluate(toca('#nav [data-ir=lojas]'));await p.waitForTimeout(2500);
await mede('riscar na loja','(async()=>{const el=document.querySelector("#vista [data-muda=riscar],#vista input[type=checkbox]");if(!el)return "SEM";const t=performance.now();el.click();await new Promise(r=>requestAnimationFrame(()=>setTimeout(r,0)));return Math.round(performance.now()-t)})()');
await p.evaluate(toca('#nav [data-ir=lista]'));await p.waitForTimeout(4000);console.log('META A',(await p.locator('#metas').innerText()).replace(/\n+/g,' | ').slice(0,160));
await p.evaluate(async()=>{const e=await import('/app/estado.js'),L=await import('/app/listas.js');e.alterar(x=>L.abrirLista(x,'outra'))});for(const w of [60,500,1500,3000,5000]){await p.waitForTimeout(w);console.log('META B +'+w,(await p.locator('#metas').innerText()).replace(/\n+/g,' | ').slice(0,120))}
const {profile}=await k.send('Profiler.stop');const m=new Map(),dt=profile.timeDeltas,por=new Map(profile.nodes.map(n=>[n.id,n]));profile.samples.forEach((id,i)=>{por.get(id).t=(por.get(id).t||0)+dt[i]});
const tot=n=>n.tt??=(n.t||0)+(n.children||[]).reduce((a,x)=>a+tot(por.get(x)),0);const inc=new Map();const anda=(n,v)=>{const f=n.callFrame,q=f.functionName+' '+f.url.split('/').pop()+':'+f.lineNumber;const novo=!v.has(q);if(novo)inc.set(q,(inc.get(q)||0)+tot(n));const w=novo?new Set([...v,q]):v;(n.children||[]).forEach(x=>anda(por.get(x),w))};anda(profile.nodes[0],new Set());
console.log([...inc].filter(x=>!/^\((root|program|idle)/.test(x[0])).sort((a,b)=>b[1]-a[1]).slice(0,45).map(([a,t])=>Math.round(t/1000)+' ms '+a).join('\n'));
await b.close();s.close()})().catch(e=>{console.log('PAROU',e.message);process.exit(1)});
