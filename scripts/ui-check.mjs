// Vérification de l'interface dans Chromium (tactile simulé et souris).
// Prérequis : `npm run build && npx vite preview --port 4173` dans un autre terminal.
// Usage : node scripts/ui-check.mjs [dossier-captures] [url] [chemin-chromium]
import { chromium } from 'playwright-core';
import { mkdir } from 'node:fs/promises';

const OUT = process.argv[2] ?? 'captures';
const URL = process.argv[3] ?? 'http://localhost:4173/';
const executablePath = process.argv[4] ?? process.env.CHROMIUM_PATH ?? '/usr/bin/chromium';
await mkdir(OUT, { recursive: true });

const failures = [];
let passed = 0;
function check(name, ok, detail = '') {
  if (ok) passed++;
  else failures.push(`${name}${detail ? ' — ' + detail : ''}`);
  console.log(`${ok ? '✓' : '✗'} ${name}${!ok && detail ? ' — ' + detail : ''}`);
}

const browser = await chromium.launch({ executablePath });

async function open(viewport, { touch = true } = {}) {
  const context = await browser.newContext({
    viewport,
    deviceScaleFactor: 2,
    hasTouch: touch,
    isMobile: touch,
    locale: 'fr-FR',
    serviceWorkers: 'block',
  });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.goto(URL);
  const cdp = touch ? await context.newCDPSession(page) : null;
  return { context, page, cdp, errors };
}

/** events : 'Sans événement', 'Soirée tranquille' ou 'Soirée animée'. */
async function startGame(page, players, { events = 'Sans événement', large = 'Rouges' } = {}) {
  await page.getByRole('button', { name: new RegExp(`^Nouvelle partie à ${players} joueurs`) }).click();
  if (players % 2) await page.getByRole('radio', { name: new RegExp(`^Les ${large}`) }).check();
  await page.getByRole('radio', { name: new RegExp(`^${events}`) }).check();
  await page.getByRole('button', { name: 'Commencer' }).click();
  await page.waitForSelector('.screen.game');
}

/** Sauvegarde fabriquée : partie en cours avec scores, Saisons et carte du Tour imposés. */
async function loadState(page, { players = 4, scores = {}, seasons = {}, event = null }) {
  const saved = {
    version: 3,
    screen: 'game',
    game: {
      state: {
        players,
        large: players % 2 ? 'rouges' : null,
        scores: { rouges: 0, bleus: 0, ...scores },
        seasons: { rouges: 0, bleus: 0, ...seasons },
        pendingSeason: null,
        winner: null,
        events: event && {
          mode: 'animee',
          draw: Array.from({ length: 45 }, (_, i) => i + 1).filter((id) => id !== event),
          discard: [],
          current: event,
          seed: 1,
        },
      },
      history: [],
    },
  };
  await page.evaluate((s) => localStorage.setItem('lunatic.compteur', JSON.stringify(s)), saved);
  await page.reload();
  await page.waitForSelector('.screen.game');
}

const score = (page, camp) => page.locator(`.col.camp-${camp} .col-score`).innerText().then(Number);
const banner = (page) => page.locator('.banner').innerText();

/** Point de départ d'un geste : centre de la zone des chiffres (hors boutons). */
async function figuresCenter(page, camp) {
  const b = await page.locator(`.col.camp-${camp} .col-figures`).boundingBox();
  return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
}

async function touch(cdp, type, points) {
  await cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points });
}

/** Laisse Chromium traiter les pointermove regroupés par image. */
const settle = (page) => page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));

/** Glissement tactile vertical ; `end` = 'end' | 'cancel' | 'hold'. */
async function touchDrag(cdp, x, y0, y1, { steps = 12, end = 'end', via = null } = {}) {
  await touch(cdp, 'touchStart', [{ x, y: y0, id: 1 }]);
  const path = via === null ? [y1] : [via, y1];
  let from = y0;
  for (const target of path) {
    for (let i = 1; i <= steps; i++) {
      await touch(cdp, 'touchMove', [{ x, y: from + ((target - from) * i) / steps, id: 1 }]);
    }
    from = target;
  }
  if (end === 'end') await touch(cdp, 'touchEnd', []);
  if (end === 'cancel') await touch(cdp, 'touchCancel', []);
}

/** Vérifie que rien ne déborde et que tout tient sans défilement. */
async function checkLayout(page, label) {
  const r = await page.evaluate(() => {
    const W = innerWidth;
    const H = innerHeight;
    const out = [];
    for (const el of document.querySelectorAll('.screen.game *')) {
      const cs = getComputedStyle(el);
      if (cs.display === 'none' || cs.visibility === 'hidden' || el.closest('.swipe-preview')) continue;
      const b = el.getBoundingClientRect();
      if (b.width === 0 && b.height === 0) continue;
      if (b.left < -0.5 || b.top < -0.5 || b.right > W + 0.5 || b.bottom > H + 0.5) {
        out.push(`${el.className || el.tagName} ${Math.round(b.left)},${Math.round(b.top)},${Math.round(b.right)},${Math.round(b.bottom)}`);
      }
    }
    // Texte coupé dans son conteneur (scrollWidth > clientWidth)
    const clipped = [...document.querySelectorAll('.col-name, .col-score, .col-size, .btn-action, .btn-event-adjust, .event-title')]
      // Hauteur ignorée pour les scores : les glyphes de Lilita One débordent légèrement de leur boîte.
      .filter((e) => e.scrollWidth > e.clientWidth + 1 || (!e.classList.contains('col-score') && e.scrollHeight > e.clientHeight + 1))
      .map((e) => `${e.className}: « ${e.textContent} »`);
    const small = [...document.querySelectorAll('.btn-score, .btn-action, .btn-event, .btn-event-adjust')]
      .map((e) => ({ c: e.className, b: e.getBoundingClientRect() }))
      .filter(({ b }) => b.width > 0 && (b.width < 48 || b.height < 48))
      .map(({ c, b }) => `${c} ${Math.round(b.width)}×${Math.round(b.height)}`);
    const scroll = document.scrollingElement.scrollHeight > H || document.scrollingElement.scrollWidth > W;
    // Chevauchements : chiffres / boutons d'une même colonne (glyphes réels, via Range)
    const overlaps = [];
    const hit = (a, b) => a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1;
    for (const col of document.querySelectorAll('.col')) {
      const parts = [...col.querySelectorAll('.col-score, .col-target, .col-remaining, .col-name, .col-seasons, .col-size')]
        .filter((e) => e.textContent || e.classList.contains('col-seasons'))
        .map((e) => { const r = document.createRange(); r.selectNodeContents(e); return { n: e.className, b: e.classList.contains('col-seasons') ? e.getBoundingClientRect() : r.getBoundingClientRect() }; });
      const buttons = [...col.querySelectorAll('button')].map((e) => ({ n: e.className, b: e.getBoundingClientRect() }));
      for (const p of parts) for (const q of [...buttons, ...parts]) {
        const stacked = /col-(score|target|remaining)/.test(p.n) && /col-(score|target|remaining)/.test(q.n);
        if (p !== q && !stacked && hit(p.b, q.b)) overlaps.push(`${col.className.split(' ')[1]} : ${p.n} / ${q.n}`);
      }
    }
    return { out, clipped, small, scroll, overlaps: [...new Set(overlaps)] };
  });
  check(`${label} : aucun élément hors écran`, r.out.length === 0, r.out.slice(0, 4).join(' | '));
  check(`${label} : aucun texte coupé`, r.clipped.length === 0, r.clipped.join(' | '));
  check(`${label} : boutons ≥ 48 × 48 px`, r.small.length === 0, r.small.join(' | '));
  check(`${label} : pas de défilement`, !r.scroll);
  check(`${label} : aucun chevauchement texte / boutons`, r.overlaps.length === 0, r.overlaps.slice(0, 4).join(' | '));
}

const VIEWPORTS = [
  { width: 360, height: 640 },
  { width: 390, height: 844 },
];
// Mise en page : portrait et paysage (téléphone couché)
const LAYOUT_VIEWPORTS = [
  ...VIEWPORTS,
  { width: 844, height: 390 },
  { width: 667, height: 375 },
  { width: 640, height: 360 },
];

// ---------- 1. Mise en page : 4 à 7 joueurs, deux tailles ----------
const layoutChecks = LAYOUT_VIEWPORTS.map((vp) => async () => {
  const tag = `${vp.width}x${vp.height}`;
  const { page, context } = await open(vp);
  await page.screenshot({ path: `${OUT}/${tag}-lancement.png` });
  for (const p of [4, 5, 6, 7]) {
    await page.evaluate(() => localStorage.clear());
    await page.goto(URL);
    await page.getByRole('button', { name: new RegExp(`^Nouvelle partie à ${p} joueurs`) }).click();
    check(`${tag} réglages ${p} joueurs : Soirée animée présélectionnée`, await page.getByRole('radio', { name: /^Soirée animée/ }).isChecked());
    const start = await page.getByRole('button', { name: 'Commencer' }).boundingBox();
    check(`${tag} réglages ${p} joueurs : « Commencer » visible sans défilement`, start.y + start.height <= vp.height, `bas à ${Math.round(start.y + start.height)}`);
    if (p >= 6) await page.screenshot({ path: `${OUT}/${tag}-reglages-${p}j.png` });
    await loadState(page, { players: p, scores: { rouges: 18, bleus: 18 } });
    await checkLayout(page, `${tag} ${p} joueurs`);
    await page.screenshot({ path: `${OUT}/${tag}-${p}j.png` });
  }
  // Pire cas : Saison décisive, événement avec boutons, puis carte au texte le plus long
  await loadState(page, { players: 5, scores: { rouges: 28, bleus: 18 }, seasons: { rouges: 1, bleus: 1 }, event: 28 });
  await checkLayout(page, `${tag} Saison décisive et Soirée mime`);
  await page.screenshot({ path: `${OUT}/${tag}-5j-decisive-evenement.png` });
  await loadState(page, { players: 5, scores: { rouges: 28, bleus: 18 }, seasons: { rouges: 1, bleus: 1 }, event: 9 });
  await checkLayout(page, `${tag} Saison décisive et Festival du navet`);
  await page.locator('.btn-event').click();
  const ok = await page.getByRole('button', { name: 'Compris' }).boundingBox();
  check(`${tag} carte Événement : « Compris » à l’écran`, ok.y + ok.height <= vp.height, `bas à ${Math.round(ok.y + ok.height)}`);
  await page.screenshot({ path: `${OUT}/${tag}-carte-evenement.png` });
  await context.close();
});

// ---------- 2. Swipe tactile (360 × 640, 4 joueurs) ----------
const swipeChecks = async () => {
  const { page, cdp, context, errors } = await open(VIEWPORTS[0]);
  await page.evaluate(() => localStorage.clear());
  await page.goto(URL);
  await startGame(page, 4);
  const c = await figuresCenter(page, 'rouges');

  // Pas à 640 px, Rouges 0/21 : (320 − 12) / 21 ≈ 14,67 px. +7 → 12 + 7 × 14,67 ≈ 114,7 px
  await touchDrag(cdp, c.x, c.y, c.y - 118, { end: 'hold' });
  await settle(page);
  const prevText = await page.locator('.swipe-preview .preview-value').innerText();
  check('swipe : aperçu « +7 → 7 » pendant le geste', prevText === '+7 → 7', prevText);
  const pb = await page.locator('.swipe-preview').boundingBox();
  const fingerY = c.y - 118;
  check('swipe : l’aperçu n’est pas sous le doigt', fingerY < pb.y - 20 || fingerY > pb.y + pb.height + 20, `doigt y=${Math.round(fingerY)}, aperçu ${Math.round(pb.y)}–${Math.round(pb.y + pb.height)}`);
  check('swipe : score inchangé avant le relâchement', (await score(page, 'rouges')) === 0);
  await page.screenshot({ path: `${OUT}/swipe-apercu.png` });
  await touch(cdp, 'touchEnd', []);
  check('swipe : +7 appliqué au relâchement', (await score(page, 'rouges')) === 7);
  check('swipe : aperçu masqué après le geste', await page.locator('.swipe-preview').isHidden());

  // Aller-retour vers le point de départ : 0
  await touchDrag(cdp, c.x, c.y, c.y, { via: c.y - 100 });
  check('swipe : revenir au départ annule', (await score(page, 'rouges')) === 7);

  // pointercancel
  await touchDrag(cdp, c.x, c.y, c.y - 100, { end: 'cancel' });
  check('swipe : pointercancel annule', (await score(page, 'rouges')) === 7);

  // Simple appui
  await touch(cdp, 'touchStart', [{ x: c.x, y: c.y, id: 1 }]);
  await touch(cdp, 'touchEnd', []);
  check('swipe : un simple appui ne fait rien', (await score(page, 'rouges')) === 7);

  // Vers le bas, borné au score
  await touchDrag(cdp, c.x, c.y, Math.min(c.y + 300, 630));
  check('swipe : retrait borné à −score', (await score(page, 'rouges')) === 0, String(await score(page, 'rouges')));

  // Geste commencé sur un bouton
  const plus = await page.locator('.col.camp-bleus .btn-plus').boundingBox();
  await touchDrag(cdp, plus.x + plus.width / 2, plus.y + plus.height / 2, plus.y + 200);
  const bleusAfterButton = await score(page, 'bleus');
  check('swipe : un geste commencé sur un bouton ne déclenche pas de swipe', bleusAfterButton === 0, `Bleus = ${bleusAfterButton}`);

  // Second doigt ignoré
  const b = await figuresCenter(page, 'bleus');
  await touch(cdp, 'touchStart', [{ x: c.x, y: c.y, id: 1 }]);
  await touch(cdp, 'touchMove', [{ x: c.x, y: c.y - 60, id: 1 }]);
  await touch(cdp, 'touchStart', [{ x: c.x, y: c.y - 60, id: 1 }, { x: b.x, y: b.y, id: 2 }]);
  for (let i = 1; i <= 6; i++) {
    await touch(cdp, 'touchMove', [{ x: c.x, y: c.y - 60 - i * 5, id: 1 }, { x: b.x, y: b.y - i * 30, id: 2 }]);
  }
  await touch(cdp, 'touchEnd', []);
  const r2 = await score(page, 'rouges');
  const b2 = await score(page, 'bleus');
  check('swipe : un second doigt est ignoré', b2 === 0 && r2 === 5, `Rouges ${r2} (attendu 5), Bleus ${b2} (attendu 0)`);

  // Amplitude maximale 21, depuis un départ raisonnable (bas de colonne)
  await page.evaluate(() => localStorage.clear());
  await page.goto(URL);
  await startGame(page, 4);
  const col = await page.locator('.col.camp-bleus').boundingBox();
  const startY = col.y + col.height * 0.7;
  await touchDrag(cdp, col.x + col.width / 2, startY, startY - 323, { steps: 30, end: 'hold' });
  await settle(page);
  const maxText = await page.locator('.swipe-preview .preview-value').innerText();
  check('swipe : +21 atteint vers 320 px (moitié de 640)', maxText === '+21 → 21', `${maxText}, départ y=${Math.round(startY)}`);
  await touch(cdp, 'touchEnd', []);
  check('Saison : la fenêtre s’ouvre à la cible', await page.getByText('Saison remportée par les Bleus ?').isVisible());
  await page.screenshot({ path: `${OUT}/saison-confirmation.png` });

  // Rafraîchissement pendant la confirmation
  await page.reload();
  await page.waitForSelector('.screen.game');
  check('rafraîchissement : la confirmation de Saison est conservée', await page.getByText('Saison remportée par les Bleus ?').isVisible());
  await page.getByRole('button', { name: /^Corriger/ }).click();
  check('Corriger : annule l’ajout, pas de Saison', (await score(page, 'bleus')) === 0 && (await page.locator('.col.camp-bleus .pip.is-won').count()) === 0);
  check('aucune erreur JavaScript (swipe)', errors.length === 0, errors.join(' | '));
  await context.close();
};

// ---------- 3. Événements ----------
const eventsChecks = async () => {
  const { page, context, errors } = await open(VIEWPORTS[1]);
  await page.evaluate(() => localStorage.clear());
  await page.goto(URL);
  await startGame(page, 7, { events: 'Soirée animée', large: 'Bleus' });
  check('7 j., Bleus à 4 : cibles 21 et 25', (await page.locator('.col-target').allInnerTexts()).join() === 'sur 21,sur 25');
  const title = page.locator('.btn-event .event-title');
  check('événements : invite avant le premier Tour', (await title.innerText()) === 'Premier Tour');
  await page.getByRole('button', { name: /^Nouveau Tour/ }).click();
  const first = await page.locator('.modal-title').innerText();
  await page.getByRole('button', { name: 'Compris' }).click();
  check('Nouveau Tour : la carte révélée reste affichée', (await title.innerText()) === first && (await page.locator('.modal').count()) === 0);
  await page.reload();
  await page.waitForSelector('.screen.game');
  check('rafraîchissement : même événement', (await title.innerText()) === first);
  await page.getByRole('button', { name: 'Annuler' }).click();
  check('Annuler : la carte retourne sur la pioche', (await title.innerText()) === 'Premier Tour');
  await page.locator('.btn-event').click();
  check('le même événement ressort', (await page.locator('.modal-title').innerText()) === first);
  await page.keyboard.press('Escape');
  check('Échap ferme la carte', (await page.locator('.modal').count()) === 0);

  await loadState(page, { scores: { rouges: 19, bleus: 1 }, event: 27 });
  await page.getByRole('button', { name: /Rouges \+2/ }).click();
  check('Soirée télévisée : le bonus ouvre la confirmation de Saison', await page.getByText('Saison remportée par les Rouges ?').isVisible());
  await page.getByRole('button', { name: 'Confirmer' }).click();
  check('Soirée télévisée : Saison gagnée, scores à 0', (await page.locator('.col.camp-rouges .pip.is-won').count()) === 1 && (await score(page, 'rouges')) === 0);
  await loadState(page, { scores: { rouges: 19, bleus: 1 }, event: 26 });
  await page.getByRole('button', { name: /Bleus −2/ }).click();
  check('Tomates : perte arrêtée à 0', (await score(page, 'bleus')) === 0);
  // Zoom : double appui rapide sur « + »
  const vv0 = await page.evaluate(() => visualViewport.scale);
  await page.locator('.col.camp-bleus .btn-plus').tap();
  await page.locator('.col.camp-bleus .btn-plus').tap();
  check('appuis rapides : pas de zoom', vv0 === (await page.evaluate(() => visualViewport.scale)));
  check('aucune erreur JavaScript (événements)', errors.length === 0, errors.join(' | '));
  await context.close();
};

// ---------- 4. Saison décisive, 31 au swipe, victoire ----------
const decisiveChecks = async () => {
  const { page, cdp, context } = await open(VIEWPORTS[0]);
  await loadState(page, { players: 5, seasons: { rouges: 1, bleus: 1 } });
  check('5 j. à 1-1 : cibles 39 et 31, Clôture 31',
    (await banner(page)).includes('Saison décisive : Rouges 39, Bleus 31') && (await page.locator('.banner-value').innerText()) === '31');
  await loadState(page, { seasons: { rouges: 1, bleus: 1 } });
  check('4 j. à 1-1 : « Saison décisive : 31 dates » et Clôture 31',
    (await banner(page)).includes('Saison décisive : 31 dates') && (await page.locator('.banner-value').innerText()) === '31');
  const col = await page.locator('.col.camp-rouges').boundingBox();
  const y0 = col.y + col.height * 0.75;
  await touchDrag(cdp, col.x + col.width / 2, y0, y0 - 325, { steps: 30, end: 'hold' });
  await settle(page);
  const t = await page.locator('.swipe-preview .preview-value').innerText();
  check('swipe : +31 atteint vers 322 px (pas plancher 10)', t === '+31 → 31', `${t}, départ y=${Math.round(y0)}`);
  await touch(cdp, 'touchCancel', []);

  await loadState(page, { scores: { rouges: 30 }, seasons: { rouges: 1, bleus: 1 } });
  await page.locator('.col.camp-rouges .btn-plus').click();
  await page.getByRole('button', { name: 'Confirmer' }).click();
  check('victoire : écran affiché', await page.getByText('Les Rouges remportent la partie !').isVisible());
  await page.screenshot({ path: `${OUT}/360x640-victoire.png` });
  await page.getByRole('button', { name: /Annuler la dernière Saison/ }).click();
  check('victoire → Annuler : retour à la confirmation', await page.getByText('Saison remportée par les Rouges ?').isVisible());
  await context.close();
};

// ---------- 5. Souris (ordinateur) ----------
const mouseChecks = async () => {
  const { page, context, errors } = await open(VIEWPORTS[1], { touch: false });
  await page.evaluate(() => localStorage.clear());
  await page.goto(URL);
  await startGame(page, 7);
  const c = await figuresCenter(page, 'bleus');
  // Bleus 0/21 : pas 18 px. +5 → 12 + 5 × 18 = 102 px
  await page.mouse.move(c.x, c.y);
  await page.mouse.down();
  for (let i = 1; i <= 10; i++) await page.mouse.move(c.x, c.y - (105 * i) / 10);
  await settle(page);
  check('souris : aperçu « +5 → 5 »', (await page.locator('.swipe-preview .preview-value').innerText()) === '+5 → 5');
  await page.mouse.up();
  check('souris : +5 appliqué', (await score(page, 'bleus')) === 5);
  await page.locator('.col.camp-bleus .btn-minus').click();
  check('souris : bouton −', (await score(page, 'bleus')) === 4);
  await page.mouse.click(c.x, c.y);
  check('souris : un clic sur la colonne ne fait rien', (await score(page, 'bleus')) === 4);
  await page.getByRole('button', { name: 'Menu' }).click();
  await page.getByRole('button', { name: 'Nouvelle partie…' }).click();
  check('Menu : confirmation de nouvelle partie', await page.getByText('Abandonner la partie en cours ?').isVisible());
  await page.screenshot({ path: `${OUT}/390x844-menu-confirmation.png` });
  await page.getByRole('button', { name: 'Nouvelle partie', exact: true }).click();
  check('Lancement : « Reprendre la partie » en premier', (await page.locator('.launch-list button').first().innerText()).startsWith('Reprendre la partie'));
  await page.screenshot({ path: `${OUT}/390x844-lancement-reprendre.png` });
  check('aucune erreur JavaScript (souris)', errors.length === 0, errors.join(' | '));
  await context.close();
};

// ---------- 6. Hors ligne (service worker, localhost = contexte sécurisé) ----------
const offlineChecks = async () => {
  const context = await browser.newContext({ viewport: VIEWPORTS[0], hasTouch: true, isMobile: true });
  const page = await context.newPage();
  await page.goto(URL);
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
  // Laisse le précache se terminer
  await page.waitForFunction(async () => (await caches.keys()).length > 0 && (await (await caches.open((await caches.keys())[0])).keys()).length >= 20, null, { timeout: 15000 });
  await context.setOffline(true);
  await page.reload();
  await startGame(page, 5);
  const fontsOk = await page.evaluate(() => document.fonts.check('1em "Lilita One"') && document.fonts.check('600 1em Lexend'));
  check('hors ligne : l’application se charge et démarre une partie', await page.locator('.col.camp-bleus').isVisible());
  check('hors ligne : polices embarquées disponibles', fontsOk);
  await page.screenshot({ path: `${OUT}/hors-ligne-5j.png` });
  await context.close();
};

// Chaque groupe a son propre contexte : ils s'exécutent en parallèle, 4 à la fois.
const queue = [...layoutChecks, swipeChecks, eventsChecks, decisiveChecks, mouseChecks, offlineChecks];
await Promise.all(
  Array.from({ length: 4 }, async () => {
    for (let run = queue.shift(); run; run = queue.shift()) await run();
  }),
);

await browser.close();
console.log(`\n${passed} vérifications réussies, ${failures.length} échec(s).`);
if (failures.length) {
  console.log(failures.map((f) => ' - ' + f).join('\n'));
  process.exit(1);
}
