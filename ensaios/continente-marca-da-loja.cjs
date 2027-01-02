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
await p.waitForTimeout(4000);
const w=n=>p.waitForTimeout(n);
await p.evaluate(async()=>{const m=await import('/app/vistas/atualizar-continente.js');m.atualizarContinente()});await p.click('[data-copiar]');await w(300);
const ped=await p.evaluate(()=>navigator.clipboard.readText());const L=ped.split('\n').filter(x=>/^\d+\. /.test(x));console.log(L.join('\n'));ok(!/Pingo Doce|Planícies/.test(L.join()),'pedido sem marca Pingo Doce');
const num=r=>L.findIndex(x=>r.test(x))+1;const resp=`${num(/Feijão/)} | Feijão Encarnado Cozido Continente | Continente | 420 g (260 g escorrido) | 0,84 € | - | 3,23 €/kg\n${num(/Polpa/)} | Polpa de Tomate com Cebola e Alho Continente | Continente | 500 g | 1,39 € | - | 2,78 €/kg`;
await p.evaluate(t=>navigator.clipboard.writeText(t),resp);await p.click('[data-colar-resposta]');await w(900);console.log((await D()).slice(0,600));await p.screenshot({path:process.env.ENSAIOS_ECRAS+'/ct.png'});
ok(await p.locator('dialog .visto input:checked').count()===2,'os dois com visto');await p.locator('dialog [type=submit]').click();await w(3500);
const F=await p.evaluate(async()=>{const P=await import('/app/precos.js');return P.ofertas().filter(o=>o.loja==='continente').map(o=>[o.produto_id,o.nome,o.preco_normal])});console.log(JSON.stringify(F));
ok(F.length===2&&F.some(x=>x[0]==='u2')&&F.some(x=>x[0]==='u3'),'ficaram no feijão e na polpa');
const C=await p.evaluate(async()=>(await import('/app/calculo.js')).calculo.resultado.comparacao.lojas.find(l=>l.loja==='continente').linhas.map(x=>[x.produto_id,x.valor,x.metrica]));console.log(JSON.stringify(C));ok(C.length===2,'contam na comparação do Continente');

// a cebola do Pingo Doce ("aos Cubos") pede-se também por "picada", e a de 600 g do Continente serve e conta ao kg
const ceb=L.find(x=>/Cebola aos Cubos/.test(x)&&!/Polpa/.test(x));ok(/\(também pode chamar-se [^)]*cebola picada/.test(ceb)&&/400 g ou, se não houver, o tamanho mais parecido, marca Continente/.test(ceb),'pede também por "cebola picada"');
await p.evaluate(()=>document.querySelectorAll('dialog').forEach(d=>d.close()));await p.evaluate(async()=>{const m=await import('/app/vistas/atualizar-continente.js');m.atualizarContinente()});await w(300);await p.click('dialog [data-copiar]');await w(300);
const n2=(await p.evaluate(()=>navigator.clipboard.readText())).split('\n').find(x=>/^\d+\. Cebola aos Cubos/.test(x)).split('.')[0];
await p.evaluate(t=>navigator.clipboard.writeText(t),n2+' | Cebola Picada Continente | Continente | 600 g | 1,49 € | - | 2,48 €/kg');await p.click('dialog [data-colar-resposta]');await w(900);console.log((await D()).slice(0,500));
ok(await p.locator('dialog .visto').filter({hasText:'Cebola Picada'}).locator('input').isChecked(),'reconhece a cebola, com visto');await p.locator('dialog [type=submit]').click();await w(3500);
const cb=await p.evaluate(async()=>{const r=(await import('/app/calculo.js')).calculo.resultado;return {l:r.comparacao.lojas.find(l=>l.loja==='continente').linhas.find(x=>x.produto_id==='u1'),a:r.por_artigo.find(x=>x.produto_id==='u1')}});console.log(JSON.stringify(cb));ok(cb.l?.valor===1.49&&cb.l.traz===.6,'conta na comparação, com 600 g');
await b.close();s.close()})().catch(e=>{console.log('PAROU',e.message.slice(0,300));process.exit(1)});