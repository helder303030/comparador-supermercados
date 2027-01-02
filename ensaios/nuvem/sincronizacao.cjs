const {chromium,devices}=require('playwright');const http=require('http'),fs=require('fs'),path=require('path');
const R=require('path').resolve(__dirname,'../..');const T={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.json':'application/json','.png':'image/png','.webmanifest':'application/manifest+json'};
const servir=conta=>new Promise(res=>{const s=http.createServer((q,r)=>{let u=decodeURIComponent(new URL(q.url,'http://x').pathname);if(u.endsWith('/'))u+='index.html';const f=path.join(R,u);if(!fs.existsSync(f)){r.writeHead(404);return r.end()}let d=fs.readFileSync(f);
if(u==='/index.html')d=String(d).replace("connect-src 'self'","connect-src 'self' http://127.0.0.1:*");
if(u==='/firebase-config.js')d+=`\nexport const emulador={auth:'http://127.0.0.1:9099',firestore:8085,conta:${JSON.stringify(conta)}};`;
r.writeHead(200,{'content-type':T[path.extname(f)]||'text/plain'});r.end(d)});s.listen(0,'127.0.0.1',()=>res(s))});
const eq=(a,b,m)=>console.log(JSON.stringify(a)===JSON.stringify(b)?'ok ':'FALHA',m,JSON.stringify(a)===JSON.stringify(b)?'':JSON.stringify(a)+' != '+JSON.stringify(b));
(async()=>{const b=await chromium.launch();const srvs=[];
const novo=async(n,email)=>{const s=await servir({sub:n,email,email_verified:true});srvs.push(s);const ctx=await b.newContext({...devices['Pixel 7'],locale:'pt-PT'});const p=await ctx.newPage();await require('../abrir.cjs')(p);p.setDefaultTimeout(6000);
p.on('pageerror',e=>console.log(n,'ERRO',e.message));p.on('console',m=>{if(m.type()==='error'&&!/ERR_INTERNET|apis.google|permission|gapi|ERR_|offline/i.test(m.text()))console.log(n,'CONSOLA',m.text().slice(0,250))});p.on('dialog',d=>d.accept());
await p.goto(`http://127.0.0.1:${s.address().port}/`);await p.waitForSelector('.grupo');await p.waitForSelector('[data-acao=dados][data-fase=sem_conta]');return{p,ctx,n}};
const est=x=>x.p.evaluate(()=>JSON.parse(localStorage['comparador-supermercados']||'null'));
const entrar=async(x,fase='ligado')=>{await x.p.click('[data-acao=dados]');await x.p.click('[data-op=entrar]');await x.p.waitForSelector(`[data-acao=dados][data-fase=${fase}]`,{timeout:15000});await x.p.click('dialog [data-fechar]')};
const ate=async(f,m,ms=8000)=>{const t=Date.now();while(Date.now()-t<ms){if(await f())return console.log('ok ',m);await new Promise(r=>setTimeout(r,100))}console.log('FALHA',m)};
const marcar=(x,id)=>x.p.evaluate(i=>document.querySelector(`[data-muda=produto][data-id=${i}]`).click(),id);
const item=async(x,id)=>(await est(x))?.lista.find(i=>i.produto_id===id);
const nPreco=async(x,id,loja,v,marca)=>{await x.p.evaluate(()=>document.querySelector('[data-ir=catalogo]').click());await x.p.evaluate(i=>document.querySelector(`[data-acao=abrir-produto][data-id=${i}]`).click(),id);await x.p.click(`[data-acao=novo-preco][data-loja=${loja}]`);await x.p.fill('dialog [name=preco_normal]',v);await x.p.fill('dialog [name=marca]',marca);await x.p.fill('dialog [name=peso_kg]','1');await x.p.click('dialog [type=submit]');await x.p.waitForSelector('dialog',{state:'detached'});await x.p.click('#nav [data-ir=lista]')};
try{
const [A,B,C]=await Promise.all([novo('A','a@teste.pt'),novo('B','b@teste.pt'),novo('C','intruso@teste.pt')]);
await entrar(C,'sem_acesso');console.log('ok  intruso sem acesso');
await marcar(C,'sal');eq(!!(await item(C,'sal')),true,'intruso continua a usar a app local');
await nPreco(A,'arroz-agulha','pingo-doce','1,00','PD');await marcar(A,'arroz-agulha');
await nPreco(B,'arroz-agulha','continente','1,10','CNT');await marcar(B,'leite');
await entrar(A);await entrar(B);
await ate(async()=>(await est(B)).db.ofertas.length===2&&(await est(A)).db.ofertas.length===2,'preços dos dois aparelhos juntos');
await A.p.evaluate(async()=>{const e=await import('/app/estado.js');e.alterar(x=>{x.db.ofertas.push({id:'auto-continente-ia-sal',loja:'continente',produto_id:'sal',variante:'Fino',nome:'Sal Fino',marca:'Continente',preco_normal:.35,preco_imediato:null,retorno_cartao:0,embalagem:{peso_kg:1},data:'2027-01-02',imagem:'https://www.continente.pt/dw/image/x.jpg'})})});
await ate(async()=>{const o=(await est(B)).db.ofertas.find(y=>y.id==='auto-continente-ia-sal');return o?.preco_normal===.35&&o.marca==='Continente'&&/x\.jpg/.test(o.imagem)},'preço do Continente chega ao outro telemóvel, com imagem');
await A.p.evaluate(async()=>{const e=await import('/app/estado.js');e.alterar(x=>{x.db.ofertas=x.db.ofertas.filter(o=>o.id!=='auto-continente-ia-sal')})});await ate(async()=>!(await est(B)).db.ofertas.some(y=>y.id==='auto-continente-ia-sal'),'retirado, sai também do outro');
await ate(async()=>await item(A,'leite')&&await item(B,'arroz-agulha'),'listas juntas');
eq([(await est(A)).db.produtos.length,(await est(B)).db.produtos.length],Array(2).fill(JSON.parse(require('fs').readFileSync(require('path').resolve(__dirname,'../../data/db.json'))).produtos.length),'catálogo sem duplicados');
await marcar(A,'ovos');await ate(()=>item(B,'ovos'),'A -> B em tempo real',3000);
await marcar(B,'ovos');await ate(async()=>!(await item(A,'ovos')),'apagar em B -> A',3000);
// escrever em B enquanto A altera
const q=B.p.locator('[data-muda=qtd][data-k="arroz-agulha::_"]');await q.click();await q.fill('7');await marcar(A,'acucar');await ate(()=>item(B,'acucar'),'chega enquanto B escreve');eq(await q.inputValue(),'7','texto a meio não se perde');await B.p.keyboard.press('Tab');await ate(async()=>(await item(A,'arroz-agulha')).quantidade===7,'quantidade chega a A');
// toques rápidos
await A.p.evaluate(async()=>{for(let i=0;i<8;i++){document.querySelector('[data-acao=mais][data-k="arroz-agulha::_"]').click();await new Promise(r=>setTimeout(r,60))}});await ate(async()=>(await item(B,'arroz-agulha')).quantidade===9,'8 toques rápidos não se perdem');eq((await item(A,'arroz-agulha')).quantidade,9,'A coerente');
// offline + reabrir + voltar
await A.p.evaluate(()=>navigator.serviceWorker.ready);await A.p.reload();await A.p.waitForSelector('[data-fase=ligado]',{timeout:10000});
await A.ctx.setOffline(true);await A.p.reload();await A.p.waitForSelector('.grupo');await marcar(A,'farinha');await marcar(B,'oleo');await A.p.waitForTimeout(800);await A.p.reload();await A.p.waitForSelector('.grupo');eq(!!(await item(A,'farinha')),true,'offline: guardado após reabrir');
await A.ctx.setOffline(false);await ate(()=>item(B,'farinha'),'offline: enviado ao voltar',25000);await ate(()=>item(A,'oleo'),'offline: recebido ao voltar',25000);
// terminar sessão, alterar, entrar
await B.p.click('[data-acao=dados]');await B.p.click('[data-op=sair]');await B.p.waitForSelector('[data-fase=sem_conta]');await B.p.click('dialog [data-fechar]');await marcar(B,'cafe');await marcar(A,'oleo');await entrar(B);await ate(()=>item(A,'cafe'),'alterado sem sessão é enviado');await ate(async()=>!(await item(B,'oleo')),'apagado por outro não ressuscita');
// alteração logo no arranque
await A.p.reload();await A.p.waitForSelector('.grupo');await marcar(A,'sal');await ate(()=>item(B,'sal'),'alteração no arranque é enviada');
await A.p.click('#nav [data-ir=descontos]');await A.p.locator('label:has-text("15/15") input').check();await ate(async()=>(await est(B)).db.perfis.find(x=>x.id==='base-pingo-doce').camada_c.patamares.find(x=>x.id==='15-15').ativo,'promoção ligada em A aparece em B');await A.p.click('[data-acao=novo-cartao]');await A.p.fill('dialog [name=nome]','Azul');await A.p.fill('dialog [name=pct]','3');await A.p.click('dialog [type=submit]');await ate(async()=>(await est(B)).db.cartoes.length===1,'cartão criado em A aparece em B');await A.p.click('#nav [data-ir=lista]');
const L=async x=>(await est(x)).db;const nA=(await est(A)).lista.length;
await A.p.click('[data-acao=guardar-lista]');await A.p.fill('dialog [name=nome]','Mes');await A.p.click('dialog [type=submit]');await ate(async()=>(await L(B)).listas.some(l=>l.nome==='Mes'),'lista guardada em A aparece em B');
await A.p.evaluate(()=>{document.querySelector('#nav [data-ir=lista]').click();document.querySelector('#vista [data-ir=listas]').click()});await A.p.click('[data-acao=nova-lista]');await ate(async()=>(await est(B)).lista.length===0,'nova lista chega a B');await marcar(B,'mel').catch(()=>marcar(B,'sal'));await ate(async()=>(await est(A)).lista.length===1,'artigo de B na lista nova');
await A.p.evaluate(()=>{document.querySelector('#nav [data-ir=lista]').click();document.querySelector('#vista [data-ir=listas]').click()});await A.p.locator('[data-acao=abrir-lista]:has-text("Mes")').click();await ate(async()=>(await est(B)).lista.length===nA&&(await est(A)).lista.length===nA,'reabrir lista: completa nos dois');
const norm=s=>JSON.stringify([s.lista.map(i=>i.produto_id+i.quantidade).sort(),s.db.ofertas.map(o=>o.id).sort(),s.db.historico.length,s.db.listas.map(l=>l.id+l.gravada+l.artigos.length).sort(),s.db.definicoes.lista_aberta]);eq(norm(await est(A)),norm(await est(B)),'A e B iguais no fim');
await A.p.click('[data-acao=dados]');await A.p.screenshot({path:'sync.png'});
}catch(e){console.log('PAROU',e.message.slice(0,500))}
await b.close();srvs.forEach(s=>s.close());process.exit()})()
