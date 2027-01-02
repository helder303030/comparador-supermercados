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
const [A,B]=await Promise.all([novo('A','a@teste.pt'),novo('B','b@teste.pt')]);
const muda=(x,f,...a)=>x.p.evaluate(async([c,a])=>{const e=await import('/app/estado.js');e.alterar(s=>eval('('+c+')')(s,...a))},[String(f),a]).catch(async()=>{});
const ve=async(x,f)=>new Function('s','return ('+String(f)+')(s)')(await est(x));
// CSP impede eval na página: usar a app verdadeira para as escolhas
const P=(s,id)=>s.db.produtos.find(p=>p.id===id);
const onde=async(x,id,lj)=>{await x.p.click('#nav [data-ir=lista]');if(!(await item(x,id)))await marcar(x,id);await x.p.click('[data-acao=onde][data-id='+id+']');await x.p.check('[name=loja-'+lj+']');await x.p.selectOption('[name=marca]','propria');await x.p.click('dialog button[type=submit]');await x.p.waitForSelector('dialog',{state:'detached'})};
console.log('faixa B:',(await B.p.innerText('#ligacao')).replace(/\n/g,' '));await B.p.screenshot({path:'faixa.png'});
await entrar(A);await A.p.waitForTimeout(500);eq(await A.p.innerText('#ligacao'),'','A ligado não mostra a faixa');
// ela escolhe ANTES de entrar
await onde(B,'leite','continente');await B.p.click('.estrela[data-id=leite]');
await B.p.click('#nav [data-ir=descontos]');await B.p.locator('label:has-text("15/15") input').check();
await B.p.click('[data-acao=entrar]');await B.p.waitForSelector('[data-acao=dados][data-fase=ligado]',{timeout:15000});
await ate(async()=>{const s=await est(A),p=P(s,'leite');return p.so_lojas?.[0]==='continente'&&p.so_marca==='propria'&&p.favorito?.length===1},'antes de entrar: loja, marca e favorito chegam a A');
await ate(async()=>(await est(A)).db.perfis.find(x=>x.id==='base-pingo-doce').camada_c.patamares.find(x=>x.id==='15-15').ativo,'antes de entrar: 15/15 chega a A');
// ligados: cada ecrã, dela para ele
await onde(B,'sal','pingo-doce');await ate(async()=>P(await est(A),'sal').so_lojas?.[0]==='pingo-doce','loja e marca');await A.p.waitForTimeout(300);eq(await A.p.locator('li.produto:has([data-acao=favorito][data-id=sal]) [data-acao=onde]').innerText().catch(()=>null)!==null,true,'aparece no ecrã de A: '+await A.p.locator('[data-acao=onde][data-id=sal]').innerText());
await B.p.click('.estrela[data-id=sal]');await ate(async()=>P(await est(A),'sal').favorito?.length===1,'favorito');await B.p.click('.estrela[data-id=sal]');await ate(async()=>!P(await est(A),'sal').favorito,'tirar favorito');eq(P(await est(A),'sal').so_lojas,['pingo-doce'],'a loja mantém-se');
const igual=async m=>{const n=s=>{const o=JSON.parse(JSON.stringify(s,(k,v)=>v&&typeof v==='object'&&!Array.isArray(v)?Object.fromEntries(Object.entries(v).sort()):v));for(const k of ['produtos','perfis','ofertas','cupoes','listas','cartoes'])o.db[k].sort((a,b)=>a.id<b.id?-1:1);o.lista.sort((a,b)=>a.produto_id<b.produto_id?-1:1);delete o.db.historico;return JSON.stringify(o)};await ate(async()=>n(await est(A))===n(await est(B)),m)};
await B.p.click('#nav [data-ir=descontos]');const rs=await B.p.locator('#vista input[type=radio],#vista input[type=checkbox]').count();let k=0;for(let i=0;i<rs;i++){const e=B.p.locator('#vista input[type=radio],#vista input[type=checkbox]').nth(i);if(await e.isVisible().catch(()=>false)){const antes=JSON.stringify((await est(B)).db);await e.click({timeout:1500}).catch(()=>{});if(JSON.stringify((await est(B)).db)!==antes)k++}}await igual('descontos e formas de pagamento: '+k+' mudanças, tudo igual em A');
await B.p.click('[data-acao=novo-cartao]');await B.p.fill('dialog [name=nome]','X');await B.p.fill('dialog [name=pct]','3');await B.p.click('dialog [type=submit]');await igual('cartões');
await nPreco(B,'sal','pingo-doce','0,40','PD');await igual('preço à mão');
await B.p.click('#nav [data-ir=lojas]');await B.p.waitForSelector('[data-muda=riscar]');await B.p.locator('[data-muda=riscar]').first().check();await ate(async()=>Object.keys((await est(A)).riscados).length===1,'riscado na loja');
await B.p.locator('.artigo button').first().click();await B.p.fill('dialog [name=preco]','0,55');await B.p.click('dialog [type=submit]');await B.p.waitForSelector('dialog',{state:'detached'});await ate(async()=>(await est(A)).lista.some(i=>i.oferta?.preco_normal===0.55&&i.fixo),'preço confirmado na loja chega a A');
await B.p.locator('[data-acao=juntar-artigo]').first().click();await B.p.fill('[name=termo]','vela');await B.p.click('[data-mao]');await B.p.fill('[name=preco]','3');await B.p.click('dialog [type=submit]');await B.p.waitForSelector('dialog',{state:'detached'});await ate(async()=>(await est(A)).lista.some(i=>i.extra?.nome==='vela'),'artigo fora do plano chega a A');
await B.p.evaluate(()=>{navigator.mediaDevices.getUserMedia=()=>Promise.reject(new Error('x'))}).catch(()=>{});
await B.p.locator('[data-acao=ler-codigo]').first().click();await B.p.fill('dialog [name=codigo]','5601260047108');await B.p.click('dialog [type=submit]');await B.p.click('[data-mao]');await B.p.fill('[name=nome]','Bolachas');await B.p.fill('[name=preco]','1,20');await B.p.click('dialog [type=submit]');await B.p.waitForSelector('dialog',{state:'detached'});await ate(async()=>(await est(A)).db.codigos?.[0]?.id==='5601260047108','código aprendido chega a A');await ate(async()=>Object.keys((await est(A)).riscados).length===3,'os três no carrinho em A');
await B.p.evaluate(async()=>{const e=await import('/app/estado.js');e.alterar(x=>{x.db.faturas=[{id:'f1',loja:'pingo-doce',data:'2026-12-30',total:3,lida:'x',foto:false,lista_id:null,talao:null,outros:[],artigos:[{nome:'VELA',quantidade:1,preco:3,valor:3,a_peso:false,embalagem:{}}]}];x.db.produtos.find(p=>p.id==='agua-com-gas').tamanho='pequena'})});
await ate(async()=>{const s=await est(A);return s.db.faturas?.[0]?.id==='f1'&&P(s,'agua-com-gas').tamanho==='pequena'},'fatura e tamanho chegam a A');
await A.p.click('#nav [data-ir=lojas]');await A.p.waitForSelector('.carrinho');console.log('A vê:',(await A.p.innerText('.contas-loja')).replace(/\n+/g,' | '));
await A.p.click('#nav [data-ir=lista]');
// os dois mudam o mesmo produto, ele sem internet
await A.p.click('#nav [data-ir=lista]');await B.p.click('#nav [data-ir=lista]');await A.ctx.setOffline(true);await A.p.waitForTimeout(300);await A.p.click('.estrela[data-id=sal]');await onde(B,'sal','auchan');await A.ctx.setOffline(false);
await ate(async()=>{const a=P(await est(A),'sal'),b=P(await est(B),'sal');return a.favorito?.length&&b.favorito?.length&&a.so_lojas.includes('auchan')&&b.so_lojas.includes('auchan')},'mesmo produto nos dois, um sem internet: ficam as duas mudanças',25000);
// Artigos do Continente trazidos com o atalho: passam para o outro, mesmo trazidos sem internet, e nenhum apaga os do outro.
const ac=x=>x.p.evaluate(async()=>(await import('/app/artigos-continente.js')).artigosDoAtalho().map(a=>a.id+':'+a.preco_normal).sort());
const traz=(x,l)=>x.p.evaluate(async l=>{(await import('/app/artigos-continente.js')).guardarArtigos(l.map(([id,preco])=>({loja:'continente',id,nome:'Queijo com Nozes '+id,marca:'Teste',preco,preco_normal:null,medida:'200 gr',por_medida:null,endereco:'https://www.continente.pt/produto/queijo-'+id+'.html',imagem:null})))},l);
await traz(A,Array.from({length:120},(_,k)=>[String(9000+k),1+k/100]));await ate(async()=>(await ac(B)).length===120,'artigos do Continente chegam ao outro');
await B.ctx.setOffline(true);await B.p.waitForTimeout(200);await traz(B,[['9000',5],['9900',2]]);await traz(A,[['9901',3]]);await B.ctx.setOffline(false);
await ate(async()=>{const a=await ac(A),b=await ac(B);return a.length===122&&a.includes('9000:5')&&JSON.stringify(a)===JSON.stringify(b)},'trazidos sem internet: juntam-se aos do outro',25000);
await A.p.evaluate(async()=>{await (await import('/app/artigos-continente.js')).ligarCodigo('5600000002022','9000')});await ate(async()=>await B.p.evaluate(async()=>(await import('/app/artigos-continente.js')).artigoComCodigo('5600000002022')?.id)==='9000','código de barras do Continente chega ao outro',25000);
// Preços repetidos de antes de 02/01/2027: um telemóvel arruma, o outro fica igual e continua a contar com eles.
await traz(A,Array.from({length:200},(_,k)=>[String(8000+k),1+k/100]));await ate(async()=>(await ac(B)).length===322,'mais 200 artigos no outro',25000);
await A.p.evaluate(async()=>{const a=await import('/app/artigos-continente.js');await a.ligarArtigos();const e=await import('/app/estado.js');const l=a.artigosDoAtalho().filter(x=>/^8\d{3}$/.test(x.id)).flatMap(x=>a.ofertaDoAtalho('auto-continente-'+x.id+'-queijo-com-trufa')??[]).map(({automatico,avulso,...o})=>o);console.log(l.length);e.alterar(x=>l.forEach(o=>e.gravarOferta(x,o)))});
const rep=x=>x.p.evaluate(async()=>{const d=(await import('/app/estado.js')).estado.db;return[d.ofertas.filter(o=>/^auto-continente-8\d{3}-/.test(o.id)).length,d.historico.filter(o=>/^auto-continente-8\d{3}-/.test(o.oferta_id)).length].join()});
await ate(async()=>await rep(B)==='200,200','os repetidos chegam ao outro',25000);await A.p.evaluate(async()=>(await import('/app/artigos-continente.js')).reverArtigos());
await ate(async()=>await rep(A)==='0,0'&&await rep(B)==='0,0','arrumados num, saem dos dois',25000);
await ate(async()=>(await ac(B)).length===322&&await B.p.evaluate(async()=>{await (await import('/app/artigos-continente.js')).ligarArtigos();return(await import('/app/precos.js')).ofertas().some(o=>/^auto-continente-8\d{3}-/.test(o.id))}),'e o outro continua a contar com eles');
await igual('no fim, tudo igual nos dois');await A.p.setViewportSize({width:320,height:700});
}catch(e){console.log('PAROU',e.message.slice(0,500))}
await b.close();srvs.forEach(s=>s.close());process.exit()})()
