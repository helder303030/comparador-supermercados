// Antes de tocar num produto ou quantidade da lista, abre o corredor dele.
const {chromium}=require('playwright');
const proto=Object.getPrototypeOf;
module.exports=async p=>{
 const abre=async loc=>{try{await loc.first().waitFor({state:'attached',timeout:5000});if(await loc.first().isVisible())return;
  const c=await loc.first().evaluate(e=>e.closest('.seccao')?.dataset.cat??null);if(c)await p.click0(`[data-acao=abrir-corredor][data-v="${c}"]`)}catch{}};
 p.click0=p.click.bind(p);
 for(const m of ['check','uncheck','click','fill','selectOption']){const o=p[m].bind(p);p[m]=async(s,...a)=>{await abre(p.locator(s));return o(s,...a)}}
 const lo=p.locator.bind(p);p.loc0=lo;const L=proto(lo('x'));
 if(!L.__ab){L.__ab=1;for(const m of ['check','uncheck','click','fill','press','selectOption']){const o=L[m];L[m]=async function(...a){const pg=this.page();if(pg.click0&&!this.__n){try{if(await this.count()&&!await this.first().isVisible()){const c=await this.first().evaluate(e=>e.closest('.seccao')?.dataset.cat??null);if(c)await pg.click0(`[data-acao=abrir-corredor][data-v="${c}"]`)}}catch{}}return o.apply(this,a)}}}
 return p};
