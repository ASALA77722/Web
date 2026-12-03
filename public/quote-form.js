// Les champs restent utilisables sans JavaScript ; le calcul en direct ne sauvegarde rien.
(() => {
  const form=document.getElementById('quoteForm'), lines=document.getElementById('quoteLines'), add=document.getElementById('quoteAddLine');
  const live=document.getElementById('quoteLive'), status=document.getElementById('quoteLiveStatus'), totals=document.getElementById('quoteLiveTotals');
  if (!form || !lines || !add || !live || !status || !totals) return;
  const isEn = document.documentElement.lang === 'en';
  let sequence=0,timer;
  function refreshRows() {
    add.hidden=lines.children.length>=20;
    Array.from(lines.children).forEach((row,i)=>{
      row.querySelector('legend').textContent=isEn ? `Line ${i+1}` : `Ligne ${i+1}`;
      const button=row.querySelector('.quote-remove');button.hidden=false;button.setAttribute('aria-label',isEn ? `Remove line ${i+1}` : `Supprimer la ligne ${i+1}`);
    });
  }
  function schedule() {
    const version=++sequence;
    clearTimeout(timer);totals.hidden=true;status.textContent=isEn ? 'Updating calculation…' : 'Actualisation du calcul…';
    timer=setTimeout(()=>update(version),250);
  }
  async function update(version) {
    const formData=new FormData(form),data=new URLSearchParams();
    data.set('tax_mode',formData.get('tax_mode'));
    for (const name of ['line_description','line_quantity','line_price','line_vat']) formData.getAll(name).forEach(v=>data.append(name,v));
    try {
      const response=await fetch('/app/devis/calculer',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:data});
      const result=await response.json();if(version!==sequence)return;
      if (!response.ok) {totals.hidden=true;status.textContent=result.error || (isEn ? 'Complete the lines to calculate totals.' : 'Complétez les lignes pour calculer les totaux.');return;}
      for(const [key,id] of [['ht','quoteLiveHT'],['tax','quoteLiveTax'],['ttc','quoteLiveTTC']]) document.getElementById(id).textContent=result[key];
      totals.hidden=false;status.textContent=isEn
        ? `Updated total: ${result.ttc} incl. VAT. ${form.dataset.document === 'projet' ? 'Invoice draft' : 'Quote'} not saved yet.`
        : `Calcul actualisé : ${result.ttc} TTC. ${form.dataset.document === 'projet' ? 'Projet' : 'Devis'} non enregistré.`;
    } catch {if(version===sequence){totals.hidden=true;status.textContent=isEn ? 'Live calculation unavailable right now: try again or save directly.' : 'Calcul en direct indisponible : réessayez ou enregistrez lorsque le service sera disponible.';}}
  }
  add.addEventListener('click',()=>{
    if(lines.children.length>=20)return;
    const row=lines.lastElementChild.cloneNode(true);
    row.querySelectorAll('input').forEach(input=>input.value='');
    row.querySelector('select').value=document.getElementById('quoteTaxMode').value==='franchise'?'0':'20';
    lines.appendChild(row);refreshRows();row.querySelector('input').focus();schedule();
  });
  lines.addEventListener('click',event=>{
    const button=event.target.closest('.quote-remove');if(!button)return;
    if(lines.children.length===1){const row=button.closest('.quote-line');row.querySelectorAll('input').forEach(input=>input.value='');row.querySelector('input').focus();}
    else {button.closest('.quote-line').remove();add.focus();}
    refreshRows();schedule();
  });
  form.addEventListener('input',event=>{if(event.target.closest('#quoteLines')||event.target.name==='tax_mode')schedule();});
  form.addEventListener('change',event=>{if(event.target.closest('#quoteLines')||event.target.name==='tax_mode')schedule();});
  live.hidden=false;refreshRows();schedule();
})();
