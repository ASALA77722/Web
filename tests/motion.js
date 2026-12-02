const assert = require('node:assert/strict');
const views = require('../views');
// Les scènes restent décoratives et changent selon les 12 étapes et les rubriques.
const scenes = Array.from({length:12}, (_,i)=>views.wizardMotion(i+1));
for (const scene of scenes) {
  assert.match(scene,/data-motion-scene aria-hidden="true"/);
  assert.match(scene,/<template data-motion-icon="food">/);
  assert.match(scene,/<template data-motion-icon="camera">/);
  assert.match(scene,/<template data-motion-icon="bag">/);
}
const main = scene => scene.match(/motion-object-main">(.*?)<\/span>/)[1];
assert.equal(new Set(scenes.map(main)).size,12);
assert.notEqual(main(views.appMotion('/app/clients')),main(views.appMotion('/app/reservations')));
assert.equal(main(views.appMotion('/app/clients/1/modifier')),main(views.appMotion('/app/clients')));
const page = views.layout({title:'Test',body:'',pricing:{}});
assert.match(page,/id="motionBtn"/);
assert.match(page,/<div class="ambient-background" aria-hidden="true">/);
assert.match(page,/class="starfield starfield-base"/);
assert.equal((page.match(/class="shooting-star shooting-star-/g) || []).length,4);
assert.match(page,/href="#main-content"/);
assert.match(page,/<main id="main-content" tabindex="-1">/);
assert.match(page,/href="\/ambient.css"/);
assert.match(page,/<link rel="icon" type="image\/svg\+xml" href="\/favicon.svg">/);
assert.match(page,/<link rel="apple-touch-icon" sizes="180x180" href="\/apple-touch-icon.png">/);
assert.match(page,/<span class="logo-mark" aria-hidden="true"><img src="\/favicon.svg"/);
assert.match(views.brandStar(),/<svg class="brand-star"[^>]*aria-hidden="true"/);
assert.doesNotMatch(views.homePage({}),/✳/);
assert.match(page,/localStorage\.getItem\('motion'\)/);
assert.match(views.homePage({}),/data-motion-scene/);
assert.equal((views.homePage({}).match(/floating-coin/g) || []).length,5);
assert.equal((views.moneyMotion().match(/floating-coin/g) || []).length,6);
assert.match(views.moneyMotion(),/aria-hidden="true"/);
assert.match(views.budgetToken(),/aria-hidden="true"/);
assert.match(views.appMotion('/app/factures'),/app-coin/);
assert.doesNotMatch(views.appMotion('/app/clients'),/app-coin/);
console.log('OK : scènes décoratives liées aux 12 étapes, rubriques et commande de pause.');
