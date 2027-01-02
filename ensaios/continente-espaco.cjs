const {chromium,devices}=require('playwright');const http=require('http'),fs=require('fs'),path=require('path');const R=require('path').resolve(__dirname,'..');
const T={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.json':'application/json','.png':'image/png'};
(async()=>{const s=http.createServer((q,r)=>{let u=decodeURIComponent(new URL(q.url,'http://x').pathname);if(u.endsWith('/'))u+='index.html';const f=path.join(R,u);if(!fs.existsSync(f)){r.writeHead(404);return r.end()}r.writeHead(200,{'content-type':T[path.extname(f)]||'text/plain'});r.end(fs.readFileSync(f))});await new Promise(r=>s.listen(0,'127.0.0.1',r));const A='http://127.0.0.1:'+s.address().port+'/';
const b=await chromium.launch();const c=await b.newContext({...devices['Pixel 7'],locale:'pt-PT',permissions:['clipboard-read','clipboard-write']});const p=await c.newPage();const ok=(a,m)=>console.log(a?'ok ':'FALHA',m);p.on('pageerror',e=>console.log('ERRO',e.message));p.on('dialog',d=>{console.log('AVISO',d.message());d.accept()});p.setDefaultTimeout(8000);
// Até 02/01/2027 os artigos das páginas grandes guardavam-se também nos preços, e a app ficou "sem espaço no telemóvel".
await c.route(/continente\.pt/,r=>r.abort());await p.goto(A);await p.waitForSelector('.grupo');await p.waitForTimeout(800);
const N=4000;const cheio=await p.evaluate(async N=>{const a=await import('/app/artigos-continente.js');const {estado}=await import('/app/estado.js');const {criarOfertas}=await import('/motor/ofertas-lidas.js');
 const dia=(await import('/app/util.js')).hoje();const ps=new Map(estado.db.produtos.map(p=>[p.id,p]));
 const l=Array.from({length:N},(_,k)=>({loja:'continente',id:String(60000+k),nome:'Queijo Flamengo Fatiado Marca '+k,marca:'Ensaio',preco:2+k/1000,preco_normal:null,medida:'200 gr',por_medida:null,endereco:'https://www.continente.pt/produto/queijo-flamengo-fatiado-'+(60000+k)+'.html',imagem:null,setor:'queijos'}));
 await a.guardarArtigos(l);const e=JSON.parse(JSON.stringify(estado));
 for(const x of l)for(const o of criarOfertas(x,ps,dia)){e.db.ofertas.push(o);e.db.historico.push({oferta_id:o.id,loja:o.loja,produto_id:o.produto_id,variante:o.variante,marca:o.marca,data:o.data,preco_normal:o.preco_normal,preco_imediato:null,retorno_cartao:0,embalagem:o.embalagem});
  if(x.id==='60001')e.db.historico.push({oferta_id:o.id,loja:o.loja,produto_id:o.produto_id,variante:o.variante,marca:'',data:'2026-12-20',preco_normal:9,preco_imediato:null,retorno_cartao:0,embalagem:o.embalagem})}
 // O que a pessoa escreveu e o que escolheu à mão não se mexe.
 e.db.ofertas.push({id:'a-mao-1',loja:'continente',produto_id:'sal',variante:null,nome:'Sal à mão',marca:'',data:dia,preco_normal:.3,preco_imediato:null,retorno_cartao:0,embalagem:{peso_kg:1}},{id:'auto-continente-60002-sal',loja:'continente',produto_id:'sal',variante:null,nome:'Queijo Flamengo Fatiado Marca 2',marca:'',data:dia,preco_normal:2,preco_imediato:null,retorno_cartao:0,embalagem:{peso_kg:.2}});
 const k='comparador-supermercados';localStorage.setItem(k,JSON.stringify(e));
 // Enche até ao fim, como no telemóvel.
 let s='x'.repeat(1e6);for(let i=0;s.length>100;){try{localStorage.setItem('enche'+i,s);i++}catch{s=s.slice(0,s.length/2)}}
 return localStorage.getItem(k).length},N);console.log('estado com',cheio,'letras');
await p.goto('about:blank');await p.goto(A);await p.waitForSelector('.grupo');
const ver=()=>p.evaluate(async()=>{const {estado}=await import('/app/estado.js');const pr=await import('/app/precos.js');const a=(await import('/app/artigos-continente.js')).artigosDoAtalho();return{guardados:estado.db.ofertas.filter(o=>/^auto-continente-6/.test(o.id)).map(o=>o.id),mao:estado.db.ofertas.some(o=>o.id==='a-mao-1'),hist:estado.db.historico.length,letras:localStorage.getItem('comparador-supermercados').length,contas:pr.ofertas().filter(o=>/^auto-continente-6\d+-queijo/.test(o.id)).map(o=>o.preco_normal),artigos:a.length,antigo:a.find(x=>x.id==='60001').antigos}});
let v;for(let i=0;i<60;i++){v=await ver();if(v.guardados.length<5)break;await p.waitForTimeout(300)}
console.log({...v,guardados:v.guardados.length,contas:v.contas.length});
ok(v.guardados.join()==='auto-continente-60002-sal'&&v.mao,'arruma-se sozinha; o que a pessoa escolheu ou escreveu fica');ok(v.letras<400000,'volta a haver espaço');
ok(v.artigos===N&&v.contas.length>0&&Math.min(...v.contas)===2,'os artigos ficam todos, e os mais baratos contam na mesma');ok(v.antigo?.['2026-12-20']===9,'o preço antigo fica junto do artigo');
ok(await p.evaluate(async()=>{const e=await import('/app/estado.js');try{e.alterar(x=>{x.riscados.ensaio=1});return true}catch{return false}}),'já deixa guardar');
// Tirar o visto a um artigo: deixa de contar nesse produto, e volta se se puser outra vez.
await p.evaluate(()=>Object.keys(localStorage).filter(k=>/^enche/.test(k)).forEach(k=>localStorage.removeItem(k)));
const traz=()=>p.evaluate(()=>{location.hash='#continente='+encodeURIComponent(JSON.stringify({v:6,lista:Array.from({length:70},(_,k)=>[String(60000+k),'Queijo Flamengo Fatiado Marca '+k,'Ensaio',1+k/1000,'emb. 200 gr','','https://www.continente.pt/produto/queijo-flamengo-fatiado-'+(60000+k)+'.html','','']),texto:''}))});
const conta=()=>p.evaluate(async()=>(await import('/app/precos.js')).ofertas().some(o=>/^auto-continente-60000-queijo/.test(o.id)));
await traz();await p.waitForSelector('dialog [name=o0]');const linhas=p.locator('dialog label.visto').filter({hasText:/Marca 0 /});const n=await linhas.count();for(let i=0;i<n;i++)await linhas.nth(i).locator('input').uncheck();await p.click('dialog button[type=submit]');await p.waitForTimeout(600);ok(n>0&&!(await conta()),'sem o visto, não conta');
await traz();await p.waitForSelector('dialog [name=o0]');ok(!(await linhas.first().locator('input').isChecked()),'vem outra vez sem o visto');for(let i=0;i<n;i++)await linhas.nth(i).locator('input').check();await p.click('dialog button[type=submit]');await p.waitForTimeout(600);ok(await conta(),'com o visto, volta a contar');
await b.close();s.close()})().catch(e=>{console.log('PAROU',e.message.slice(0,400));process.exit(1)});
