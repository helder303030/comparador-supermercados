const {chromium,devices}=require('playwright');const http=require('http'),fs=require('fs'),path=require('path');
const R=require('path').resolve(__dirname,'../..');const T={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.json':'application/json','.png':'image/png','.webmanifest':'application/manifest+json'};
const servir=conta=>new Promise(res=>{const s=http.createServer((q,r)=>{let u=decodeURIComponent(new URL(q.url,'http://x').pathname);if(u.endsWith('/'))u+='index.html';const f=path.join(R,u);if(!fs.existsSync(f)){r.writeHead(404);return r.end()}let d=fs.readFileSync(antigo&&u==='/data/db.json'?__dirname+'/../dados/catalogo-antigo.json':f);
if(u==='/index.html')d=String(d).replace("connect-src 'self'","connect-src 'self' http://127.0.0.1:*");
if(u==='/firebase-config.js')d+=`\nexport const emulador={auth:'http://127.0.0.1:9099',firestore:8085,conta:${JSON.stringify(conta)}};`;
r.writeHead(200,{'content-type':T[path.extname(f)]||'text/plain'});r.end(d)});s.listen(0,'127.0.0.1',()=>res(s))});
let antigo=true;const eq=(a,b,m)=>console.log(JSON.stringify(a)===JSON.stringify(b)?'ok ':'FALHA',m,JSON.stringify(a)===JSON.stringify(b)?'':JSON.stringify(a)+' != '+JSON.stringify(b));
(async()=>{const b=await chromium.launch();const srvs=[];
const novo=async(n,email)=>{const s=await servir({sub:n,email,email_verified:true});srvs.push(s);const ctx=await b.newContext({...devices['Pixel 7'],locale:'pt-PT'});const p=await ctx.newPage();p.setDefaultTimeout(6000);
p.on('pageerror',e=>console.log(n,'ERRO',e.message));p.on('console',m=>{if(m.type()==='error'&&!/ERR_INTERNET|apis.google|permission|gapi|ERR_|offline/i.test(m.text()))console.log(n,'CONSOLA',m.text().slice(0,250))});p.on('dialog',d=>d.accept());
await p.goto(`http://127.0.0.1:${s.address().port}/`);await p.waitForSelector('.grupo');await p.waitForSelector('[data-acao=dados][data-fase=sem_conta]');return{p,ctx,n}};
const est=x=>x.p.evaluate(()=>JSON.parse(localStorage['comparador-supermercados']||'null'));
const entrar=async(x,fase='ligado')=>{await x.p.click('[data-acao=dados]');await x.p.click('[data-op=entrar]');await x.p.waitForSelector(`[data-acao=dados][data-fase=${fase}]`,{timeout:15000});await x.p.click('dialog [data-fechar]')};
const ate=async(f,m,ms=8000)=>{const t=Date.now();while(Date.now()-t<ms){if(await f())return console.log('ok ',m);await new Promise(r=>setTimeout(r,100))}console.log('FALHA',m)};
const marcar=(x,id)=>x.p.evaluate(i=>document.querySelector(`[data-muda=produto][data-id=${i}]`).click(),id);
const item=async(x,id)=>(await est(x))?.lista.find(i=>i.produto_id===id);
const nPreco=async(x,id,loja,v,marca)=>{await x.p.evaluate(()=>document.querySelector('[data-ir=catalogo]').click());await x.p.evaluate(i=>document.querySelector(`[data-acao=abrir-produto][data-id=${i}]`).click(),id);await x.p.click(`[data-acao=novo-preco][data-loja=${loja}]`);await x.p.fill('dialog [name=preco_normal]',v);await x.p.fill('dialog [name=marca]',marca);await x.p.fill('dialog [name=peso_kg]','1');await x.p.click('dialog [type=submit]');await x.p.waitForSelector('dialog',{state:'detached'});await x.p.click('#nav [data-ir=lista]')};
try{

const catalogo=JSON.parse(fs.readFileSync(require('path').resolve(__dirname,'../../data/db.json'))).produtos;const lk='lista='+catalogo.filter(x=>!x.variantes.length&&x.id!=='sal').slice(0,41).map(x=>x.id+'=1').join(',')+'';
const [A,B]=await Promise.all([novo('A','a@teste.pt'),novo('B','b@teste.pt')]);
await entrar(A);await entrar(B);
await marcar(A,'sal');await ate(async()=>!!await item(B,'sal'),'sincroniza');eq([(await est(A)).db.produtos.length,(await est(B)).db.produtos.length],[51,51],'conta antiga com 51');
const url=B.p.url().split('#')[0];for(const x of [A,B])await x.p.evaluate(async()=>{for(const k of await caches.keys())await (await caches.open(k)).delete(new URL('data/db.json',location).href)});await B.p.goto('about:blank');
// com o B fechado, A muda uma definição e apaga um produto
await A.p.click('#nav [data-ir=descontos]');await A.p.locator('[data-muda=gastar][data-loja=pingo-doce]').fill('200');await A.p.keyboard.press('Tab');await A.p.waitForTimeout(500);
antigo=false;
await B.p.goto(url+'#'+lk);await B.p.waitForSelector('dialog button[type=submit]',{timeout:15000});
eq((await est(B)).db.definicoes.lojas['pingo-doce'].teto_compras,200,'definição do outro telemóvel não se perde');
await B.p.click('dialog button[type=submit]');
await ate(async()=>{const e=await est(A);return e.db.produtos.length===catalogo.length&&e.db.listas.some(l=>l.id==='compras-habituais'&&l.artigos.length===41)},'produtos e lista chegam ao outro telemóvel');
await ate(async()=>(await est(A)).lista.length===41&&(await est(B)).lista.length===41,'lista aberta nos dois');eq((await est(A)).db.listas.length,2,'a lista anterior ficou guardada');eq((await est(A)).db.definicoes.lojas['pingo-doce'].teto_compras,200,'definição mantida');
await A.p.reload();await A.p.waitForSelector('[data-acao=dados][data-fase=ligado]');await A.p.waitForTimeout(800);eq((await est(A)).db.produtos.length,catalogo.length,'reabrir não duplica');
await B.p.click('#nav [data-ir=lista]');await B.p.waitForTimeout(300);await B.p.screenshot({path:process.env.ENSAIOS_ECRAS+'/h2.png'});
}catch(e){console.log('PAROU',e.message.slice(0,500))}
await b.close();srvs.forEach(s=>s.close());process.exit()})()
