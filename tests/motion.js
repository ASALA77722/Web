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
assert.match(page,/localStorage\.getItem\('motion'\)/);
assert.match(views.homePage({}),/data-motion-scene/);
console.log('OK : scènes décoratives liées aux 12 étapes, rubriques et commande de pause.');
