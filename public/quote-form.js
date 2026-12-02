// Ajouter des lignes est facultatif : cinq lignes fonctionnent déjà sans JavaScript.
(() => {
  const lines=document.getElementById('quoteLines'), add=document.getElementById('quoteAddLine');
  if (!lines || !add) return;
  add.hidden=lines.children.length>=20;
  add.addEventListener('click',()=>{
    if (lines.children.length>=20) return;
    const row=lines.lastElementChild.cloneNode(true);
    row.querySelector('legend').textContent=`Ligne ${lines.children.length+1}`;
    row.querySelectorAll('input').forEach(input=>input.value='');
    row.querySelector('select').value=document.getElementById('quoteTaxMode').value==='franchise'?'0':'20';
    lines.appendChild(row);add.hidden=lines.children.length>=20;
    row.querySelector('input').focus();
  });
})();
