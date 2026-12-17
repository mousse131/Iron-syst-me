// Tests de bout en bout : Chrome (émulation Samsung Galaxy), build de production servi en local.
// Usage : npm run build && npm run test:e2e
import { spawn, execSync } from 'node:child_process';
import { mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const require_ = (await import('node:module')).createRequire(import.meta.url);
let pw;
try { pw = require_('playwright'); } catch { pw = await import('/opt/npm-tools/node_modules/playwright/index.mjs'); }
const { chromium, devices } = pw;

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const OUT = path.join(ROOT, 'tests/e2e/output');
mkdirSync(OUT, { recursive: true });
const URL_ = 'http://localhost:4173/';
const results = [];
let step = 0;

async function check(name, fn) {
  step++;
  try { await fn(); results.push({ n: step, name, ok: true }); console.log(`  ✔ ${step}. ${name}`); }
  catch (e) {
    results.push({ n: step, name, ok: false, err: e.message });
    console.log(`  ✘ ${step}. ${name}\n      ${e.message.split('\n').slice(0, 3).join(' | ')}`);
    try { await page.screenshot({ path: path.join(OUT, `echec-${step}.png`) }); } catch { /* ignoré */ }
  }
}
const assert = (c, m) => { if (!c) throw new Error(m); };

// ---------- serveur
const server = spawn('npx', ['vite', 'preview', '--port', '4173', '--strictPort'], { cwd: ROOT, stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 2500));

const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome' });
const device = { ...devices['Galaxy S9+'], locale: 'fr-FR', timezoneId: 'Europe/Paris', acceptDownloads: true };
const ctx = await browser.newContext(device);
let page = await ctx.newPage();
const pageErrors = [];
const watch = (p) => { p.on('pageerror', (e) => pageErrors.push(e.message)); p.on('dialog', (d) => d.accept()); };
watch(page);

const db = (p, store) => p.evaluate((s) => new Promise((res, rej) => {
  const r = indexedDB.open('iron-system');
  r.onsuccess = () => { const t = r.result.transaction(s).objectStore(s).getAll(); t.onsuccess = () => { res(t.result); r.result.close(); }; t.onerror = rej; };
  r.onerror = rej;
}), store);
const shot = (p, name) => p.screenshot({ path: path.join(OUT, `${name}.png`) });
const nav = async (p, hash) => { await p.evaluate((h) => { location.hash = h; }, hash); await p.waitForTimeout(350); };

try {
  console.log('\nIRON SYSTEM — tests de bout en bout\n');

  await check('Ouverture de l\'application (Chrome Android émulé)', async () => {
    await page.goto(URL_);
    await page.getByText('Séance du jour').or(page.getByText('Jour de repos')).first().waitFor({ timeout: 8000 });
    await shot(page, '01-system');
  });

  await check('Service Worker actif et application contrôlée', async () => {
    await page.evaluate(() => navigator.serviceWorker.ready);
    await page.reload();
    const controlled = await page.evaluate(() => !!navigator.serviceWorker.controller);
    assert(controlled, 'page non contrôlée par le SW');
  });

  await check('Installation PWA : aucun critère bloquant (Chrome getInstallabilityErrors)', async () => {
    // Profil Chrome persistant (un contexte de test est « incognito », ce qui bloque l'installation)
    const { mkdtempSync } = await import('node:fs');
    const dir = mkdtempSync(path.join((await import('node:os')).tmpdir(), 'iron-'));
    const pctx = await chromium.launchPersistentContext(dir, { ...device, acceptDownloads: undefined, executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome' });
    const pp = pctx.pages()[0] ?? await pctx.newPage();
    await pp.goto(URL_);
    await pp.evaluate(() => navigator.serviceWorker.ready);
    await pp.reload(); await pp.waitForTimeout(1000);
    const cdp = await pctx.newCDPSession(pp);
    const { installabilityErrors } = await cdp.send('Page.getInstallabilityErrors');
    await pctx.close();
    assert(installabilityErrors.length === 0, JSON.stringify(installabilityErrors));
    const m = await (await page.request.get(URL_ + 'manifest.webmanifest')).json();
    assert(m.display === 'standalone' && m.icons.some((i) => i.purpose === 'maskable'), 'manifest incomplet');
  });

  await check('Profil initial prérempli, aucune pesée datée créée', async () => {
    const [p] = await db(page, 'profile');
    assert(p.age === 31 && p.height === 177 && p.startWeight === 87 && p.gym === 'Fitness Park', JSON.stringify(p));
    assert((await db(page, 'bodyweights')).length === 0, 'pesée créée à tort');
  });

  await check('Programme : 4 séances (lun, mar, jeu, ven)', async () => {
    await nav(page, '/program');
    for (const l of ['PUSH A', 'PULL A', 'PUSH B', 'PULL B']) await page.getByText(l, { exact: true }).first().waitFor();
    await shot(page, '02-programme');
  });

  // ---- Séance 1
  await check('Démarrage d\'une séance et affichage des exercices', async () => {
    await nav(page, '/training');
    await page.getByTestId('start-day_push_a').click();
    await page.getByTestId('exercise-card').first().waitFor();
    assert(await page.getByTestId('exercise-card').count() === 4, 'nombre d\'exercices');
    await page.getByText('CHEST PRESS', { exact: false }).first().waitFor();
    await page.getByText('3 séries — 8 à 12 répétitions').waitFor();
  });

  await check('Validation d\'exercices pendant la séance (aucune saisie demandée)', async () => {
    const t = page.getByTestId('toggle-done');
    await t.nth(0).click(); await t.nth(1).click();
    await page.waitForTimeout(200);
    assert((await page.getByTestId('done-count').textContent()) === '2', 'compteur');
    assert(await page.locator('input').count() === 0, 'des champs de saisie sont présents en phase A');
    await shot(page, '03-seance-phaseA');
  });

  await check('Fiche exercice consultable sans quitter la séance', async () => {
    await page.getByLabel('Fiche exercice').first().click();
    await page.getByText('Consignes').waitFor();
    await page.getByLabel('Fermer').click();
  });

  await check('Fermeture et reprise : exercices cochés et chrono conservés', async () => {
    const url = page.url();
    await page.close();
    page = await ctx.newPage(); watch(page);
    await page.goto(URL_);
    await page.getByText('Séance en cours', { exact: false }).first().waitFor();
    await page.goto(url);
    await page.getByTestId('done-count').waitFor();
    assert((await page.getByTestId('done-count').textContent()) === '2', 'coches perdues');
    const el = await page.getByTestId('elapsed').textContent();
    assert(/\d\d:\d\d/.test(el), 'chrono');
  });

  await check('Fin de séance : saisie récapitulative (séance partielle)', async () => {
    await page.getByTestId('finish-session').click();
    await page.getByText('Saisie des performances').waitFor();
    const cards = page.getByTestId('review-card');
    const c0 = cards.nth(0);
    const vals = [['45', '12'], ['45', '10'], ['45', '9']];
    for (let i = 0; i < 3; i++) {
      await c0.getByLabel(`Charge série ${i + 1}`).fill(vals[i][0]);
      await c0.getByLabel(`Répétitions série ${i + 1}`).fill(vals[i][1]);
    }
    await c0.getByTestId('confirm-exercise').click();
    const c1 = cards.nth(1);
    // modification du nombre de séries : ajout puis suppression
    await c1.getByTestId('add-set').click();
    assert(await c1.getByLabel(/Charge série/).count() === 3, 'ajout de série');
    await c1.getByLabel('Supprimer la série 3').click();
    for (let i = 0; i < 2; i++) { await c1.getByLabel(`Charge série ${i + 1}`).fill('0'); await c1.getByLabel(`Répétitions série ${i + 1}`).fill('12'); }
    await c1.getByTestId('confirm-exercise').click();
    await shot(page, '04-saisie-phaseB');
  });

  await check('Brouillon de saisie conservé après fermeture', async () => {
    await page.waitForTimeout(400);
    await page.reload();
    await page.getByText('Saisie des performances').waitFor();
    const v = await page.getByTestId('review-card').nth(0).getByLabel('Charge série 1').inputValue();
    assert(v === '45', `valeur perdue (${v})`);
  });

  await check('Récapitulatif : volume (1 395 kg), séries, XP proportionnelle', async () => {
    await page.getByTestId('open-recap').click();
    await page.getByText('Récapitulatif de la séance').waitFor();
    await page.getByText('1 395 kg').or(page.getByText('1\u00a0395 kg')).first().waitFor();
    await page.getByText('+45 XP').waitFor(); // 5 séries sur 11 prévues
    await shot(page, '05-recap');
  });

  await check('Double appui sur Confirmer : une seule attribution d\'XP', async () => {
    const btn = page.getByRole('button', { name: 'Confirmer et enregistrer' });
    await btn.dblclick();
    await page.getByText('Séance terminée').waitFor();
    const ledger = await db(page, 'xpLedger');
    assert(ledger.length === 1 && ledger[0].amount === 45, JSON.stringify(ledger));
    await page.getByTestId('summary-volume').waitFor();
    await shot(page, '06-resume');
  });

  // ---- Rang D au niveau 2 pour tester le déblocage de rang (modifiable dans les réglages)
  await check('Barème RPG configurable (rang D au niveau 2)', async () => {
    await nav(page, '/profile');
    await page.getByText('Système RPG').click();
    const dInput = page.locator('label').filter({ has: page.locator('span', { hasText: /^D$/ }) }).locator('input');
    await dInput.fill('2');
    await page.getByRole('button', { name: 'Enregistrer' }).last().click();
    const [s] = await db(page, 'settings');
    assert(s.rankLevels.D === 2, JSON.stringify(s.rankLevels));
  });

  // ---- Séance 2 : suggestions, records, montée de niveau et de rang
  await check('Séance 2 : dernières performances affichées comme référence', async () => {
    await nav(page, '/training');
    await page.getByTestId('start-day_push_a').click();
    await page.getByText('45 kg × 12').first().waitFor();
    for (let i = 0; i < 4; i++) await page.getByTestId('toggle-done').nth(i).click();
    await page.getByTestId('finish-session').click();
  });

  await check('Valeurs préremplies = suggestions, jamais enregistrées sans confirmation', async () => {
    const c0 = page.getByTestId('review-card').nth(0);
    assert(await c0.getByLabel('Charge série 1').inputValue() === '45', 'pas de préremplissage');
    await c0.getByText('Suggestion').waitFor();
    await page.getByTestId('open-recap').click();
    await page.getByText('Aucun exercice confirmé', { exact: false }).waitFor();
    assert(await page.getByRole('button', { name: 'Confirmer et enregistrer' }).isDisabled(), 'enregistrement possible sans confirmation');
    await page.getByRole('button', { name: 'Annuler' }).click();
  });

  await check('Record détecté, montée de niveau et déblocage du rang D', async () => {
    const cards = page.getByTestId('review-card');
    const c0 = cards.nth(0);
    for (let i = 0; i < 3; i++) await c0.getByLabel(`Charge série ${i + 1}`).fill('50');
    await c0.getByTestId('confirm-exercise').click();
    for (let k = 1; k < 4; k++) await cards.nth(k).getByTestId('confirm-exercise').click();
    // série sans répétition : ignorée
    await cards.nth(3).getByLabel('Répétitions série 2').fill('');
    await page.getByTestId('open-recap').click();
    await page.getByText('Records personnels').first().waitFor();
    await page.getByText('série(s) sans répétition ignorée(s)', { exact: false }).first().waitFor();
    await page.getByRole('button', { name: 'Confirmer et enregistrer' }).click();
    await page.getByRole('alertdialog').waitFor({ timeout: 4000 });
    await page.getByText('Nouveau rang débloqué').waitFor();
    await shot(page, '07-rang-debloque');
    await page.getByRole('alertdialog').click();
    const ledger = await db(page, 'xpLedger');
    assert(ledger.some((x) => x.kind === 'pr' && x.amount <= 20), 'bonus record');
  });

  await check('Historique : 2 séances, détail et volume', async () => {
    await nav(page, '/progress?tab=history');
    await page.getByTestId('history-list').waitFor();
    assert(await page.getByTestId('history-list').locator('button').count() === 2, 'historique');
    await shot(page, '08-historique');
  });

  await check('Correction d\'une séance passée sans double XP, records recalculés', async () => {
    const before = (await db(page, 'xpLedger')).reduce((a, x) => a + x.amount, 0);
    await page.getByTestId('history-list').locator('button').last().click(); // séance 1
    await page.getByTestId('edit-session').click();
    await page.getByTestId('edit-card').nth(0).getByLabel('Charge série 1').fill('47,5');
    await page.getByTestId('save-correction').click();
    await page.getByText('corrigée', { exact: false }).first().waitFor();
    const after = (await db(page, 'xpLedger')).reduce((a, x) => a + x.amount, 0);
    assert(before === after, `XP modifiée (${before} → ${after})`);
    const vol = await page.getByTestId('detail-volume').textContent();
    assert(vol.replace(/\D/g, '') === String(47.5 * 12 + 45 * 10 + 45 * 9), `volume ${vol}`); // 1425
  });

  await check('Graphiques de progression par exercice (données réelles)', async () => {
    await nav(page, '/progress?tab=exercises&ex=chest_press');
    await page.getByText('Charge max réalisée').waitFor();
    await page.getByText('estimation, pas une performance réalisée', { exact: false }).waitFor();
    assert(await page.locator('svg circle').count() >= 2, 'points du graphique');
    await shot(page, '09-progression-exercice');
  });

  // ---- Poids
  await check('Poids : ajout, mesure ancienne, modification, suppression, variations', async () => {
    await nav(page, '/weight');
    await page.getByTestId('weight-input').fill('87');
    await page.getByTestId('weight-add').click();
    await page.getByTestId('current-weight').waitFor();
    await page.getByText('Date : aujourd\'hui', { exact: false }).click();
    await page.getByTestId('weight-date').fill('2026-11-20');
    await page.getByTestId('weight-input').fill('88,4');
    await page.getByTestId('weight-add').click();
    await page.waitForTimeout(300);
    assert((await page.getByTestId('current-weight').textContent()) === '87', 'poids actuel');
    const since = await page.getByTestId('since-first').textContent();
    assert(since.includes('1,4'), `écart ${since}`);
    let list = await db(page, 'bodyweights');
    assert(list.length === 2, 'mesure écrasée');
    // modification
    await page.getByTestId('weight-list').getByText('88,4').click();
    await page.getByRole('dialog').locator('input').first().fill('88,2');
    await page.getByRole('button', { name: 'Enregistrer' }).click();
    await page.waitForTimeout(300);
    list = await db(page, 'bodyweights');
    assert(list.some((b) => b.weight === 88.2), 'modification');
    await shot(page, '10-poids');
    // suppression
    await page.getByTestId('weight-list').getByText('88,2').click();
    await page.getByRole('button', { name: 'Supprimer' }).first().click();
    await page.getByRole('button', { name: 'Supprimer' }).last().click();
    await page.waitForTimeout(300);
    assert((await db(page, 'bodyweights')).length === 1, 'suppression');
  });

  // ---- Sauvegarde
  let backupPath;
  await check('Export JSON complet', async () => {
    await nav(page, '/profile');
    const [dl] = await Promise.all([page.waitForEvent('download'), page.getByTestId('export').click()]);
    backupPath = path.join(OUT, dl.suggestedFilename());
    await dl.saveAs(backupPath);
    const j = JSON.parse(readFileSync(backupPath, 'utf8'));
    assert(j.app === 'iron-system' && j.format === 1, 'en-tête');
    assert(j.data.workouts.length === 2 && j.data.bodyweights.length === 1 && j.data.xpLedger.length >= 3, 'contenu');
    assert(j.derived.level >= 2 && j.derived.rank === 'D' && j.derived.records.chest_press, 'dérivés');
  });

  await check('Import d\'un fichier invalide : refusé, données intactes', async () => {
    const bad = path.join(OUT, 'invalide.json');
    writeFileSync(bad, JSON.stringify({ app: 'iron-system', format: 1, data: { programs: 'x' } }));
    await page.getByTestId('import-input').setInputFiles(bad);
    await page.getByTestId('import-errors').waitFor();
    await page.getByRole('button', { name: 'Fermer' }).last().click();
    const notJson = path.join(OUT, 'pas-json.json');
    writeFileSync(notJson, 'hello');
    await page.getByTestId('import-input').setInputFiles(notJson);
    await page.getByText('pas un JSON valide', { exact: false }).waitFor();
    await page.getByRole('button', { name: 'Fermer' }).last().click();
    assert((await db(page, 'workouts')).length === 2, 'données modifiées');
  });

  await check('Restauration complète sur un autre téléphone (nouveau profil Chrome)', async () => {
    const ctx2 = await browser.newContext(device);
    const p2 = await ctx2.newPage(); watch(p2);
    await p2.goto(URL_ + '#/profile');
    await p2.getByTestId('import-input').setInputFiles(backupPath);
    await p2.getByTestId('import-summary').waitFor();
    assert(await p2.getByTestId('confirm-import').isDisabled(), 'confirmation non obligatoire');
    await p2.getByTestId('import-ack').check();
    await shot(p2, '11-import');
    await p2.getByTestId('confirm-import').click();
    await p2.waitForLoadState('load'); await p2.waitForTimeout(1500);
    assert((await db(p2, 'workouts')).length === 2, 'séances');
    assert((await db(p2, 'bodyweights')).length === 1, 'pesées');
    assert((await db(p2, 'snapshots')).length === 1, 'instantané avant import');
    await p2.goto(URL_ + '#/system');
    await p2.getByTestId('level').waitFor();
    await ctx2.close();
  });

  // ---- Hors ligne
  await check('Fonctionnement hors ligne complet (rechargement sans réseau)', async () => {
    await ctx.setOffline(true);
    await page.goto(URL_ + '#/progress?tab=history');
    await page.getByTestId('history-list').waitFor({ timeout: 8000 });
    await nav(page, '/training');
    await page.getByTestId('start-day_pull_a').click();
    await page.getByTestId('exercise-card').first().waitFor();
    await page.getByLabel('Abandonner la séance').click();
    await page.getByRole('button', { name: 'Abandonner' }).last().click();
    await shot(page, '12-hors-ligne');
    await ctx.setOffline(false);
  });

  await check('Conservation des données après redémarrage du navigateur', async () => {
    const state = await ctx.storageState({ indexedDB: true });
    const ctx3 = await browser.newContext({ ...device, storageState: state });
    const p3 = await ctx3.newPage();
    await p3.goto(URL_ + '#/progress?tab=history');
    await p3.getByTestId('history-list').waitFor();
    assert((await db(p3, 'workouts')).filter((w) => w.status === 'done').length === 2, 'données perdues');
    await ctx3.close();
  });

  // ---- Mise à jour
  await check('Mise à jour de l\'application sans perte de données', async () => {
    const before = await db(page, 'workouts');
    execSync('npx vite build', { cwd: ROOT, env: { ...process.env, APP_VERSION: '1.0.1-test' }, stdio: 'ignore' });
    await page.evaluate(() => navigator.serviceWorker.getRegistration().then((r) => r.update()));
    await page.locator('#sw-update').waitFor({ timeout: 15000 });
    await shot(page, '13-mise-a-jour');
    await Promise.all([page.waitForEvent('load', { timeout: 15000 }), page.locator('#sw-update').click()]);
    await page.waitForTimeout(800);
    await nav(page, '/profile');
    await page.getByText('Version 1.0.1-test').waitFor();
    const after = await db(page, 'workouts');
    assert(after.length === before.length, 'données perdues après mise à jour');
  });

  await check('Aucune erreur JavaScript pendant les tests', async () => {
    assert(pageErrors.length === 0, pageErrors.join(' | '));
  });
} finally {
  await browser.close();
  server.kill();
  try { execSync('npx vite build', { cwd: ROOT, stdio: 'ignore' }); } catch { /* reconstruit la version normale */ }
}

const failed = results.filter((r) => !r.ok);
writeFileSync(path.join(OUT, 'report.json'), JSON.stringify(results, null, 2));
console.log(`\n${results.length - failed.length}/${results.length} vérifications réussies.`);
process.exit(failed.length ? 1 : 0);
