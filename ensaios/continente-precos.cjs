const {chromium,devices}=require('playwright');const http=require('http'),fs=require('fs'),path=require('path');const R=require('path').resolve(__dirname,'..');
const T={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.json':'application/json','.png':'image/png'};
(async()=>{const s=http.createServer((q,r)=>{let u=decodeURIComponent(new URL(q.url,'http://x').pathname);if(u.endsWith('/'))u+='index.html';const f=path.join(R,u);if(!fs.existsSync(f)){r.writeHead(404);return r.end()}r.writeHead(200,{'content-type':T[path.extname(f)]||'text/plain'});r.end(fs.readFileSync(f))});await new Promise(r=>s.listen(0,'127.0.0.1',r));const A='http://127.0.0.1:'+s.address().port+'/';
const b=await chromium.launch();const c=await b.newContext({...devices['Pixel 7'],locale:'pt-PT',permissions:['clipboard-read','clipboard-write']});const p=await c.newPage();const ok=(a,m)=>console.log(a?'ok ':'FALHA',m);p.on('pageerror',e=>console.log('ERRO',e.message));p.on('dialog',d=>{console.log('AVISO',d.message());d.accept()});p.setDefaultTimeout(8000);
const tile=(id,n,pr,q,u)=>`<div class="ct-inner" data-product-tile-impression='${JSON.stringify({id,name:n,price:pr,brand:'Continente'}).replace(/'/g,'&#39;').replace(/"/g,'&quot;')}'><a href="/produto/p-${id}.html?x=1"><img data-src="https://www.continente.pt/dw/image/v2/a/images/col/${id}.jpg?sw=280"></a><h2>${n}</h2><p class="pwc-tile--quantity">${q}</p><span>${String(pr).replace('.',',')}€</span><span>${u}</span></div>`;
let modo='tiles';const PX='<svg xmlns="http://www.w3.org/2000/svg" width="88" height="88"><rect width="88" height="88" fill="#cde"/></svg>';await c.route(/static\.pingodoce|www\.auchan/,r=>r.fulfill({contentType:'image/svg+xml',body:PX}));await c.route(/continente\.pt/,r=>/image/.test(r.request().url())?r.fulfill({contentType:'image/svg+xml',body:PX}):r.fulfill({contentType:'text/html; charset=utf-8',headers:{'content-security-policy':"script-src 'self'"},body:'<!doctype html><body><p>Olá Maria, Rua Tal 5</p>'+(modo==='tiles'?tile('11','Leite UHT Meio Gordo Continente',5.34,'emb. 6 x 1 lt','0,89€/lt')+tile('12','Arroz Agulha Continente',1.15,'emb. 1 kg','1,15€/kg')+tile('13','Coisa Estranha 100%',2.5,'emb. 500 gr','5,00€/kg'):modo==='texto'?'<div>Arroz Basmati Cigala</div><div>emb. 1 kg</div><div>3,49€</div><div>3,49€/kg</div>':'<p>nada</p>')}));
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


await p.evaluate(()=>document.querySelectorAll('dialog').forEach(d=>d.close()));
await p.evaluate(async()=>{const e=await import('/app/estado.js');const n=[['Café Solúvel Clássico Delta','kg',.1],['Cebola aos Cubos Congelada Pingo Doce','kg',.4],['Cola zero','L',3],['Macarronete milaneza riscado ge','kg',.5],['Massa de Pimentão','kg',.2],['Massa Letras','kg',.25],['Massa milaneza laços farfalle','kg',.5],['Queijo eru para barrar classic','kg',.1],['Queijo light a vaca que ri palitos','kg',.14],['Fraldas Bebé 6-11kg T3 Big Pack Rascals','un',68],["Maionese Top Down Hellmann's",'kg',.4]];
e.alterar(x=>{x.lista=[];n.forEach(([a,m,q],i)=>{x.db.produtos.push({id:'z'+i,nome:a,categoria:'mercearia',metrica:m,variantes:[],variante_padrao:null,quantidade_padrao:q,criado:true});x.lista.push({produto_id:'z'+i,variante:null,quantidade:q,unidade:m,...(i===2&&{tamanho:'grande',so_marca:'Coca-Cola'})})})})});await w(6000);
await p.evaluate(async()=>{(await import('/app/vistas/atualizar-continente.js')).atualizarContinente()});await p.click('[data-copiar]');await w(300);
const T2=await p.evaluate(()=>navigator.clipboard.readText());console.log(T2);const P2=T2.split('\n').filter(x=>/^\d+\. /.test(x));const N=r=>P2.findIndex(x=>r.test(x))+1;
await p.evaluate(t=>navigator.clipboard.writeText(t),`${N(/Coca|Cola/)} | Refrigerante com Gás Cola Zero | Coca-Cola | 4 x 1 L | - | 5,40 € | 1,35 €/l\n${N(/Cebola/)} | não há\n${N(/acarronete/)} | Massa Macarronete Penne Grande Riscado | Milaneza | 500 g | - | 1,03 € | 2,06 €/kg\n${N(/Farfalle/i)} | Massa Laços Farfalle | Milaneza | 500 g | - | 1,09 € | 2,18 €/kg\n${N(/Palitos/i)} | Queijo Fundido Light Palitos | A Vaca que ri | 140 g | - | 1,99 € | 14,21 €/kg\n${N(/Caf/)} | Café Solúvel Delta | Delta | 100 g | - | 3,59 € | 35,90 €/kg\n${N(/Queru|eru/i)} | Queijo Fundido para Barrar ERU Queru | ERU Queru | 200 g | - | 2,39 € | 11,95 €/kg\n${N(/Fraldas/)} | Box Fraldas Premium 6-11kg T3 | Rascals | 68 un. | - | 15,99 € | 0,24 €/un.`);
await p.click('[data-colar-resposta]');await w(900);const X=await D();console.log(X);console.log('IMGS',await p.locator('dialog .visto img.mini').count(),await p.locator('dialog .visto a').first().getAttribute('href'));await p.locator('dialog .visto').nth(1).scrollIntoViewIfNeeded();await p.screenshot({path:process.env.ENSAIOS_ECRAS+'/cv.png'});
ok(/Não há no Continente: Cebola/.test(X)&&!/respondeu a[^.]*Cebola/.test(X),'não há, à parte');ok((X.match(/será este/g)||[]).length===1&&/Penne[^>]*→[^>]*será este/.test(X),'só o Penne na dúvida');
await p.locator('dialog [type=submit]').click();await w(2500);console.log((await D()).slice(0,420));ok(/Não há no Continente: Cebola/.test(await D()),'a janela seguinte diz o que não há');await p.click('[data-copiar]');await w(300);const T3=await p.evaluate(()=>navigator.clipboard.readText());console.log(T3.split('Como')[0]);ok(!/Cebola/.test(T3),'não volta a pedir a cebola hoje');

await p.click('dialog [data-rever]');await w(900);const RV=await D();ok((RV.match(/já guardado/g)||[]).length===7-1&&/Penne[^>]*→[^>]*será este/.test(RV),'volta a ver a resposta, com os guardados marcados');
await p.locator('dialog .visto input:not(:checked)').check();await p.locator('dialog [type=submit]').click();await w(1500);
const G=await p.evaluate(async()=>(await import('/app/estado.js')).estado.db.ofertas.filter(o=>o.loja==='continente').map(o=>o.nome));ok(G.filter(x=>/Penne/.test(x)).length===1&&G.length===7,'o visto posto depois ficou guardado, sem repetir');
ok(await p.evaluate(()=>{const d=document.documentElement;return d.scrollWidth<=d.clientWidth}),'sem transbordar');

await p.evaluate(()=>document.querySelectorAll('dialog').forEach(d=>d.close()));await p.evaluate(async()=>{(await import('/app/vistas/atualizar-continente.js')).atualizarContinente()});await w(400);
await p.locator('dialog details',{hasText:'Trazer as imagens'}).locator('summary').click();await p.click('dialog [data-imagens]');ok(/endereço da imagem/.test(await p.evaluate(()=>navigator.clipboard.readText())),'copia a mensagem das imagens');
const U=x=>'https://bdvs-prd.my.commercecloud.salesforce.com/dw/image/v2/BDVS_PRD/on/demandware.static/-/Sites-col-master-catalog/default/dw1/images/col/'+x+'-frente.jpg?sw=2000&sh=2000';
const NN=['Refrigerante com Gás Cola Zero Coca-Cola','Massa Macarronete Penne Grande','Massa Laços Farfalle Milaneza','Queijo Fundido Light Palitos A Vaca que ri','Café Solúvel Delta','Queijo Fundido para Barrar ERU Queru','Box Fraldas Premium 6-11kg T3 Rascals'];
await p.evaluate(t=>navigator.clipboard.writeText(t),NN.map((x,i)=>`${i+1} | ${x} | ${U('1/'+i)}`).join('\n'));await p.locator('dialog details',{hasText:'Trazer as imagens'}).locator('[data-colar-resposta]').click();await w(1200);
const im=await p.locator('dialog .visto img.mini').evaluateAll(l=>l.map(x=>[x.src,x.naturalWidth]));ok(im.length===7&&im.every(x=>/www\.continente\.pt\/dw.*sw=280/.test(x[0])&&x[1]>0),'7 imagens do Continente, e abrem ('+im.length+')');
ok((await p.evaluate(async()=>(await import('/app/estado.js')).estado.db.ofertas.filter(o=>o.loja==='continente'&&/www\.continente\.pt\/dw/.test(o.imagem??'')).length))===7,'ficam guardadas');await p.screenshot({path:process.env.ENSAIOS_ECRAS+'/ci.png'});
ok(await p.evaluate(()=>{const d=document.documentElement;return d.scrollWidth<=d.clientWidth}),'sem transbordar 2');

await p.evaluate(()=>document.querySelectorAll('dialog').forEach(d=>d.close()));
await p.evaluate(()=>{location.hash='#catalogo'});await w(500);await p.locator('nav a,nav button').filter({hasText:'Catálogo'}).first().click().catch(()=>{});await w(600);
await p.locator('input[type=search]').first().fill('milaneza laços');await w(900);await p.getByText('Massa milaneza laços farfalle').first().click();await w(900);
const K=p.locator('section.cartao').filter({hasText:'Continente'}).filter({hasText:'Farfalle'});const kt=(await K.allInnerTexts()).join(' ').replace(/\n+/g,' | ');console.log('CAT',kt.slice(0,300));ok(/Massa Laços Farfalle · Milaneza/.test(kt)&&await K.locator('img.mini').count()>=1,'no Catálogo: imagem e descrição');
await K.first().scrollIntoViewIfNeeded();await p.screenshot({path:process.env.ENSAIOS_ECRAS+'/cat.png'});ok(await p.evaluate(()=>{const d=document.documentElement;return d.scrollWidth<=d.clientWidth}),'sem transbordar 3');

const abre=()=>p.evaluate(async()=>{document.querySelectorAll('dialog').forEach(d=>d.close());(await import('/app/vistas/atualizar-continente.js')).atualizarContinente()});
await abre();await w(400);ok(/Pedir a lista toda outra vez \(11\)/.test(await D()),'botão da lista toda');await p.screenshot({path:process.env.ENSAIOS_ECRAS+'/todos.png'});
await p.click('[data-todos]');await w(300);ok(/Copiar pedido \(11\)/.test(await D()),'11 no pedido');await p.click('[data-copiar]');await w(300);
const T4=await p.evaluate(()=>navigator.clipboard.readText());ok(/destes 11 produtos/.test(T4)&&/Farfalle/.test(T4)&&/Cebola/.test(T4),'vão todos');
await abre();await w(400);ok(/A lista toda: 11/.test(await D()),'fechar e abrir não perde o pedido');
const nf=T4.split('\n').find(x=>/Farfalle/.test(x)).split('.')[0];await p.evaluate(t=>navigator.clipboard.writeText(t),nf+' | Massa Laços Farfalle | Milaneza | 500 g | - | 0,99 € | 1,98 €/kg');await p.locator('dialog [data-colar-resposta]').first().click();await w(900);await p.locator('dialog [type=submit]').click();await w(1500);
const fz=await p.evaluate(async()=>(await import('/app/estado.js')).estado.db.ofertas.filter(o=>o.loja==='continente'&&/Farfalle/.test(o.nome)).map(o=>[o.preco_imediato??o.preco_normal,!!o.imagem]));ok(JSON.stringify(fz)==='[[0.99,true]]','preço novo no lugar do antigo, com a imagem '+JSON.stringify(fz));

await p.evaluate(()=>document.querySelectorAll('dialog').forEach(d=>d.close()));const voltar=p.locator('[data-acao=fechar-produto]');if(await voltar.count())await voltar.first().click();await w(500);
await p.locator('input[type=search]').first().fill('queijo fundido');await w(1500);const dl=(await p.locator('#das-lojas li').filter({hasText:'Continente'}).allInnerTexts()).map(x=>x.replace(/\n+/g,' | '));console.log('DL',dl);
ok(dl.some(x=>/ERU Queru/.test(x))&&await p.locator('#das-lojas li').filter({hasText:'ERU Queru'}).locator('img[src*="continente.pt/dw"]').count()===1,'pesquisa do Catálogo mostra o do Continente com foto');
await p.locator('#das-lojas').scrollIntoViewIfNeeded();await p.screenshot({path:process.env.ENSAIOS_ECRAS+'/pesq.png'});
await p.locator('#das-lojas li').filter({hasText:'ERU Queru'}).locator('button').click();await w(700);console.log('JT',(await D()).slice(0,200));ok(/eru para barrar classic/i.test(await D()),'ao tocar, abre o produto certo');

// o visto pode tirar-se a um já guardado, e voltar a pôr-se
const CF=()=>p.evaluate(async()=>(await import('/app/estado.js')).estado.db.ofertas.filter(o=>o.loja==='continente').map(o=>o.nome).sort());
await p.reload();await p.waitForSelector('.grupo');const antes=await CF();ok(antes.length===7,'os preços do Continente continuam depois de fechar a app');
await abre();await w(400);await p.click('dialog [data-rever]');await w(700);const vz=p.locator('dialog .visto').filter({hasText:'Farfalle'});
ok(await vz.locator('input').isChecked()&&await vz.locator('[data-retirar]').isHidden(),'já guardado, com visto livre');await vz.locator('input').uncheck();ok(await vz.locator('[data-retirar]').isVisible(),'avisa que sai da app');
ok((await CF()).length===7,'só sai ao guardar');await p.locator('dialog [type=submit]').click();await w(1200);ok((await CF()).join()===antes.filter(x=>!/Farfalle/.test(x)).join(),'saiu só esse');
await abre();await w(400);await p.click('dialog [data-rever]');await w(700);await p.locator('dialog .visto').filter({hasText:'Farfalle'}).locator('input').check();await p.locator('dialog [type=submit]').click();await w(1200);ok((await CF()).join()===antes.join(),'volta a entrar');

const velha=await p.evaluate(async()=>(await import('/app/precos.js')).imagemSegura('https://bdvs-prd.my.commercecloud.salesforce.com/dw/image/v2/x.jpg?sw=280'));ok(velha==='https://www.continente.pt/dw/image/v2/x.jpg?sw=280','imagem já guardada com o endereço antigo passa ao que abre');
// se o Continente não der as imagens, vê-se a de outra loja e nunca um quadrado partido
await p.route(/continente\.pt\/dw/,r=>r.abort());await p.evaluate(()=>document.querySelectorAll('dialog').forEach(d=>d.close()));await abre();await w(400);await p.click('dialog [data-rever]');await w(1200);
const pt=await p.locator('dialog .visto img').evaluateAll(l=>l.map(x=>[x.naturalWidth,/continente\.pt\/dw/.test(x.src)]));ok(pt.length>0&&pt.every(x=>x[0]>0&&!x[1]),'sem imagens partidas ('+pt.length+')');
await b.close();s.close()})().catch(e=>{console.log('PAROU',e.message.slice(0,300));process.exit(1)});