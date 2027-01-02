const {chromium,devices}=require('playwright');const http=require('http'),fs=require('fs'),path=require('path');const R=require('path').resolve(__dirname,'..');
const T={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.json':'application/json','.png':'image/png'};
(async()=>{const s=http.createServer((q,r)=>{let u=decodeURIComponent(new URL(q.url,'http://x').pathname);if(u.endsWith('/'))u+='index.html';const f=path.join(R,u);if(!fs.existsSync(f)){r.writeHead(404);return r.end()}r.writeHead(200,{'content-type':T[path.extname(f)]||'text/plain'});r.end(fs.readFileSync(f))});await new Promise(r=>s.listen(0,'127.0.0.1',r));const A='http://127.0.0.1:'+s.address().port+'/';
const b=await chromium.launch();const c=await b.newContext({...devices['Pixel 7'],locale:'pt-PT',permissions:['clipboard-read','clipboard-write']});const p=await c.newPage();const ok=(a,m)=>console.log(a?'ok ':'FALHA',m);p.on('pageerror',e=>console.log('ERRO',e.message));p.on('dialog',d=>{console.log('AVISO',d.message());d.accept()});p.setDefaultTimeout(8000);
const tile=(id,n,pr,q,u)=>`<div class="ct-inner" data-product-tile-impression='${JSON.stringify({id,name:n,price:pr,brand:'Continente'}).replace(/'/g,'&#39;').replace(/"/g,'&quot;')}'><a href="/produto/p-${id}.html?x=1"><img data-src="https://www.continente.pt/dw/image/v2/a/images/col/${id}.jpg?sw=280"></a><h2>${n}</h2><p class="pwc-tile--quantity">${q}</p><span>${String(pr).replace('.',',')}€</span><span>${u}</span></div>`;
let modo='tiles';await c.route(/continente\.pt/,r=>/image/.test(r.request().url())?r.abort():r.fulfill({contentType:'text/html; charset=utf-8',headers:{'content-security-policy':"script-src 'self'"},body:'<!doctype html><body><p>Olá Maria, Rua Tal 5</p>'+(modo==='tiles'?tile('11','Leite UHT Meio Gordo Continente',5.34,'emb. 6 x 1 lt','0,89€/lt')+tile('12','Arroz Agulha Continente',1.15,'emb. 1 kg','1,15€/kg')+tile('13','Coisa Estranha 100%',2.5,'emb. 500 gr','5,00€/kg'):modo==='texto'?'<div>Arroz Basmati Cigala</div><div>emb. 1 kg</div><div>3,49€</div><div>3,49€/kg</div>':'<p>nada</p>')}));
await p.goto(A);await p.waitForSelector('.grupo');await p.evaluate(async()=>{const e=await import('/app/estado.js');e.alterar(x=>{x.lista=['batatas','bloco-sanitario','bolachas-wafer-baunilha','champo'].map(q=>{const y=x.db.produtos.find(z=>z.id===q);return {produto_id:q,variante:null,quantidade:y.quantidade_padrao||1,unidade:y.metrica}})})});
const D=async()=>(await p.innerText('dialog')).replace(/\n+/g,' | ');




await p.evaluate(async()=>{const e=await import('/app/estado.js'),P=await import('/app/precos.js');await P.carregarArtigos();const J=P.todosArtigos();
const N=[['Azeite Virgem Extra As Nossas Planícies','L',.75],['Cebola aos Cubos Congelada','kg',.4],['Feijão Encarnado em Lata','kg',.26],['Polpa de Tomate com Cebola e Alho','L',.5],['Massa Esparguete Spaghetti','kg',.5]];
e.alterar(s=>{s.riscados={};s.lista=[];N.forEach(([n,m,q],i)=>{const a=J.find(x=>x.loja==='pingo-doce'&&x.nome===n&&/pingo/i.test(x.marca)&&(x.embalagem.peso_kg??x.embalagem.volume_l)===q);const pr={id:'u'+i,nome:n+' Pingo Doce',categoria:'mercearia',metrica:m,variantes:[],quantidade_padrao:q,...(i%2?{artigos_juntos:['pingo-doce|'+a.id]}:{})};s.db.produtos.push(pr);s.lista.push({id:'i'+i,produto_id:pr.id,variante:null,quantidade:q,unidade:m,...(i===4&&{so_lojas:['pingo-doce']})})})})});
await p.click('#nav [data-ir=orcamento]');await p.waitForTimeout(3500);

await p.evaluate(async()=>{const e=await import('/app/estado.js'),P=await import('/app/precos.js');const J=P.todosArtigos();const f=J.find(x=>x.loja==='pingo-doce'&&/Fraldas.*T3 Big Pack/.test(x.nome)&&/rascals/i.test(x.marca)),q=J.find(x=>x.loja==='pingo-doce'&&/Queijo Fundido Light Palitos/i.test(x.nome));
e.alterar(s=>{[[f,'un',68],[q,'kg',.14]].forEach(([a,m,n],i)=>{s.db.produtos.push({id:'f'+i,nome:a.nome+' '+a.marca,categoria:'mercearia',metrica:m,variantes:[],quantidade_padrao:n,so_juntos:true,artigos_juntos:['pingo-doce|'+a.id]});s.lista.push({id:'g'+i,produto_id:'f'+i,variante:null,quantidade:n,unidade:m})})})});

await p.evaluate(async()=>{const e=await import('/app/estado.js');e.alterar(s=>{s.db.definicoes.poupanca_minima_dividir=5;s.lista.find(i=>i.produto_id==='u4').so_lojas=[]})});await p.waitForTimeout(4000);
await p.locator('.destaque').evaluate(x=>{x.scrollIntoView();scrollBy(0,-90)});await p.screenshot({path:process.env.ENSAIOS_ECRAS+'/mi1.png'});
ok(/Compra tudo no Pingo Doce/.test(await p.innerText('.destaque')),'recomenda uma loja');
await p.click('[data-plano=dividir]');await p.waitForTimeout(800);let v=(await p.innerText('#vista')).replace(/\n+/g,' | ');console.log(v.slice(0,700));
ok(/Uma lista para cada supermercado/.test(v)&&(await p.locator('section h2.loja').count())===2,'duas listas');await p.screenshot({path:process.env.ENSAIOS_ECRAS+'/mi2.png'});
await p.locator('.talao>ul [data-muda=riscar]').first().check();await p.waitForTimeout(1500);ok((await p.locator('section h2.loja').count())===2,'riscar mantém as duas listas');
console.log(await p.locator('.chip[aria-pressed=true]').first().innerText());
await p.click('#nav [data-ir=orcamento]');await p.waitForTimeout(1500);await p.click('[data-plano=recomendado]');await p.waitForTimeout(600);ok((await p.locator('.chip[aria-pressed=true]').first().innerText())==='Recomendado','volta ao recomendado');
await p.setViewportSize({width:320,height:700});ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'cabe em 320');
await b.close();s.close()})().catch(e=>{console.log('PAROU',e.message.slice(0,300));process.exit(1)});