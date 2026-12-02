// Projets de facture : aucun numéro légal, émission ou paiement n'est créé.
const Quote=require('./quotes');
const QuotePages=require('./quote-pages');
function validDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const d=new Date(value+'T00:00:00.000Z');
  return Number.isFinite(d.getTime()) && d.toISOString().slice(0,10)===value;
}
function parse(body) {
  const due=body.due_date, service=body.service_date, reference=body.quote_reference;
  if (typeof due!=='string' || !validDate(due)) throw new Error('Date d’échéance invalide.');
  if (typeof service!=='string' || (service && !validDate(service))) throw new Error('Date de prestation invalide.');
  if (typeof reference!=='string' || reference.length>100) throw new Error('Référence du devis invalide.');
  if (typeof body.issue_date==='string' && validDate(body.issue_date) && due < body.issue_date) throw new Error('L’échéance ne peut pas précéder la date envisagée.');
  const result=Quote.parse({...body,valid_until:due});
  delete result.valid_until;
  result.due_date=due;result.service_date=service;result.quote_reference=reference.trim();result.version=1;
  return result;
}
function recover(body) {
  const d=QuotePages.recover(body);
  for(const [key,max] of [['due_date',10],['service_date',10],['quote_reference',100]]) d[key]=typeof body[key]==='string'?body[key].slice(0,max):'';
  return d;
}
function fromQuote(quote, details) {
  return {...details,quote_reference:quote.number,issue_date:new Date().toISOString().slice(0,10),due_date:'',service_date:''};
}
module.exports={parse,recover,fromQuote};
