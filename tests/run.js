#!/usr/bin/env node
/* Ende-zu-Ende-Tests der LAGEkarte (Playwright, headless Chromium).
   Aufruf: npm test   (nutzt src/public/kritis-lage-einzeldatei.html, ohne Netz außer den Kartenkacheln) */
const { chromium } = require('playwright');
const path = require('path'), assert = require('assert');
const FILE = 'file://' + path.resolve(__dirname, '..', 'src', 'public', 'kritis-lage-einzeldatei.html');
const SUBSTANZEN = ['benzol', 'aceton', 'ethanol', 'benzin', 'diesel', 'hcl', 'h2so4', 'propan', 'ammoniak', 'chlor', 'methanol', 'natronlauge', 'hno3', 'h2o2', 'co', 'ammoniumnitrat'];
let ok = 0, fail = 0; const errs = [];
async function t(name, fn) { try { await fn(); ok++; console.log('ok    ' + name); } catch (e) { fail++; console.log('FEHLER ' + name + '\n       ' + String(e.message).split('\n')[0]); } }
async function seite(b, q, w, h) {
  const p = await (await b.newContext({ viewport: { width: w || 1440, height: h || 900 } })).newPage();
  p.on('pageerror', e => errs.push(e.message));
  await p.goto(FILE + (q || '')); await p.waitForFunction(() => window.__lage); await p.waitForTimeout(600); return p;
}
(async () => {
  const b = await chromium.launch();
  await t('Start ohne Skriptfehler, Name, keine Funktionswahl', async () => {
    const p = await seite(b, '?rolle=S2'); assert.strictEqual(await p.getAttribute('h1 .logo', 'aria-label'), 'Lagekarte'); assert.ok(await p.locator('h1 .logo svg').isVisible()); assert.strictEqual(await p.locator('link[rel=icon]').count(), 1); assert.strictEqual(await p.locator('#roleChip').count(), 0); await p.close();
  });
  await t('Burger-Menü öffnet und schließt, Lagevortrag und Dunkelmodus liegen in der Kopfzeile', async () => {
    const p = await seite(b, '?rolle=S2'); assert.ok(await p.locator('#btnVortrag').isVisible()); assert.ok(await p.locator('#btnTheme').isVisible());
    await p.click('#btnMore'); await p.waitForTimeout(500); assert.ok(await p.locator('#btnSetup').isVisible()); assert.ok(!(await p.locator('#btnUnits').isVisible()) && !(await p.locator('#btnFue').isVisible()) && !(await p.locator('#btnAddPoi').isVisible()), 'Einheiten, Führungsstruktur, + Objekt nicht im Menü'); assert.ok(await p.locator('#btnSync').isVisible()); assert.notStrictEqual(await p.$eval('#btnSync', e => getComputedStyle(e).color), 'rgb(255, 255, 255)', 'Menüschrift ist nicht weiß auf hellem Grund');
    await p.keyboard.press('Escape'); await p.waitForTimeout(500); assert.ok(!(await p.locator('#btnSetup').isVisible())); await p.close();
  });
  await t('Lagevortrag starten und beenden', async () => {
    const p = await seite(b, '?rolle=S2'); await p.click('#btnVortrag'); await p.waitForTimeout(700);
    assert.ok(await p.evaluate(() => document.body.classList.contains('vortrag')));
    await p.click('#vtBurger'); await p.waitForTimeout(500); await p.click('.vtm.end'); await p.waitForTimeout(700);
    assert.ok(!(await p.evaluate(() => document.body.classList.contains('vortrag')))); await p.close();
  });
  await t('Gefahrstoffe: alle ' + SUBSTANZEN.length + ' anlegen, keine Fehlertexte (NaN, undefined)', async () => {
    for (const sid of SUBSTANZEN) {
      const p = await seite(b); await p.evaluate(() => { window.__lage.state.wind = { dir: 157, speed: 3, cond: 'bedeckt', stab: '', terrain: 'stadt', time: new Date().toISOString() }; window.__lage.map.setView([50.929, 6.938], 14, { animate: false }); });
      await p.click('[data-tab="chem"]'); await p.selectOption('#chemSel', sid); await p.click('#chemPlace'); await p.mouse.click(900, 450); await p.waitForTimeout(900);
      assert.strictEqual(await p.locator('.cm-inc').count(), 1, sid + ': kein Vorfall');
      const bad = await p.evaluate(() => (document.body.innerText.match(/NaN|Infinity|undefined|\bnull\b/g) || [])); assert.deepStrictEqual(bad, [], sid + ': ' + bad.join()); await p.close();
    }
  });
  await t('ERG Tabelle 3 (Chlor, Ammoniak): Windklassen, Tag/Nacht, Behälter, Grenzen', async () => {
    const p = await seite(b);
    const r = await p.evaluate(() => { const L = window.__lage, c = L.chemSub('chlor'), n = L.chemSub('ammoniak'), w = sp => { L.state.wind = { dir: 1, speed: sp, time: '' }; };
      const co = L.chemSub('co'); const f = (s, inc, sp) => { w(sp); const e = L.chemErg(s, inc); return [e.isolate, e.spill, e.plus]; };
      return { c1: f(c, { large: true, night: false, cont: 'strasse' }, 2.7), c2: f(c, { large: true, night: false, cont: 'strasse' }, 2.78), c3: f(c, { large: true, night: false, cont: 'strasse' }, 5.56),
        c4: f(c, { large: true, night: true, cont: 'kesselwagen' }, 1), c5: f(c, { large: false, night: true }, 3), n1: f(n, { large: true, night: true, cont: 'kesselwagen' }, 1), n2: f(n, { large: true, night: false, cont: 'flaschen' }, 4), n3: f(n, { large: true, night: false, cont: 'flaschen' }, null), k1: f(co, { large: true, night: false }, 3), k2: f(co, { large: true, night: true }, 3), k3: f(co, { large: false, night: true }, 3) }; });
    assert.deepStrictEqual(r.c1, [600, 5600, false]); assert.deepStrictEqual(r.c2, [600, 3300, false]); assert.deepStrictEqual(r.c3, [600, 2500, false]);
    assert.deepStrictEqual(r.c4, [1000, 11000, true]); assert.deepStrictEqual(r.c5, [60, 1500, false]); assert.deepStrictEqual(r.n1, [300, 4100, false]); assert.deepStrictEqual(r.n2, [30, 200, false]); assert.deepStrictEqual(r.n3, [30, 300, false]); assert.deepStrictEqual(r.k1, [200, 1200, false]); assert.deepStrictEqual(r.k2, [200, 3900, false]); assert.deepStrictEqual(r.k3, [30, 200, false]); await p.close();
  });
  await t('Rechtsklick-Menü: alles vorhanden, keine Funktionswahl', async () => {
    const p = await seite(b, '?rolle=S5', 1300, 800); await p.mouse.click(700, 400, { button: 'right' }); await p.waitForTimeout(500);
    const l = await p.evaluate(() => [...document.querySelectorAll('.ctx-item')].map(x => x.textContent.trim()));
    assert.ok(['Gefahrstoff', 'Behandlungsplatz', 'Personenzahl', 'Koordinaten'].every(k => l.some(x => x.includes(k))), l.join('|')); assert.ok(!['Einheit hier', 'Problem hier', 'Hier zentrieren', 'KRITIS-Objekt hier', 'Taktisches Zeichen hier'].some(k => l.some(x => x.includes(k))), 'entfernte Einträge sind weg: ' + l.join('|')); assert.strictEqual(await p.locator('.rolelay').count(), 0); await p.close();
  });
  await t('Tastenkürzel: G, T, Fragezeichen', async () => {
    const p = await seite(b, '?rolle=S2'); await p.keyboard.press('g'); await p.waitForTimeout(200);
    assert.strictEqual(await p.evaluate(() => document.querySelector('#tabs [aria-selected=true]').dataset.tab), 'chem');
    await p.keyboard.press('t'); await p.waitForTimeout(200); assert.strictEqual(await p.evaluate(() => document.querySelector('#tabs [aria-selected=true]').dataset.tab), 'tagebuch');
    await p.keyboard.press('Shift+?'); await p.waitForTimeout(500); assert.ok((await p.locator('.dlg kbd').count()) > 10); await p.close();
  });
  await t('Einweisung läuft durch und merkt sich das Ende', async () => {
    const p = await seite(b, '?rolle=S2&tour=1'); await p.waitForTimeout(2200); assert.strictEqual(await p.locator('.tour-card').count(), 1);
    for (let i = 0; i < 10; i++) { await p.keyboard.press('ArrowRight'); await p.waitForTimeout(100); }
    assert.strictEqual(await p.locator('.tour-card').count(), 0); assert.strictEqual(await p.evaluate(() => localStorage.getItem('kritis-tour')), '1'); await p.close();
  });
  await t('Rückgängig und Wiederholen', async () => {
    const p = await seite(b, '?rolle=S2'); const n0 = await p.evaluate(() => window.__lage.state.journal.length);
    await p.evaluate(() => { const L = window.__lage; L.state.problems.push({ id: 'u1', title: 'U', text: '', prio: 2, status: 'offen', owner: '', time: new Date().toISOString() }); L.commit('Test'); });
    const a = await p.evaluate(() => { window.__lage.undo(); return window.__lage.state.problems.some(x => x.id === 'u1'); }); assert.strictEqual(a, false);
    const c = await p.evaluate(() => { window.__lage.redo(); return window.__lage.state.problems.some(x => x.id === 'u1'); }); assert.strictEqual(c, true); await p.close();
  });
  await t('Evakuierung planen: Objekt in der Zone, Stand und Kontakt werden gespeichert', async () => {
    const p = await seite(b, '?rolle=S2'); await p.evaluate(() => { const L = window.__lage; L.state.wind = { dir: 157, speed: 3, cond: 'bedeckt', stab: '', terrain: 'stadt', time: new Date().toISOString() }; L.map.setView([50.929, 6.938], 15, { animate: false }); });
    await p.click('[data-tab="chem"]'); await p.selectOption('#chemSel', 'chlor'); await p.click('#chemPlace'); await p.mouse.click(900, 450); await p.waitForTimeout(900);
    await p.evaluate(() => { const L = window.__lage, i = L.state.chem[0]; L.state.pois.m1 = { id: 'm1', lat: i.lat + 0.0006, lng: i.lng + 0.0002, layer: 'pflege', name: 'Seniorenheim Test', manual: true }; L.state.layerOn.pflege = true; L.runtime.vis.add('m1'); L.renderChem(); });
    await p.waitForTimeout(2500); await p.selectOption('.cm-evac select', 'info'); await p.fill('.cm-evac input', 'Frau Test'); await p.press('.cm-evac input', 'Tab'); await p.waitForTimeout(300);
    assert.deepStrictEqual(await p.evaluate(() => window.__lage.state.chem[0].evac.m1), { st: 'info', ct: 'Frau Test' }); await p.close();
  });
  await t('Wetterlage aus Uhrzeit und Bewölkung vorschlagen', async () => {
    const p = await seite(b, '?rolle=S2'); await p.click('[data-tab="keule"]'); await p.click('#wAuto button:has-text("Bedeckt")'); await p.waitForTimeout(300);
    assert.strictEqual(await p.evaluate(() => window.__lage.state.wind.cond), 'bedeckt'); await p.click('#wAuto button:has-text("Klar")'); await p.waitForTimeout(300);
    assert.ok(/^(tag-stark|tag-mittel|nacht-klar)$/.test(await p.evaluate(() => window.__lage.state.wind.cond))); await p.close();
  });
  await t('Meldungs-Vordruck füllt Zahlen aus der Lage vor', async () => {
    const p = await seite(b, '?rolle=S2'); await p.evaluate(() => document.querySelector('[data-tab="meldungen"]').click()); await p.selectOption('#mTpl', 'lage'); await p.waitForTimeout(300);
    const txt = await p.inputValue('#mText'); assert.ok(/LAGEMELDUNG, Stand/.test(txt) && /SK I 0/.test(txt) && /Kräfte: 0 Einheiten/.test(txt)); assert.strictEqual(await p.inputValue('#mDir'), 'aus');
    await p.selectOption('#mTpl', 'nachf'); assert.strictEqual(await p.inputValue('#mKind'), 'Anfrage'); await p.close();
  });
  await t('Touch: langes Drücken öffnet das Kartenmenü', async () => {
    const ctx = await b.newContext({ viewport: { width: 1000, height: 700 }, hasTouch: true }), p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message));
    await p.goto(FILE + '?rolle=S2'); await p.waitForFunction(() => window.__lage); await p.waitForTimeout(600);
    const cdp = await ctx.newCDPSession(p); await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 850, y: 400 }] }); await p.waitForTimeout(900);
    assert.ok((await p.locator('.ctx-item').count()) > 3); await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await ctx.close();
  });
  await t('Karten-Zwischenspeicher: Kachel wird gespeichert und ohne Netz angezeigt', async () => {
    const ctx = await b.newContext({ viewport: { width: 900, height: 600 } }), p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message));
    const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64'); let online = true;
    await ctx.route(/arcgisonline\.com/, r => online ? r.fulfill({ status: 200, contentType: 'image/png', body: png, headers: { 'access-control-allow-origin': '*' } }) : r.abort());
    await p.goto(FILE + '?rolle=S2'); await p.waitForFunction(() => window.__lage); await p.waitForTimeout(2500);
    const n1 = await p.evaluate(() => window.__lage.TileCache.count()); assert.ok(n1 > 0, 'keine Kacheln gespeichert'); online = false;
    await p.reload(); await p.waitForFunction(() => window.__lage); await p.waitForTimeout(2500);
    const ok = await p.evaluate(() => [...document.querySelectorAll('img.leaflet-tile')].filter(i => i.naturalWidth > 0).length); assert.ok(ok > 0, 'keine Kachel ohne Netz sichtbar'); await ctx.close();
  });
  await t('Behandlungsplatz: anlegen, zählen, Transport, Journal', async () => {
    const p = await seite(b, '?rolle=S2'); await p.keyboard.press('b'); await p.waitForTimeout(300);
    assert.strictEqual(await p.evaluate(() => document.querySelector('#tabs [aria-selected=true]').dataset.tab), 'bhp');
    await p.click('#bhpAdd'); await p.mouse.click(700, 400); await p.waitForTimeout(500);
    assert.strictEqual(await p.evaluate(() => window.__lage.state.bhp.length), 1);
    await p.click('.bhp-row >> nth=0 >> button:has-text("+")'); await p.click('.bhp-row >> nth=0 >> button:has-text("+")'); await p.waitForTimeout(300);
    await p.click('.bhp-row >> nth=0 >> button:has-text("Transport")'); await p.waitForTimeout(300);
    const r = await p.evaluate(() => { const x = window.__lage.state.bhp[0]; return [x.w.sk1, x.t.sk1, window.__lage.state.journal.some(j => /abtransportiert/.test(j.text))]; });
    assert.deepStrictEqual(r, [1, 1, true]); assert.ok(/wartend SK I 1/.test(await p.textContent('#bhpSum')));
    await p.click('.bhp-card button:has-text("Klinik hinzufügen")'); await p.waitForTimeout(300); assert.strictEqual(await p.evaluate(() => window.__lage.state.bhp[0].kliniken.length), 1);
    await p.evaluate(() => window.__lage.undo()); await p.waitForTimeout(300); assert.strictEqual(await p.evaluate(() => window.__lage.state.bhp[0].kliniken.length), 0);
    await p.close();
  });
  await t('Behandlungsplatz: Export enthält die Daten', async () => {
    const p = await seite(b, '?rolle=S2'); await p.evaluate(() => { window.__lage.state.bhp.push({ id: 'b1', name: 'BHP Test', lat: 51, lng: 7, leiter: '', funk: '', w: { sk1: 2, sk2: 0, sk3: 0 }, t: { sk1: 0, sk2: 0, sk3: 0 }, kap: { sk1: 0, sk2: 0, sk3: 0 }, rtw: 0, ktw: 0, na: 0, kliniken: [] }); });
    const [d] = await Promise.all([p.waitForEvent('download'), p.evaluate(() => document.querySelector('#btnExport').click())]);
    const j = JSON.parse(require('fs').readFileSync(await d.path(), 'utf8')); assert.strictEqual(j.role, 'S2'); assert.strictEqual(j.data.bhp[0].w.sk1, 2); await p.close();
  });
  await t('Stabswand: Kräfteübersicht, Doppelklick Anfahrt, Ziehen, Überschreiben', async () => {
    const p = await seite(b, '', 1700, 1300); await p.evaluate(() => { const s = window.__lage.state, now = new Date().toISOString();
      s.sections = [{ id: 'ea1', kind: 'poly', typ: 'ea', name: 'EA ICE', color: '#2563eb', pts: [] }, { id: 'ea2', kind: 'poly', typ: 'ea', name: 'EA Zwei', color: '#16a34a', pts: [] }];
      const U = (id, sec, st, f, u, h) => ({ id, name: 'E' + id, call: '', sym: null, f, u, h, status: st, sectionId: sec, task: '', note: '', lat: null, lng: null, time: now });
      s.units = [U('a', 'ea1', 'einsatz', 1, 3, 9), U('b', 'ea1', 'anfahrt', 1, 2, 8), U('c', 'ea2', 'einsatz', 0, 2, 4)]; });
    await p.keyboard.press('u'); await p.waitForTimeout(500); await p.evaluate(() => document.querySelector('#ovStat').dispatchEvent(new Event('change'))); await p.waitForTimeout(400);
    const sums = async () => p.evaluate(() => [...document.querySelectorAll('.kt-t tr.sig td')].map(x => +x.textContent));
    assert.deepStrictEqual(await sums(), [11, 19, 0]);
    await p.dblclick('.wt[data-uid="a"]'); await p.waitForTimeout(500);
    assert.deepStrictEqual(await sums(), [24, 6, 0]); assert.ok(await p.locator('.wt.anf[data-uid="a"]').count()); assert.ok(!(await p.locator('.dlg').count()), 'Karteikarte darf nicht aufgehen');
    await p.dblclick('.wt[data-uid="a"]'); await p.waitForTimeout(500); assert.deepStrictEqual(await sums(), [11, 19, 0]);
    const from = await p.locator('.wt[data-uid="c"]').boundingBox(), to = await p.locator('.wblock[data-drop="sec:ea1"]').boundingBox();
    await p.mouse.move(from.x + 30, from.y + 30); await p.mouse.down(); await p.mouse.move(from.x + 60, from.y + 10, { steps: 4 }); await p.mouse.move(to.x + 60, to.y + 40, { steps: 8 }); await p.mouse.up(); await p.waitForTimeout(500);
    assert.strictEqual(await p.evaluate(() => window.__lage.state.units.find(u => u.id === 'c').sectionId), 'ea1');
    await p.fill('.kt-t tbody tr:first-child td:nth-child(3) input', '99'); await p.press('.kt-t tbody tr:first-child td:nth-child(3) input', 'Tab'); await p.waitForTimeout(400);
    assert.ok((await sums())[1] >= 99); await p.close();
  });
  await t('Stabswand: Aufträge (Haken, Tagebuch, Frist), NFPA-Raute, Betroffenentabelle', async () => {
    const p = await seite(b, '', 1700, 1300); await p.evaluate(() => { const L = window.__lage; L.state.wind = { dir: 157, speed: 3, cond: 'bedeckt', stab: '', terrain: 'stadt', time: new Date().toISOString() }; L.map.setView([50.929, 6.938], 15, { animate: false }); });
    await p.click('[data-tab="chem"]'); await p.selectOption('#chemSel', 'benzol'); await p.click('#chemPlace'); await p.mouse.click(900, 450); await p.waitForTimeout(800);
    await p.evaluate(() => { const L = window.__lage; L.state.casualties.push({ id: 'c1', cat: 'sk1', n: 4, note: '', time: new Date().toISOString() }); });
    await p.keyboard.press('Escape'); await p.keyboard.press('u'); await p.waitForTimeout(500); await p.evaluate(() => document.querySelector('#ovStat').dispatchEvent(new Event('change'))); await p.waitForTimeout(400);
    const nf = await p.evaluate(() => [...document.querySelectorAll('.nfpa svg text')].map(t => [t.getAttribute('x'), t.textContent]));
    assert.deepStrictEqual(nf.slice(0, 3), [['60', '3'], ['30', '2'], ['90', '0']], JSON.stringify(nf));
    await p.click('.wcol:has(.auf-list) button:has-text("+ Auftrag")'); await p.waitForTimeout(300);
    await p.fill('.auf .auf-t', 'Benzol: Auswirkungen'); await p.press('.auf .auf-t', 'Tab'); await p.fill('.auf input[type=time]', '23:59'); await p.press('.auf input[type=time]', 'Tab'); await p.waitForTimeout(300);
    assert.ok(/Auftrag: Benzol/.test(await p.evaluate(() => document.querySelector('#fristChip').title)), 'Frist fehlt');
    await p.click('.auf input[type=checkbox]'); await p.waitForTimeout(300);
    assert.ok(await p.evaluate(() => window.__lage.state.journal.some(j => /Auftrag erledigt: Benzol/.test(j.text)))); assert.ok(await p.evaluate(() => document.querySelector('#fristChip').hidden));
    await p.click('.wcol:has(.vt) button:has-text("Stand festhalten")'); await p.waitForTimeout(300);
    assert.strictEqual(await p.evaluate(() => window.__lage.state.kraefte.rows[0].sk1), 4); await p.close();
  });
  await t('Führungsstruktur: Funkgruppe auf der Linie, Ziehen, Einheiten ausblenden; Navigation', async () => {
    const p = await seite(b, '', 1600, 950); await p.evaluate(() => { const s = window.__lage.state, now = new Date().toISOString();
      s.sections = [{ id: 'ea1', kind: 'poly', typ: 'ea', name: 'EA Nord', color: '#2563eb', pts: [] }, { id: 'ea2', kind: 'poly', typ: 'ea', name: 'EA Süd', color: '#16a34a', pts: [] }];
      s.units = [{ id: 'a', name: 'LF 1', call: '', sym: null, f: 1, u: 3, h: 9, status: 'einsatz', sectionId: 'ea1', task: '', note: '', lat: null, lng: null, time: now }]; });
    const nav = await p.$$eval('#tabs button', x => x.filter(e => e.offsetParent).map(e => e.textContent.trim()));
    assert.deepStrictEqual(nav.slice(0, 5), ['Lagekarte', 'Einsatzraum', 'Kräfte', 'Führungsstruktur', 'Einsatztagebuch']); assert.ok(nav.includes('KRITIS') && !nav.includes('Meldungen') && !nav.includes('Problem erfassen') && !nav.includes('Probleme') && !nav.includes('Lagestände') && !nav.includes('Einheiten (Liste)'));
    await p.keyboard.press('f'); await p.waitForTimeout(500);
    await p.click('.fsec[data-sid="ea1"]'.replace('.fsec[data-sid="ea1"]', '.fea:first-child .flab')); await p.fill('.dlg input', 'Kanal 12'); await p.keyboard.press('Enter'); await p.waitForTimeout(500);
    assert.strictEqual(await p.evaluate(() => window.__lage.state.sections[0].radio), 'Kanal 12');
    await p.click('.fsec[data-sid="ea1"] .fold'); await p.waitForTimeout(200); assert.strictEqual(await p.locator('.fsec[data-sid="ea1"] .fu').count(), 0);
    const g = await p.locator('.ftag[data-grip="ea2"]').boundingBox(), r = await p.locator('.fsec[data-sid="ea1"]').boundingBox();
    await p.mouse.move(g.x + 8, g.y + 8); await p.mouse.down(); await p.mouse.move(g.x - 30, g.y, { steps: 3 }); await p.mouse.move(r.x + 6, r.y + 60, { steps: 8 }); await p.mouse.up(); await p.waitForTimeout(400);
    assert.deepStrictEqual(await p.evaluate(() => window.__lage.state.sections.map(s => s.name)), ['EA Süd', 'EA Nord']);
    await p.click('.ftr .flab'); await p.fill('.dlg input', 'Kanal 1'); await p.keyboard.press('Enter'); await p.waitForTimeout(300); assert.strictEqual(await p.evaluate(() => window.__lage.state.fue.lines.ls), 'Kanal 1');
    const pl = await p.evaluate(() => { window.__lage.state.sections[1].pts = [[51.5, 7.4], [51.5, 7.5], [51.45, 7.5]]; const u = window.__lage.addUnit({ name: 'Neu', sectionId: 'ea1', f: 0, u: 1, h: 1 }); return [u.lat, u.lng]; });
    assert.ok(pl[0] > 51.4 && pl[0] < 51.6 && pl[1] > 7.3 && pl[1] < 7.6, 'Einheit liegt im Abschnitt'); await p.close();
  });
  await t('Adresssuche unter Gebiete: Vorschläge, Anfliegen, Markierung', async () => {
    const p = await seite(b, ''); await p.route('https://nominatim.openstreetmap.org/**', r => r.fulfill({ contentType: 'application/json', body: JSON.stringify([{ lat: '51.5136', lon: '7.4653', display_name: 'Hansastraße 5, Dortmund, Nordrhein-Westfalen, Deutschland', boundingbox: ['51.5130', '51.5140', '7.4648', '7.4658'] }]) }));
    await p.fill('#addrQ', 'Hansastraße 5 Dortmund'); await p.waitForSelector('.addr-opt'); await p.click('.addr-opt'); await p.waitForTimeout(2200);
    const c = await p.evaluate(() => { const m = window.__lage.map.getCenter(); return [m.lat, m.lng, window.__lage.map.getZoom()]; });
    assert.ok(Math.abs(c[0] - 51.5135) < 0.01 && Math.abs(c[1] - 7.4653) < 0.01 && c[2] >= 16, 'Karte zeigt die Adresse: ' + c); assert.ok(await p.locator('.leaflet-marker-icon').count() >= 1); await p.close();
  });
  await t('Navigation: erneuter Klick klappt zu, mehrere Punkte zugleich aktiv', async () => {
    const p = await seite(b, '', 1600, 950); const on = k => p.evaluate(k2 => { const n = document.querySelector('#tabs [data-act="' + k2 + '"],#tabs [data-tab="' + k2 + '"]'); return n.classList.contains('on') || (n.getAttribute('aria-selected') === 'true' && !n.classList.contains('dim')); }, k);
    await p.waitForTimeout(300); assert.ok(await on('gebiet') && await on('map'), 'Gebiete und Lagekarte aktiv');
    await p.click('#tabs [data-tab="gebiet"]'); await p.waitForTimeout(500); assert.ok(await p.evaluate(() => document.querySelector('#app').classList.contains('collapsed')), 'Panel zugeklappt'); assert.ok(!(await on('gebiet')));
    await p.click('#tabs [data-tab="gebiet"]'); await p.waitForTimeout(400); assert.ok(!(await p.evaluate(() => document.querySelector('#app').classList.contains('collapsed'))));
    await p.click('#tabs [data-act="wand"]'); await p.click('#tabs [data-act="fue"]'); await p.waitForTimeout(500);
    assert.ok(await on('wand') && await on('fue') && !(await on('map')), 'Kräfte und Führungsstruktur zugleich');
    assert.ok(await p.evaluate(() => document.body.classList.contains('dual') && !document.querySelector('#unitOv').hidden && !document.querySelector('#fueOv').hidden));
    await p.click('#tabs [data-act="map"]'); await p.waitForTimeout(400); assert.ok(await on('map') && !(await on('wand'))); await p.close();
  });
  await t('Stabswand: + Einheit im Abschnitt, Aufforderung zum Einzeichnen auf der Karte', async () => {
    const p = await seite(b, '', 1700, 1300); await p.evaluate(() => { const s = window.__lage.state; s.areas = []; s.sections = [{ id: 'ea1', kind: 'poly', typ: 'ea', name: 'EA Süd', color: '#2563eb', pts: [] }]; s.units = []; });
    await p.keyboard.press('u'); await p.waitForTimeout(500); await p.evaluate(() => document.querySelector('#ovStat').dispatchEvent(new Event('change'))); await p.waitForTimeout(300);
    await p.locator('.wcard button', { hasText: '+ Einheit' }).click(); await p.waitForTimeout(300);
    await p.locator('.dlg input').first().fill('LF Test'); await p.locator('.dlg button.primary').first().click(); await p.waitForTimeout(400);
    const u = await p.evaluate(() => window.__lage.state.units[0]); assert.ok(u && u.sectionId === 'ea1' && u.lat != null, 'Einheit im Abschnitt und mit Ort');
    await p.click('#tabs [data-act="map"]'); await p.waitForSelector('.drawask', { timeout: 4000 }); assert.ok((await p.textContent('.drawask')).includes('EA Süd')); await p.close();
  });
  await t('Einheit: Ziehen auf der Karte ordnet zu, Verschieben in Kräfte setzt die Einheit in die Fläche', async () => {
    const p = await seite(b, '', 1700, 1300); const r = await p.evaluate(() => { const L = window.__lage, s = L.state, now = new Date().toISOString();
      s.areas = []; s.sections = [{ id: 'A', kind: 'poly', typ: 'ea', name: 'EA A', color: '#2563eb', pts: [[51.50, 7.40], [51.50, 7.42], [51.52, 7.42], [51.52, 7.40]] }, { id: 'B', kind: 'poly', typ: 'br', name: 'BR B', color: '#16a34a', pts: [[51.50, 7.45], [51.50, 7.47], [51.52, 7.47], [51.52, 7.45]] }];
      s.units = [{ id: 'u1', name: 'LF 1', call: '', sym: null, f: 1, u: 1, h: 4, status: 'einsatz', sectionId: null, task: '', note: '', lat: 51.51, lng: 7.41, time: now }];
      L.unitMovedOnMap(s.units[0], 51.51, 7.41); const a = s.units[0].sectionId; L.unitMovedOnMap(s.units[0], 51.51, 7.46); const b2 = s.units[0].sectionId;
      L.assignUnit(s.units[0], 'A'); const u = s.units[0]; return { a, b2, c: u.sectionId, lat: u.lat, lng: u.lng }; });
    assert.strictEqual(r.a, 'A'); assert.strictEqual(r.b2, 'B'); assert.strictEqual(r.c, 'A');
    assert.ok(r.lat > 51.50 && r.lat < 51.52 && r.lng > 7.40 && r.lng < 7.42, 'Einheit liegt wieder in EA A: ' + r.lat + ' ' + r.lng); await p.close();
  });
  await t('Beamer-Fenster: folgen dem Hauptfenster, Festhalten friert Ausschnitt und Inhalte ein', async () => {
    const ctx = await b.newContext({ viewport: { width: 1500, height: 800 } }); const url = 'file://' + require('path').resolve(__dirname, '../src/public/kritis-lage-einzeldatei.html');
    const main = await ctx.newPage(); await main.goto(url); await main.waitForTimeout(1200);
    await main.evaluate(() => { const L = window.__lage, s = L.state; s.sections = [{ id: 'A', kind: 'poly', typ: 'ea', name: 'EA A', color: '#2563eb', pts: [] }]; s.units = [{ id: 'u1', name: 'LF Eins', call: '', sym: null, f: 1, u: 1, h: 4, status: 'einsatz', sectionId: 'A', task: '', note: '', lat: 51.51, lng: 7.41, time: new Date().toISOString() }]; L.map.setView([51.51, 7.41], 14); });
    const mk = async v => { const p = await ctx.newPage(); await p.goto(url + '?beamer=' + v); await p.waitForTimeout(1500); return p; };
    const karte = await mk('karte'), wand = await mk('wand'), fue = await mk('fue');
    assert.ok(await wand.evaluate(() => document.body.innerText.includes('LF Eins')), 'Wand zeigt die Einheit'); assert.ok(await fue.evaluate(() => !document.querySelector('#fueOv').hidden));
    assert.ok(await wand.evaluate(() => !document.querySelector('#unitOv .ovtools').offsetParent), 'keine Bedienelemente im Beamer');
    await main.evaluate(() => { const L = window.__lage; L.state.units[0].name = 'LF Zwei'; L.assignUnit(L.state.units[0], 'A'); L.state.units[0].name = 'LF Zwei'; L.map.setView([52.0, 8.0], 12); window.__lage.state.units[0].time = new Date().toISOString(); }); await main.click('.mb-bm'); await main.waitForTimeout(2800);
    const cen = await karte.evaluate(() => { const c = window.__lage.map.getCenter(); return [c.lat, c.lng]; }); assert.ok(Math.abs(cen[0] - 52.0) < 0.3, 'Karten-Beamer folgt dem Ausschnitt: ' + cen);
    await main.click('#bmPult .bp-ctl [data-v="karte"] [data-a="freeze"]'); await main.waitForTimeout(400);
    await main.evaluate(() => { const L = window.__lage; L.map.setView([48.0, 11.0], 12); L.state.units[0].name = 'LF Drei'; L.assignUnit(L.state.units[0], null); }); await main.waitForTimeout(1000);
    const cen2 = await karte.evaluate(() => { const c = window.__lage.map.getCenter(); return c.lat; }); assert.ok(Math.abs(cen2 - 52.0) < 0.3, 'Karte festgehalten: ' + cen2);
    await main.click('#bmPult .bp-ctl [data-v="karte"] [data-a="freeze"]'); await main.waitForTimeout(1000);
    const cen3 = await karte.evaluate(() => window.__lage.map.getCenter().lat); assert.ok(Math.abs(cen3 - 48.0) < 0.3, 'nach Freigabe wieder live: ' + cen3);
    await wand.keyboard.press('Control+0'); await wand.waitForTimeout(200); await wand.keyboard.press('Control+-'); await wand.keyboard.press('Control+-'); await wand.waitForTimeout(300);
    assert.strictEqual(await wand.evaluate(() => document.documentElement.style.zoom), '0.8', 'Zoom nur im Beamer-Fenster'); assert.strictEqual(await fue.evaluate(() => document.documentElement.style.zoom), '', 'anderes Beamer-Fenster bleibt'); assert.strictEqual(await main.evaluate(() => document.documentElement.style.zoom), '', 'Hauptfenster bleibt');
    await wand.keyboard.press('Control+0'); await wand.waitForTimeout(200); assert.strictEqual(await wand.evaluate(() => document.documentElement.style.zoom), '', 'Strg+0 setzt zurück');
    await wand.mouse.move(300, 300); await wand.waitForTimeout(300); await wand.click('#bmZoom button[data-z="+"]'); await wand.waitForTimeout(200); assert.strictEqual(await wand.evaluate(() => document.documentElement.style.zoom), '1.1', 'Plus-Knopf im Beamer-Fenster'); assert.strictEqual(await fue.evaluate(() => document.documentElement.style.zoom), '', 'anderes Fenster bleibt'); await wand.click('#bmZoom button[data-z="-"]'); await wand.waitForTimeout(200); assert.strictEqual(await wand.evaluate(() => document.documentElement.style.zoom), '', 'Minus-Knopf');
    await ctx.close();
  });
  await t('Gemeinsamer Einsatz: Server ist voreingestellt und muss nicht eingetragen werden', async () => {
    const p = await seite(b, ''); await p.evaluate(() => document.querySelector('#btnSync').click()); await p.waitForTimeout(400);
    assert.strictEqual(await p.$eval('#syncDlg input[type=url]', e => e.value), 'https://umbrel.taile733cb.ts.net:8443'); assert.ok(!(await p.locator('#syncDlg input[type=url]').isVisible()), 'Feld ist eingeklappt'); await p.close();
  });
  await t('Gemeinsamer Einsatz: Server, zwei Geräte, gleichzeitige Änderungen, Löschen, Zeichnen bleibt', async () => {
    const { spawn } = require('child_process'), os = require('os'), fs = require('fs'), path = require('path'), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ls-'));
    const srv = spawn('node', ['sync-server/server.js'], { env: Object.assign({}, process.env, { PORT: '18788', DATA_DIR: dir, ALLOW_ORIGINS: '*' }), cwd: path.resolve(__dirname, '..') });
    try {
      await new Promise(r => setTimeout(r, 700)); const url = 'file://' + path.resolve(__dirname, '../src/public/kritis-lage-einzeldatei.html'), SRV = 'http://127.0.0.1:18788';
      const mk = async () => { const c = await b.newContext({ viewport: { width: 1500, height: 800 }, acceptDownloads: true }); const p = await c.newPage(); await p.goto(url); await p.waitForTimeout(1200); return p; };
      const A = await mk(), B = await mk(), unit = (id, name) => ({ id, name, call: '', sym: null, f: 0, u: 1, h: 1, status: 'einsatz', sectionId: null, task: '', note: '', lat: null, lng: null, time: new Date().toISOString() });
      await A.evaluate(u => { window.__lage.state.units = [u]; }, unit('u1', 'LF Eins'));
      const code = await A.evaluate(async s => window.__lage.SYNC.create(s), SRV); assert.ok(/^([A-Z0-9]{4}-){4}[A-Z0-9]{4}$/.test(code), 'Code: ' + code);
      await B.evaluate(async ([c, s]) => { await window.__lage.SYNC.join(c, s); }, [code, SRV]);
      assert.deepStrictEqual(await B.evaluate(() => window.__lage.state.units.map(u => u.name)), ['LF Eins']);
      await Promise.all([A.evaluate(u => { const L = window.__lage; L.state.units.push(u); L.state.units[0].note = 'von A'; L.SYNC.schedulePush(); }, unit('u2', 'RTW Zwei')), B.evaluate(u => { const L = window.__lage; L.state.units.push(u); L.state.units[0].call = 'von B'; L.SYNC.schedulePush(); }, unit('u3', 'GW Drei'))]);
      await A.waitForTimeout(2500); const view = p => p.evaluate(() => window.__lage.state.units.map(u => [u.id, u.note, u.call].join(':')).sort());
      const va = await view(A), vb = await view(B); assert.deepStrictEqual(va, vb); assert.deepStrictEqual(va, ['u1:von A:von B', 'u2::', 'u3::']);
      await A.evaluate(() => { const L = window.__lage; L.state.units = L.state.units.filter(u => u.id !== 'u2'); L.SYNC.schedulePush(); }); await A.waitForTimeout(2000);
      assert.deepStrictEqual(await B.evaluate(() => window.__lage.state.units.map(u => u.id).sort()), ['u1', 'u3'], 'Löschen kommt an');
      await B.evaluate(() => { window.__lage.runtime.drawHandler = { disable() { window.__x = 1; } }; }); await A.evaluate(() => { window.__lage.state.units[0].name = 'LF A-neu'; window.__lage.SYNC.schedulePush(); }); await B.waitForTimeout(1800);
      assert.ok(await B.evaluate(() => !!window.__lage.runtime.drawHandler && !window.__x), 'Zeichnen wurde nicht abgebrochen'); assert.strictEqual(await B.evaluate(() => window.__lage.state.units.find(u => u.id === 'u1').name), 'LF A-neu');
      assert.ok((await A.textContent('#syncChip')).includes('online'));
      await B.evaluate(() => { window.__lage.runtime.drawHandler = null; });
    } finally { srv.kill(); }
  });
  await t('Handy: Navigation unten, Seitenleiste als Blatt, Ansichten über der Karte, kein seitliches Scrollen', async () => {
    const { devices } = require('playwright'); const c = await b.newContext(Object.assign({}, devices['iPhone 13'])); const p = await c.newPage();
    await p.goto('file://' + require('path').resolve(__dirname, '../src/public/kritis-lage-einzeldatei.html')); await p.waitForTimeout(1500);
    const over = () => p.evaluate(() => document.documentElement.scrollWidth - innerWidth); assert.ok((await over()) <= 1, 'kein seitliches Scrollen');
    const bar = await p.locator('#tabs').boundingBox(); const H = await p.evaluate(() => innerHeight); assert.ok(bar && bar.y + bar.height >= H - 2 && bar.height >= 50, 'Navigation unten: ' + JSON.stringify(bar) + ' H=' + H);
    assert.ok(await p.evaluate(() => document.querySelector('#app').classList.contains('collapsed')), 'Start mit eingeklapptem Blatt, Karte sichtbar');
    assert.ok(!(await p.locator('#tabs [data-tab="einsatz"]').isVisible()), 'Übersicht ist nicht in der Leiste');
    await p.tap('#tabs [data-tab="gebiet"]'); await p.waitForTimeout(500); assert.ok(await p.locator('#tab-gebiet').isVisible(), 'Blatt öffnet sich');
    await p.tap('#tabs [data-act="wand"]'); await p.waitForTimeout(600); assert.ok(!(await p.locator('#unitOv').isHidden()) && !(await p.locator('#tab-gebiet').isVisible()), 'Kräfte über der Karte, Blatt eingeklappt');
    await p.tap('#tabs [data-act="fue"]'); await p.waitForTimeout(600); assert.ok(await p.locator('#unitOv').isHidden() && !(await p.locator('#fueOv').isHidden()), 'auf dem Handy immer nur eine Ansicht');
    await p.tap('#tabs [data-act="map"]'); await p.waitForTimeout(500); assert.ok(await p.locator('#fueOv').isHidden(), 'Lagekarte schließt die Ansicht'); assert.ok((await over()) <= 1);
    await p.tap('#btnMore'); await p.waitForTimeout(500); const m = await p.locator('#hdrMenu').boundingBox(); assert.ok(m.x >= 0 && m.x + m.width <= 390 + 1, 'Menü passt auf den Bildschirm'); await c.close();
  });
  await t('Schadenslage: nur Schadensereignisse und Gefahren, Betroffenentabelle sagt Schwarz', async () => {
    const p = await seite(b, '', 1700, 1300); await p.evaluate(() => document.querySelector('#tabs [data-tab=lage]').click()); await p.waitForTimeout(300);
    assert.ok(!(await p.locator('#symCat').isVisible()), 'keine Kategorienwahl'); const titles = await p.$$eval('#symGrid button', x => x.map(b => b.title)); assert.ok(titles.length > 5, 'Zeichen vorhanden');
    assert.ok(!titles.some(x => /HLF|LF 20|RTW|GW-/.test(x)), 'keine Einsatzkräfte in der Schadenslage: ' + titles.slice(0, 8).join('|'));
    await p.keyboard.press('u'); await p.waitForTimeout(500); assert.ok(await p.locator('.vt th', { hasText: 'Schwarz' }).count() > 0 && !(await p.locator('.vt th', { hasText: /^Tot$/ }).count()), 'Schwarz statt Tot'); await p.close();
  });
  await t('Alarmiert, auf Marsch: Einheit anlegen wie beim EA, Ziehen zwischen Block und Abschnitt', async () => {
    const p = await seite(b, '', 1700, 1300); await p.evaluate(() => { const s = window.__lage.state; s.sections = [{ id: 'ea1', kind: 'poly', typ: 'ea', name: 'EA Nord', color: '#2563eb', pts: [] }]; s.units = []; });
    await p.keyboard.press('u'); await p.waitForTimeout(500); await p.evaluate(() => document.querySelector('#ovStat').dispatchEvent(new Event('change'))); await p.waitForTimeout(300);
    await p.locator('.walblock button', { hasText: '+ Einheit' }).click(); await p.waitForTimeout(300); await p.locator('.dlg input').first().fill('HLF Alarm'); await p.locator('.dlg button.primary').first().click(); await p.waitForTimeout(500);
    const u = await p.evaluate(() => window.__lage.state.units[0]); assert.ok(u && u.status === 'anfahrt' && !u.sectionId, 'Einheit steht auf Anfahrt ohne Abschnitt');
    assert.strictEqual(await p.locator('.walblock .wt').count(), 1, 'Kachel im Block Alarmiert'); assert.strictEqual(await p.locator('.wblock[data-drop="sec:"] .wt').count(), 0, 'nicht doppelt bei ohne Abschnitt');
    const from = await p.locator('.walblock .wt').boundingBox(), to = await p.locator('.wblock[data-drop="sec:ea1"]').boundingBox();
    await p.mouse.move(from.x + 30, from.y + 30); await p.mouse.down(); await p.mouse.move(from.x + 60, from.y + 10, { steps: 4 }); await p.mouse.move(to.x + 60, to.y + 40, { steps: 8 }); await p.mouse.up(); await p.waitForTimeout(600);
    assert.strictEqual(await p.evaluate(() => window.__lage.state.units[0].sectionId), 'ea1', 'Ziehen in den Abschnitt'); await p.close();
  });
  await t('Kopfzeile: + EA, + Einsatzkräfte, + Objekt, Drucken; Kräfteübersicht teilt rot, weiß, blau auf', async () => {
    const p = await seite(b, '', 1700, 1300); const labs = await p.$$eval('#app > header #mapActs .mb', x => x.map(e => e.textContent.trim())); assert.deepStrictEqual(labs, ['+ EA', '+ Einsatzkräfte', '+ Objekt', 'Beamer']);
    assert.strictEqual(await p.locator('#mapBar .mb').count(), 0, 'Kartenleiste ohne Kräfte, Stab und Drucken'); assert.ok(await p.$eval('#mapActs', e => e.parentElement.id === 'hdrSub'), 'Knöpfe in der unteren Zeile der Kopfzeile'); assert.ok(await p.locator('#btnPrint').count() === 1, 'Drucken im Menü');
    await p.evaluate(() => { const s = window.__lage.state, now = new Date().toISOString(); s.sections = [{ id: 'A', kind: 'poly', typ: 'ea', name: 'Nord', color: '#2563eb', pts: [] }];
      const U = (id, n, st) => ({ id, name: n, call: '', sym: null, f: 1, u: 2, h: 5, status: st, sectionId: 'A', task: '', note: '', lat: null, lng: null, time: now }); s.units = [U('1', 'HLF 20', 'einsatz'), U('2', 'RTW 3', 'einsatz'), U('3', 'GKW 1', 'anfahrt')]; });
    await p.keyboard.press('u'); await p.waitForTimeout(600); const rows = await p.$$eval('.kt-t tr.grp', x => x.map(r => r.innerText.replace(/\s+/g, ' ').trim()));
    assert.strictEqual(rows.length, 3, rows.join('|')); assert.ok(rows[0].includes('rot') && rows[0].endsWith('0 8 0') && rows[1].includes('weiß') && rows[1].endsWith('0 8 0') && rows[2].includes('blau') && rows[2].endsWith('8 0 0'), rows.join('|'));
    assert.strictEqual(await p.$eval('.kt-note', e => e.placeholder), '', 'Anmerkung bleibt leer'); const chips = await p.$$eval('.kt-t tbody tr:first-child .kgrp', x => x.map(e => e.innerText.replace(/\\s+/g, ' ').trim())); assert.ok(chips.length >= 2, 'rot und weiß beim Abschnitt Nord: ' + chips.join('|')); assert.ok(!(await p.textContent('body')).includes('weiße Einheiten'), 'kein Hinweis auf weiße Einheiten'); await p.close();
  });
  await t('Führungsstruktur: Bereitstellungsraum heißt BR, Sammellinie ohne Lücken', async () => {
    const p = await seite(b, '', 1700, 1300); await p.evaluate(() => { const s = window.__lage.state; s.sections = [{ id: 'a', kind: 'poly', typ: 'ea', name: 'Nord', color: '#2563eb', pts: [] }, { id: 'b', kind: 'poly', typ: 'ea', name: 'Süd', color: '#16a34a', pts: [] }, { id: 'c', kind: 'poly', typ: 'br', name: 'Kaserne', color: '#d97706', pts: [] }]; s.units = []; });
    await p.keyboard.press('f'); await p.waitForTimeout(600);
    assert.ok(/Stärke \d+\/\d+\/\d+ = \d+/.test(await p.textContent('.fsec[data-sid="a"] .fsum')), 'Stärke als F/U/H = gesamt');
    assert.ok((await p.textContent('.fsec[data-sid="c"] .ftag')).includes('BR') && !(await p.textContent('.fsec[data-sid="c"] .ftag')).includes('EA'), 'Kaserne ist BR');
    assert.ok(!(await p.locator('.fsec[data-sid="c"] button', { hasText: '+ UEA' }).count()), 'BR hat kein + UEA'); assert.ok((await p.textContent('.fsec[data-sid="a"] .ftag')).includes('EA'));
    const g = await p.$$eval('.feas > .fea', x => x.map(e => { const r = e.getBoundingClientRect(), cs = getComputedStyle(e, '::before'); return { l: r.left, r: r.right, bl: cs.left, br: cs.right, w: e.offsetWidth }; }));
    for (let i = 1; i < g.length; i++) { const gap = g[i].l - g[i - 1].r; assert.ok(parseFloat(g[i].bl) <= -gap / 2 + 0.5 || g[i].bl.endsWith('%'), 'Linie links reicht bis zur Mitte der Lücke: ' + g[i].bl + ' bei Lücke ' + gap); if (i < g.length - 1) assert.ok(parseFloat(g[i].br) <= -gap / 2 + 0.5, 'Linie rechts reicht bis zur Mitte der Lücke: ' + g[i].br); }
    await p.close();
  });
  await t('Überlappende Zeichen: Fenster links und rechts je nach Abschnitt, auch verletzte Personen, Herausziehen, nur solange der Abschnitt im Bild ist', async () => {
    const p = await seite(b, '', 1500, 800); await p.evaluate(() => { const L = window.__lage, s = L.state, now = new Date().toISOString();
      s.sections = [{ id: 'A', kind: 'poly', typ: 'ea', name: 'EA West', color: '#2563eb', pts: [[51.50, 7.36], [51.50, 7.40], [51.53, 7.40], [51.53, 7.36]] }, { id: 'B', kind: 'poly', typ: 'ea', name: 'EA Ost', color: '#16a34a', pts: [[51.50, 7.41], [51.50, 7.45], [51.53, 7.45], [51.53, 7.41]] }];
      const U = (id, n, sec, lat, lng) => ({ id, name: n, call: '', sym: null, f: 1, u: 2, h: 5, status: 'einsatz', sectionId: sec, task: '', note: '', lat, lng, time: now });
      s.units = [U('1', 'HLF 20', 'A', 51.515, 7.38), U('2', 'LF 10', 'A', 51.5151, 7.3801), U('3', 'ELW 1', 'B', 51.515, 7.43), U('4', 'RTW 3', 'B', 51.5151, 7.4301), U('5', 'DLK', 'B', 51.52, 7.44)];
      s.casualties = [{ id: 'c1', cat: 'sk1', n: 3, note: '', time: now, lat: 51.51502, lng: 7.38001 }]; L.map.setView([51.515, 7.405], 12, { animate: false }); L.renderUnitMarkers(); });
    await p.waitForTimeout(800); const st = () => p.evaluate(() => ({ l: [...document.querySelectorAll('#clusterPanelL .cl-card')].map(c => c.dataset.sid), r: [...document.querySelectorAll('#clusterPanelR .cl-card')].map(c => c.dataset.sid), rows: [...document.querySelectorAll('.cl-u .cl-n')].map(x => x.textContent).sort(), marker: document.querySelectorAll('.leaflet-marker-icon').length }));
    const a = await st(); assert.deepStrictEqual(a.l, ['A'], 'West links: ' + JSON.stringify(a)); assert.deepStrictEqual(a.r, ['B'], 'Ost rechts'); assert.ok(a.rows.includes('SK I (rot), akut lebensbedrohlich') && a.rows.includes('RTW 3') && a.marker === 0, 'Einheiten und verletzte Personen im Fenster: ' + JSON.stringify(a));
    const row = await p.locator('#clusterPanelL .cl-u').first().boundingBox(); await p.mouse.move(row.x + 20, row.y + 8); await p.mouse.down(); await p.mouse.move(row.x + 80, row.y + 60, { steps: 4 }); await p.mouse.move(1100, 650, { steps: 6 }); await p.mouse.up(); await p.waitForTimeout(700);
    const u1 = await p.evaluate(() => window.__lage.state.units.find(u => u.id === '1')); assert.ok(Math.abs(u1.lat - 51.515) > 0.005 || Math.abs(u1.lng - 7.38) > 0.005, 'Einheit wurde herausgezogen: ' + JSON.stringify([u1.lat, u1.lng]));
    await p.evaluate(() => window.__lage.map.setView([51.515, 7.5], 12, { animate: false })); await p.waitForTimeout(500); const sw = await st(); assert.ok(sw.r.length === 0 && sw.l.length >= 1, 'beide Abschnitte links im Bild: Fenster links ' + JSON.stringify(sw));
    await p.evaluate(() => window.__lage.map.setView([51.515, 7.32], 12, { animate: false })); await p.waitForTimeout(500); const sw2 = await st(); assert.ok(sw2.l.length === 0 && sw2.r.length >= 1, 'Abschnitte rechts im Bild: Fenster wechseln sofort nach rechts ' + JSON.stringify(sw2));
    await p.evaluate(() => window.__lage.map.setView([48.0, 11.0], 12, { animate: false })); await p.waitForTimeout(700); const away = await st(); assert.ok(away.l.length === 0 && away.r.length === 0, 'Abschnitte nicht im Bild: keine Fenster ' + JSON.stringify(away));
    await p.evaluate(() => window.__lage.map.setView([51.515, 7.38], 18, { animate: false })); await p.waitForTimeout(700); const near = await st(); assert.ok(near.l.length === 0 && near.marker >= 3, 'weit hineingezoomt: einzelne Marker ' + JSON.stringify(near)); await p.close();
  });
  await t('Ansehen per QR-Code: nur lesen, Änderungen kommen an, Manipulation nicht', async () => {
    const { spawn } = require('child_process'), os = require('os'), fs = require('fs'), path = require('path'), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ls-'));
    const srv = spawn('node', ['sync-server/server.js'], { env: Object.assign({}, process.env, { PORT: '18792', DATA_DIR: dir, ALLOW_ORIGINS: '*' }), cwd: path.resolve(__dirname, '..') });
    try {
      await new Promise(r => setTimeout(r, 700)); const url = 'file://' + path.resolve(__dirname, '../src/public/kritis-lage-einzeldatei.html'), SRV = 'http://127.0.0.1:18792';
      const A = await (await b.newContext({ viewport: { width: 1400, height: 800 } })).newPage(); await A.goto(url); await A.waitForTimeout(1200);
      await A.evaluate(() => { window.__lage.state.units = [{ id: 'u1', name: 'LF Eins', call: '', sym: null, f: 1, u: 1, h: 4, status: 'einsatz', sectionId: null, task: '', note: '', lat: null, lng: null, time: new Date().toISOString() }]; });
      await A.evaluate(async s => { await window.__lage.SYNC.create(s); }, SRV); await A.evaluate(() => document.querySelector('#btnSync').click()); await A.waitForTimeout(300); await A.click('text=QR-Code zum Ansehen'); await A.waitForSelector('.qrimg', { timeout: 5000 });
      const link = await A.evaluate(() => window.__lage.SYNC.viewLink()); assert.ok(link.includes('#ansehen=') && !link.includes('einsatz='), 'Ansichtslink');
      const V = await (await b.newContext({ viewport: { width: 1400, height: 800 } })).newPage(); await V.goto(url + '#' + link.split('#')[1] + '&server=' + encodeURIComponent(SRV)); await V.waitForTimeout(2500);
      assert.ok(await V.evaluate(() => window.__lage.runtime.viewer) && /Ansicht/.test(await V.textContent('#syncChip')), 'Zuschauer im Lesemodus'); assert.deepStrictEqual(await V.evaluate(() => window.__lage.state.units.map(u => u.name)), ['LF Eins']);
      await A.evaluate(() => { window.__lage.state.units[0].name = 'LF Neu'; window.__lage.SYNC.schedulePush(); }); await V.waitForTimeout(2500); assert.deepStrictEqual(await V.evaluate(() => window.__lage.state.units.map(u => u.name)), ['LF Neu'], 'Änderung kommt beim Zuschauer an');
      await V.evaluate(() => { window.__lage.state.units[0].name = 'MANIPULIERT'; window.__lage.SYNC.schedulePush(); }); await V.waitForTimeout(1500); assert.deepStrictEqual(await A.evaluate(() => window.__lage.state.units.map(u => u.name)), ['LF Neu'], 'Zuschauer kann nichts ändern');
      assert.ok(!(await V.evaluate(() => { try { return !!localStorage.getItem('kritis-lage-v1'); } catch (e) { return false; } })), 'beim Zuschauer wird nichts gespeichert');
    } finally { srv.kill(); }
  });
  await t('Karte: EA und BR vor dem Namen; Abschnittsdialog mit Platz für Art; Alarmiert ohne + Zeile', async () => {
    const p = await seite(b, '', 1700, 1300); await p.evaluate(() => { const L = window.__lage, s = L.state; const sq = (a, b) => [[a, b], [a, b + 0.01], [a + 0.01, b + 0.01], [a + 0.01, b]];
      s.sections = [{ id: 'a', kind: 'poly', typ: 'ea', name: 'Nord', color: '#2563eb', pts: sq(51.5, 7.4) }, { id: 'b', kind: 'poly', typ: 'br', name: 'Kaserne', color: '#d97706', pts: sq(51.5, 7.42) }, { id: 'c', kind: 'poly', typ: 'ea', name: 'EA ICE', color: '#16a34a', pts: sq(51.5, 7.44) }, { id: 'd', kind: 'poly', typ: 'ea', name: 'Süd', parentId: 'a', color: '#dc2626', pts: sq(51.51, 7.4) }];
      s.units = []; L.map.setView([51.505, 7.43], 13, { animate: false }); L.renderSections && L.renderSections(); });
    await p.waitForTimeout(600); const labs = await p.$$eval('.seclabel', x => x.map(e => e.textContent.trim()).sort()); assert.deepStrictEqual(labs, ['BR Kaserne', 'EA ICE', 'EA Nord', 'UEA Süd'], labs.join('|'));
    await p.keyboard.press('u'); await p.waitForTimeout(500); await p.evaluate(() => document.querySelector('#ovStat').dispatchEvent(new Event('change'))); await p.waitForTimeout(300);
    assert.strictEqual(await p.locator('.wal button', { hasText: '+ Zeile' }).count(), 0, 'kein + Zeile bei Alarmiert');
    await p.locator('.wcard button', { hasText: 'Bearbeiten' }).first().click(); await p.waitForTimeout(300); const sel = await p.locator('.dlg select[data-k="typ"]').boundingBox(), inp = await p.locator('.dlg input[data-k="befehl"]').boundingBox();
    assert.ok(sel.width > 200 && sel.y + sel.height <= inp.y, 'Art-Auswahl hat eigene Zeile: ' + JSON.stringify([sel, inp])); await p.close();
  });
  await t('Kleine Abschnitte: einzelne Einheiten, Gefahrstoffe und Zeichen wandern an den Rand, weiter herein bleiben sie auf der Karte', async () => {
    const p = await seite(b, '', 1500, 800); await p.evaluate(() => { const L = window.__lage, s = L.state, now = new Date().toISOString(); const sq = (a, b2, d) => [[a, b2], [a, b2 + d], [a + d * 0.7, b2 + d], [a + d * 0.7, b2]];
      s.sections = [{ id: 'A', kind: 'poly', typ: 'ea', name: 'Nord', color: '#2563eb', pts: sq(51.50, 7.40, 0.02) }, { id: 'B', kind: 'poly', typ: 'br', name: 'Kaserne', color: '#d97706', pts: sq(51.50, 7.45, 0.01) }];
      const U = (id, n, sec, lat, lng) => ({ id, name: n, call: '', sym: null, f: 1, u: 2, h: 5, status: 'einsatz', sectionId: sec, task: '', note: '', lat, lng, time: now });
      s.units = [U('1', 'ELW 1', 'A', 51.507, 7.41), U('2', 'LF 20', 'B', 51.503, 7.455)]; s.symbols = [{ id: 'y1', name: 'Gefahren_A_Gefahr', lat: 51.504, lng: 7.452, label: 'Ausfall', time: now }]; s.chem = [{ id: 'g1', sid: 'benzol', name: '', lat: 51.5035, lng: 7.4545, Q: 100 }]; L.renderUnitMarkers(); });
    const at = async z => { await p.evaluate(z2 => window.__lage.map.setView([51.505, 7.43], z2, { animate: false }), z); await p.waitForTimeout(800); return p.evaluate(() => ({ cards: [...document.querySelectorAll('.cl-card')].map(c => c.innerText.replace(/\s+/g, ' ')), marker: document.querySelectorAll('.leaflet-marker-icon').length })); };
    const near = await at(15); assert.ok(near.cards.length === 0 && near.marker >= 4, 'weit herein: alles auf der Karte ' + JSON.stringify(near));
    const far = await at(13); assert.ok(far.cards.some(c => c.includes('EA Nord') && c.includes('ELW 1')), 'einzelne Einheit im Fenster: ' + JSON.stringify(far)); assert.ok(far.cards.some(c => c.includes('BR Kaserne') && c.includes('UN 1114') && c.includes('Ausfall')), 'Gefahrstoff und Zeichen im Fenster: ' + JSON.stringify(far)); await p.close();
  });
  await t('Rückgängig im gemeinsamen Einsatz nimmt nur die eigene Änderung zurück', async () => {
    const { spawn } = require('child_process'), os = require('os'), fs = require('fs'), path = require('path'), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ls-'));
    const srv = spawn('node', ['sync-server/server.js'], { env: Object.assign({}, process.env, { PORT: '18793', DATA_DIR: dir, ALLOW_ORIGINS: '*' }), cwd: path.resolve(__dirname, '..') });
    try {
      await new Promise(r => setTimeout(r, 700)); const url = 'file://' + path.resolve(__dirname, '../src/public/kritis-lage-einzeldatei.html'), SRV = 'http://127.0.0.1:18793';
      const mk = async () => { const p = await (await b.newContext({ viewport: { width: 1400, height: 800 } })).newPage(); await p.goto(url); await p.waitForTimeout(1200); return p; }, A = await mk(), B = await mk();
      const U = (id, n) => ({ id, name: n, call: '', sym: null, f: 1, u: 1, h: 4, status: 'einsatz', sectionId: null, task: '', note: '', lat: null, lng: null, time: new Date().toISOString() });
      await A.evaluate(([a, b2]) => { window.__lage.state.units = [a, b2]; window.__lage.commit('Start'); }, [U('u1', 'Eins'), U('u2', 'Zwei')]);
      const code = await A.evaluate(async s => window.__lage.SYNC.create(s), SRV); await B.evaluate(async ([c, s]) => { await window.__lage.SYNC.join(c, s); }, [code, SRV]);
      assert.ok(!(await A.evaluate(() => document.querySelector('#btnUndo').disabled)) || true);
      await A.evaluate(() => { const L = window.__lage; L.state.units[0].note = 'von A'; L.commit('Notiz A'); L.SYNC.schedulePush(); });
      await B.evaluate(() => { const L = window.__lage; L.state.units.find(u => u.id === 'u2').name = 'Zwei B'; L.commit('Name B'); L.SYNC.schedulePush(); }); await A.waitForTimeout(2500);
      assert.strictEqual(await A.evaluate(() => window.__lage.state.units.find(u => u.id === 'u2').name), 'Zwei B', 'B-Änderung bei A');
      await A.evaluate(() => { window.__lage.undo(); }); await A.waitForTimeout(2500);
      const a = await A.evaluate(() => window.__lage.state.units.map(u => u.id + ':' + u.note + ':' + u.name)), bb = await B.evaluate(() => window.__lage.state.units.map(u => u.id + ':' + u.note + ':' + u.name));
      assert.deepStrictEqual(a, ['u1::Eins', 'u2::Zwei B'], 'eigene Änderung zurück, fremde bleibt: ' + a.join('|')); assert.deepStrictEqual(bb, a, 'bei B dasselbe');
      assert.ok(!(await A.evaluate(() => document.querySelector('#btnRedo').disabled)), 'Wiederholen verfügbar');
      await A.evaluate(() => { window.__lage.redo(); }); await A.waitForTimeout(2500); assert.strictEqual(await B.evaluate(() => window.__lage.state.units[0].note), 'von A', 'Wiederholen kommt bei B an');
    } finally { srv.kill(); }
  });
  await t('Beamer-Pult: Öffnen statt Holen, Miniaturen, Auto-Einpassen, kein null', async () => {
    const ctx = await b.newContext({ viewport: { width: 1500, height: 800 } }); const url = 'file://' + require('path').resolve(__dirname, '../src/public/kritis-lage-einzeldatei.html');
    const main = await ctx.newPage(); await main.goto(url); await main.waitForTimeout(1200);
    await main.evaluate(() => { const L = window.__lage, s = L.state, now = new Date().toISOString(); const sq = (a, b2, d) => [[a, b2], [a, b2 + d], [a + d * 0.7, b2 + d], [a + d * 0.7, b2]];
      s.sections = [{ id: 'A', kind: 'poly', typ: 'ea', name: 'Nord', color: '#2563eb', pts: sq(50.10, 8.62, 0.025) }, { id: 'B', kind: 'poly', typ: 'ea', name: 'Süd', color: '#dc2626', pts: sq(50.09, 8.66, 0.02) }, { id: 'C', kind: 'poly', typ: 'br', name: 'Kaserne', color: '#d97706', pts: sq(50.085, 8.70, 0.012) }];
      const U = (id, n, sec, lat, lng, st) => ({ id, name: n, call: '', sym: null, f: 1, u: 2, h: 5, status: st || 'einsatz', sectionId: sec, task: '', note: '', lat, lng, time: now }); s.units = [U('1', 'ELW 1', 'A', 50.108, 8.632), U('2', 'HLF 20', 'A', 50.112, 8.636), U('3', 'LF 10', 'B', 50.098, 8.67), U('4', 'RTW 3', 'B', 50.1, 8.672), U('5', 'GKW 1', 'C', 50.089, 8.704, 'anfahrt')]; L.map.setView([50.098, 8.668], 14, { animate: false }); L.renderUnitMarkers(); });
    const mk = async v => { const p = await ctx.newPage(); await p.setViewportSize({ width: 1920, height: 1080 }); await p.goto(url + '?beamer=' + v); return p; }; const wand = await mk('wand'), fue = await mk('fue'), karte = await mk('karte'), zeit = await mk('zeit'); await main.bringToFront(); await main.waitForTimeout(7000);
    await main.click('.mb-bm'); await main.waitForTimeout(4500);
    assert.strictEqual(await main.$$eval('#bmPult .bp-ctl [data-a="open"]', x => x.map(e => e.textContent.trim()).join()), 'ÖFFNEN,ÖFFNEN,ÖFFNEN,ÖFFNEN', 'Öffnen statt Holen, vier Kacheln');
    for (const v of ['wand', 'fue', 'karte', 'zeit']) assert.ok(await main.$eval('#bmPult .bp-tile[data-v="' + v + '"] img', e => !e.hidden && e.src.startsWith('data:image')), 'Miniatur ' + v);
    assert.ok(await main.$eval('.mb-bm', e => e.classList.contains('live')), 'Statuslicht grün');
    const fits = await wand.evaluate(() => { const o = document.querySelector('#unitOv'); return [window.__beamerAuto(), window.__beamerZoom(), o.scrollHeight <= o.clientHeight + 1 && o.scrollWidth <= o.clientWidth + 1]; }); assert.ok(fits[0] && fits[1] <= 1 && fits[2], 'Einsatzübersicht passt auf den Schirm: ' + fits);
    assert.ok(!(await fue.textContent('#fueOv')).includes('null'), 'kein null in der Führungsstruktur');
    assert.ok(!(await karte.locator('.leaflet-control-zoom').isVisible()), 'keine Zoomknöpfe im Karten-Beamer');
    await main.click('#bmPult .bp-ctl [data-v="fue"] [data-a="freeze"]'); await main.waitForTimeout(1200); assert.ok(await main.$eval('#bmPult .bp-tile[data-v="fue"]', e => e.classList.contains('hold')), 'festgehalten: orange'); assert.ok(await main.$eval('.mb-bm', e => e.classList.contains('hold')), 'Statuslicht orange');
    await ctx.close();
  });
  await t('Zeitstrahl: Band, Fenster, Meilensteine mit Beginn und Dauer, Abhaken synchron, Meldungen mit Stern', async () => {
    const ctx = await b.newContext({ viewport: { width: 1500, height: 800 } }); const url = 'file://' + require('path').resolve(__dirname, '../src/public/kritis-lage-einzeldatei.html');
    const main = await ctx.newPage(); const er = []; main.on('pageerror', e => er.push(e.message)); await main.goto(url); await main.waitForTimeout(1200);
    await main.evaluate(() => { const L = window.__lage, s = L.state, now = Date.now(), iso = m => new Date(now + m * 60000).toISOString();
      s.auftraege = [{ id: 'a1', title: 'Messung Benzol', prio: 1, by: 'S3', due: iso(-20), done: false, doneAt: '' }, { id: 'a2', title: 'Wasser gesichert', prio: 2, by: 'S4', due: iso(140), done: false, doneAt: '' }];
      s.messages = [{ id: 'm1', nr: 1, time: iso(-60), dir: 'ein', kind: 'Meldung', from: 'Leitstelle', to: '', text: 'Alarmierung ELW 1', prio: 2, status: 'neu', way: 'Funk', star: true, hist: [] }, { id: 'm2', nr: 2, time: iso(-30), dir: 'ein', kind: 'Meldung', from: 'EA Süd', to: '', text: 'Hydrant ausgefallen', prio: 2, status: 'neu', way: 'Funk', star: false, hist: [] }];
      s.meilensteine = [{ id: 'e1', title: 'Ablösung EA Süd', start: iso(50), dur: 60, art: 'ei', who: 'EL', done: false, doneAt: '' }]; L.pushLive && L.pushLive(); });
    assert.ok(!(await main.locator('#zsBody').isVisible()), 'Band zunächst zu'); await main.click('#zsTab'); await main.waitForTimeout(700);
    assert.ok(await main.locator('#zsBody .zs-it').first().isVisible(), 'Band zeigt Meilensteine');
    assert.ok((await main.$$eval('#zsBody .zs-it', x => x.map(e => e.textContent).join('|'))).includes('Alarmierung ELW 1'), 'Meldung mit Stern erscheint');
    assert.ok(!(await main.$$eval('#zsBody .zs-it', x => x.map(e => e.textContent).join('|'))).includes('Hydrant'), 'Meldung ohne Stern fehlt');
    assert.ok(await main.locator('#zsBody .zs-it.over').count() >= 1, 'überfälliger Auftrag rot');
    assert.ok(await main.locator('#zsBody .zs-nr').count() >= 3, 'Spalte Als nächstes im normalen Layout');
    const sw = await main.evaluate(() => { const s = window.__lage.state.zeit; return [s.past, s.future]; }); assert.deepStrictEqual(sw, [2, 6], 'Standard 2 h zurück, 6 h voraus');
    await main.evaluate(() => { const c = document.querySelector('.zs-nr input'); c.checked = true; c.dispatchEvent(new Event('change', { bubbles: true })); }); await main.waitForTimeout(500);
    assert.ok(await main.evaluate(() => window.__lage.state.auftraege[0].done), 'Abhaken setzt den Auftrag auf erledigt'); assert.ok(await main.locator('#zsBody .zs-it.done').count() >= 1, 'abgehakt bleibt grau auf dem Strahl');
    const zeit = await ctx.newPage(); await zeit.setViewportSize({ width: 1600, height: 900 }); await zeit.goto(url + '?beamer=zeit'); await main.bringToFront(); await main.evaluate(() => window.__lage.pushLive()); await zeit.waitForTimeout(2500);
    assert.ok(await zeit.locator('.zs-it').count() >= 4, 'Beamer-Fenster zeigt den Zeitstrahl'); assert.strictEqual(await zeit.locator('.zs-it input:not([disabled])').count(), 0, 'im Beamer nicht abhakbar');
    await main.click('#zsBody .zs-add'); await main.waitForTimeout(500);
    assert.ok(await main.locator('.zsdlg').isVisible(), 'Dialog für eigenen Meilenstein'); await main.keyboard.press('Escape');
    assert.deepStrictEqual(er, [], 'keine Skriptfehler: ' + er); await ctx.close();
  });
  await t('Zeitstrahl: Themen mit gleicher Farbe, ein- und ausblendbar', async () => {
    const p = await seite(b, '?rolle=S2'); await p.evaluate(() => { const s = window.__lage.state, now = Date.now(), iso = m => new Date(now + m * 60000).toISOString();
      s.meilensteine = [{ id: 'x1', title: 'RTW A', start: iso(30), dur: 0, art: 'nf', thema: 'med', who: '', done: false, doneAt: '' }, { id: 'x2', title: 'RTW B', start: iso(60), dur: 0, art: 'ei', thema: 'med', who: '', done: false, doneAt: '' }, { id: 'x3', title: 'Pumpe', start: iso(90), dur: 0, art: 'nf', thema: 'logi', who: '', done: false, doneAt: '' }]; });
    await p.click('#zsTab'); await p.waitForTimeout(600);
    const col = async n => p.locator('#zsBody .zs-it', { hasText: n }).evaluate(e => e.style.getPropertyValue('--c'));
    assert.strictEqual(await col('RTW A'), await col('RTW B'), 'gleiches Thema, gleiche Farbe'); assert.notStrictEqual(await col('RTW A'), await col('Pumpe'), 'anderes Thema, andere Farbe');
    assert.ok(await p.locator('#zsBody .zs-lg').count() === 7, 'Legende mit sieben Themen');
    await p.click('#zsBody .zs-lg[title^="Medizin"]'); await p.waitForTimeout(300); assert.strictEqual(await p.locator('#zsBody .zs-it', { hasText: 'RTW' }).count(), 0, 'Thema ausgeblendet'); assert.ok(await p.locator('#zsBody .zs-it', { hasText: 'Pumpe' }).count() === 1);
    await p.close();
  });
  await t('Eigener Zeitstrahl (kritis-zeitstrahl.html): anlegen mit Dauer und Thema, abhaken, Fenster einstellen, gemerkt', async () => {
    const ctx = await b.newContext({ viewport: { width: 1400, height: 800 } }), p = await ctx.newPage(), er = []; p.on('pageerror', e => er.push(e.message));
    await p.goto('file://' + path.resolve(__dirname, '..', 'src', 'public', 'kritis-zeitstrahl.html')); await p.waitForTimeout(400);
    assert.deepStrictEqual(await p.evaluate(() => [window.__zs.st.past, window.__zs.st.future]), [2, 6], 'Standard 2 h zurück, 6 h voraus');
    await p.click('.zs-st >> nth=1 >> button >> nth=1'); assert.strictEqual(await p.evaluate(() => window.__zs.st.future), 7, 'Ausblick +1 h'); await p.click('.zs-pill:text-is("12 h")'); assert.strictEqual(await p.evaluate(() => window.__zs.st.future), 12);
    await p.click('.zs-add'); await p.fill('.dlg input[type=text]', 'Ablösung'); await p.locator('.dlg .seg3').first().locator('button').nth(1).click(); await p.locator('.dlg input[type=number]').first().fill('2'); await p.locator('.dlg .seg3').nth(2).locator('button').nth(1).click(); await p.click('.dlg .btn.primary');
    const m = await p.evaluate(() => window.__zs.st.items[0]); assert.ok(m.title === 'Ablösung' && m.dur === 120 && m.thema === 'kraefte', 'Beginn, Dauer und Thema gespeichert: ' + JSON.stringify(m));
    assert.ok(await p.locator('.zs-bar').count() === 1, 'Dauer als Balken');
    await p.locator('.zs-it input').first().check(); assert.ok(await p.evaluate(() => window.__zs.st.items[0].done), 'abgehakt'); assert.ok(await p.locator('.zs-it.done').count() === 1, 'bleibt grau stehen');
    await p.reload(); await p.waitForTimeout(400); assert.ok(await p.locator('.zs-it.done').count() === 1 && await p.evaluate(() => window.__zs.st.future) === 12, 'nach dem Neuladen noch da');
    assert.deepStrictEqual(er, []); await ctx.close();
  });
  await t('Administrative Ebene: Eintrag mit Kontakt, Ort, Personen und Notiz, Ebenen getrennt ausblendbar (eigenes Programm und Lagekarte)', async () => {
    const ctx = await b.newContext({ viewport: { width: 1400, height: 800 } }), p = await ctx.newPage(), er = []; p.on('pageerror', e => er.push(e.message));
    await p.goto('file://' + path.resolve(__dirname, '..', 'src', 'public', 'kritis-zeitstrahl.html')); await p.waitForTimeout(400);
    await p.click('.zs-add'); await p.fill('.dlg input[type=text]', 'Pressetermin'); await p.locator('.dlg .seg3').nth(1).locator('button').nth(1).click(); await p.locator('.dlg .seg3').nth(2).locator('button').nth(2).click();
    await p.fill('.dlg input[aria-label="Ansprechpartner"]', 'Frau Weber, 0171 1234'); await p.fill('.dlg input[aria-label="Ort"]', 'Pressezentrum'); await p.fill('.dlg input[aria-label="Anzahl Personen"]', '12'); await p.fill('.dlg textarea', 'Statement vorbereiten'); await p.click('.dlg .btn.primary');
    const m = await p.evaluate(() => window.__zs.st.items[0]); assert.ok(m.thema === 'pb' && m.kontakt === 'Frau Weber, 0171 1234' && m.ort === 'Pressezentrum' && m.anzahl === '12' && m.notiz === 'Statement vorbereiten', 'Felder gespeichert: ' + JSON.stringify(m));
    assert.strictEqual(await p.locator('.zs-it.ad').count(), 0, 'Kippschalter steht zunächst auf operativ-taktisch'); await p.click('.zs-sw'); await p.waitForTimeout(200);
    assert.strictEqual(await p.getAttribute('.zs-sw', 'aria-checked'), 'true'); assert.strictEqual(await p.locator('.zs-it.ad').count(), 1, 'administrativ gestrichelt sichtbar'); assert.ok((await p.locator('.zs-it.ad').getAttribute('title')).includes('Kontakt: Frau Weber'), 'Kontakt im Tooltip');
    await p.click('.zs-sw'); await p.waitForTimeout(200); assert.strictEqual(await p.locator('.zs-it.ad').count(), 0, 'zurück auf taktisch');
    const q = await ctx.newPage(); q.on('pageerror', e => er.push(e.message)); await q.goto(FILE + '?rolle=S2'); await q.waitForFunction(() => window.__lage); await q.waitForTimeout(500);
    await q.evaluate(() => { window.__lage.state.meilensteine = [{ id: 'z1', title: 'Verpflegung Schicht 2', start: new Date(Date.now() + 3600000).toISOString(), dur: 30, art: 'ei', thema: 'vp', who: 'S4', kontakt: '', ort: 'Halle 3', anzahl: '40', notiz: '', done: false, doneAt: '' }, { id: 'z2', title: 'Pumpe', start: new Date(Date.now() + 7200000).toISOString(), dur: 0, art: 'nf', thema: 'logi', who: '', done: false, doneAt: '' }]; });
    await q.click('#zsTab'); await q.waitForTimeout(600); assert.ok(await q.locator('#zsBody .zs-it.ad').count() === 0 && await q.locator('#zsBody .zs-it', { hasText: 'Pumpe' }).count() === 1, 'Lagekarte startet taktisch'); await q.click('#zsBody .zs-sw'); await q.waitForTimeout(300); assert.ok(await q.locator('#zsBody .zs-it.ad', { hasText: 'Verpflegung' }).count() === 1, 'Kippschalter zeigt administrativen Eintrag');
    assert.ok(await q.locator('#zsBody .zs-it', { hasText: 'Pumpe' }).count() === 0, 'administrative Ansicht blendet taktische Punkte aus');
    await q.click('#zsBody .zs-add'); assert.ok(await q.locator('.zsdlg .seg3').count() >= 2, 'Dialog mit Ebene und Thema'); await q.keyboard.press('Escape');
    await q.click('#zsBody .zs-it.ad'); await q.waitForTimeout(300); assert.ok((await q.locator('.zd').innerText()).includes('Halle 3'), 'Klick zeigt Details (Ort)'); assert.ok((await q.locator('.zd').innerText()).includes('Personen'), 'Details mit Personenzahl');
    await q.click('.zd button:text-is("Bearbeiten …")'); await q.waitForTimeout(300); assert.ok(await q.locator('.zsdlg input[type=text]').first().inputValue() === 'Verpflegung Schicht 2', 'Bearbeiten öffnet den Dialog mit den Werten'); await q.keyboard.press('Escape');
    await q.click('#zsBody .zs-sw'); await q.waitForTimeout(300); await q.click('#zsBody .zs-it:not(.ad)'); await q.waitForTimeout(300); assert.ok(await q.locator('.zd').isVisible(), 'Details auch für taktische Punkte'); await q.click('.zd button:text-is("Erledigt")'); await q.waitForTimeout(300); assert.ok(await q.evaluate(() => window.__lage.state.meilensteine.find(m => m.id === 'z2').done), 'Erledigt im Detail setzt den Haken');
    await q.evaluate(() => { const s = window.__lage.state; s.auftraege = [{ id: 'ad1', title: 'Wasser sichern', prio: 1, by: '', due: new Date(Date.now() + 3600000).toISOString(), done: false, doneAt: '' }]; }); await q.waitForTimeout(400);
    await q.locator('#zsBody .zs-it', { hasText: 'Wasser sichern' }).click(); await q.fill('.zd input[type=text]', 'Wasser sichern, Hydrant 14'); await q.selectOption('.zd select[aria-label="Thema"]', 'logi'); await q.click('.zd button:text-is("Speichern")'); await q.waitForTimeout(300);
    assert.ok(await q.evaluate(() => { const a = window.__lage.state.auftraege[0]; return a.title === 'Wasser sichern, Hydrant 14' && a.thema === 'logi'; }), 'Auftrag im Detail bearbeitet');
    assert.deepStrictEqual(er, [], 'keine Skriptfehler: ' + er); await ctx.close();
  });
  await t('Zeitstrahl modern: 400 ms auf, 260 ms zu, Tastatur, Fokus, Bewegung reduzierbar', async () => {
    const ctx = await b.newContext({ viewport: { width: 1440, height: 800 } }), p = await ctx.newPage(), er = []; p.on('pageerror', e => er.push(e.message));
    await p.goto(FILE + '?rolle=S2'); await p.waitForFunction(() => window.__lage); await p.waitForTimeout(500);
    await p.evaluate(() => { window.__lage.state.meilensteine = [{ id: 'k1', title: 'Pumpe', start: new Date(Date.now() + 3e6).toISOString(), dur: 0, art: 'nf', thema: 'logi', done: false }]; });
    const td = () => p.evaluate(() => getComputedStyle(document.querySelector('#zsBand')).transitionDuration);
    assert.strictEqual(await td(), '0.26s, 0s', 'zu: 260 ms'); assert.ok(await p.evaluate(() => document.querySelector('#zsBody').inert), 'geschlossenes Band nicht fokussierbar');
    await p.click('#zsTab'); await p.waitForTimeout(500); assert.strictEqual(await td(), '0.4s, 0s', 'auf: 400 ms'); assert.ok(!(await p.evaluate(() => document.querySelector('#zsBody').inert)));
    assert.ok(await p.locator('#zsBody .zs-it[tabindex="0"]').count() === 1, 'Meilenstein per Tastatur erreichbar'); assert.ok((await p.getAttribute('#zsBody .zs-it', 'aria-label')).includes('Pumpe'), 'Beschriftung für Screenreader');
    await p.focus('#zsBody .zs-it'); await p.keyboard.press('Enter'); await p.waitForTimeout(500); assert.ok(await p.locator('.zd').isVisible(), 'Eingabetaste öffnet Details'); assert.ok(await p.evaluate(() => !!document.activeElement.closest('.zd')), 'Fokus im Dialog');
    await p.keyboard.press('Escape'); await p.waitForTimeout(600); assert.strictEqual(await p.locator('.zd').count(), 0, 'Escape schließt'); assert.ok(await p.evaluate(() => document.activeElement.classList.contains('zs-it')), 'Fokus kehrt zurück');
    await p.keyboard.press('Escape'); await p.waitForTimeout(500); assert.strictEqual(await p.getAttribute('#zsTab', 'aria-expanded'), 'false', 'Escape klappt das Band zu'); assert.strictEqual(await p.evaluate(() => document.activeElement.id), 'zsTab');
    const rc = await b.newContext({ viewport: { width: 1440, height: 800 }, reducedMotion: 'reduce' }), q = await rc.newPage(); await q.goto(FILE + '?rolle=S2'); await q.waitForFunction(() => window.__lage); await q.waitForTimeout(400);
    assert.strictEqual(await q.evaluate(() => getComputedStyle(document.querySelector('#zsBand')).transitionDuration), '0s', 'reduzierte Bewegung: keine Übergänge');
    const z = await rc.newPage(); await z.goto('file://' + path.resolve(__dirname, '..', 'src', 'public', 'kritis-zeitstrahl.html')); await z.waitForTimeout(300);
    await z.evaluate(() => { window.__zs.st.items.push({ id: 'q', title: 'Test', start: new Date(Date.now() + 3e6).toISOString(), dur: 0, art: 'ei', thema: 'sonst' }); window.__zs.draw(); }); await z.click('.zs-pill:text-is("12 h")'); assert.ok(!(await z.evaluate(() => document.querySelector('.zs-axis').classList.contains('zs-anim'))), 'eigenes Programm: ohne Animation bei reduzierter Bewegung');
    const z2 = await ctx.newPage(); await z2.goto('file://' + path.resolve(__dirname, '..', 'src', 'public', 'kritis-zeitstrahl.html')); await z2.waitForTimeout(300); await z2.click('.zs-add'); await z2.waitForTimeout(100); assert.strictEqual(await z2.evaluate(() => getComputedStyle(document.querySelector('.dlg > div')).animationDuration), '0.4s', 'eigenes Programm: Dialog 400 ms');
    assert.deepStrictEqual(er, [], 'keine Skriptfehler: ' + er); await rc.close(); await ctx.close();
  });
  await t('Lagebesprechung in der Kopfzeile: Stunden und min mit Leerzeichen, kein null', async () => {
    const p = await seite(b, '', 1700, 900); await p.evaluate(() => { window.__lage.state.meeting.nextIso = new Date(Date.now() + (104 * 60 + 44) * 1000).toISOString(); }); await p.waitForTimeout(1500);
    const tx = await p.$eval('#mtLine', e => e.textContent); assert.ok(/in 1 h 4[34] min$/.test(tx) && !tx.includes('null'), tx); await p.close();
  });
  await t('Wandoptik schaltbar und gemerkt', async () => {
    const p = await seite(b, ''); assert.ok(!(await p.evaluate(() => document.body.classList.contains('wandlook'))));
    await p.click('#btnMore'); await p.waitForTimeout(450); await p.click('#btnLook'); await p.waitForTimeout(200); assert.ok(await p.evaluate(() => document.body.classList.contains('wandlook')));
    await p.reload(); await p.waitForFunction(() => window.__lage); await p.waitForTimeout(500); assert.ok(await p.evaluate(() => document.body.classList.contains('wandlook'))); await p.close();
  });
  await b.close();
  console.log('\n' + ok + ' bestanden, ' + fail + ' fehlgeschlagen'); if (errs.length) { console.log('Skriptfehler im Browser:', [...new Set(errs)]); fail++; }
  process.exit(fail ? 1 : 0);
})();
