// Profil facultatif : uniquement des valeurs par défaut pour de futurs brouillons.
const limits={issuer_name:200,issuer_address:500,issuer_siren:30,issuer_vat:50,payment_terms:1000};
function recover(body) {
  const result={};
  for(const [key,max] of Object.entries(limits)) result[key]=typeof body[key]==='string'?body[key].slice(0,max):'';
  result.tax_mode=body.tax_mode==='franchise'?'franchise':'normal';
  return result;
}
function parse(body) {
  const result={};
  for(const [key,max] of Object.entries(limits)) {
    if(typeof body[key]!=='string' || body[key].length>max) throw new Error('Vérifiez les champs et leur longueur.');
    result[key]=body[key].trim();
  }
  if(result.issuer_siren && !/^\d{9}$/.test(result.issuer_siren.replace(/\s/g,''))) throw new Error('Le SIREN doit contenir 9 chiffres ou rester vide.');
  if(!['normal','franchise'].includes(body.tax_mode)) throw new Error('Régime de TVA invalide.');
  result.tax_mode=body.tax_mode;
  return result;
}
module.exports={parse,recover};
