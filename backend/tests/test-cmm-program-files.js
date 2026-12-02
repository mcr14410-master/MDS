/**
 * Tests für cmmProgramFiles (Messprogramme: Dateien einordnen, Revision planen)
 * Ausführen: node backend/tests/test-cmm-program-files.js
 */
const assert = require('node:assert/strict');
const {
  decodeOriginalName, classifyFile, hasCustomMiniRoutines, templateBaseName, planRevision,
  roleLabel, windowsSafeName, localDirFor, deviceLocation, zipEntryName,
} = require('../src/services/cmmProgramFiles');

let passed = 0;
function test(name, fn) {
  try {
    fn();
    passed++;
    console.log(`  ✓ ${name}`);
  } catch (err) {
    console.error(`  ✗ ${name}`);
    console.error(err);
    process.exitCode = 1;
  }
}

// Upload-Bereich wie im Formular: Excel-Vorlage im eigenen Bereich, sonst Messprogramm
const f = (name, area = /\.(xls[xm]|layout\.xml)$/i.test(name) ? 'template' : 'program') =>
  ({ name, hash: 'h-' + name, ...classifyFile(name, area) });
const cal = (name) => f(name, 'calibration');
const GROUP = [
  f('TEIL-0001_OP30.prg'),
  f('TEIL-0001_OP30.cad'),
  f('TEIL-0001_OP30_Pruefzeichnung.pdf'),
  f('KD00000_TEIL-0001_C.xlsx'),
  f('KD00000_TEIL-0001_C.layout.xml'),
];

// --- Einordnung ---

test('Rollen und Zielordner nach Endung, ohne Groß-/Kleinschreibung', () => {
  assert.deepEqual(classifyFile('A.PRG'), { kind: 'file', role: 'main', target: 'program_dir' });
  assert.equal(classifyFile('a.CAD').role, 'cad');
  assert.equal(classifyFile('a.pdf').role, 'drawing');
  assert.deepEqual(classifyFile('a.xlsx', 'template'), { kind: 'file', role: 'report_xlsx', target: 'template_dir' });
  assert.deepEqual(classifyFile('a.Layout.XML', 'template'), { kind: 'file', role: 'report_layout', target: 'template_dir' });
});

test('Upload-Bereiche: jeder mit eigenem Filter', () => {
  // Messprogramm-Bereich: Excel-Vorlage gehört in ihren Bereich
  assert.equal(classifyFile('a.xlsx').kind, 'ignored');
  assert.ok(classifyFile('a.layout.xml').reason.includes('Excel-Protokoll'));
  // Vorlagen-Bereich: nur .xlsx + .layout.xml
  assert.equal(classifyFile('a.prg', 'template').kind, 'ignored');
  assert.equal(classifyFile('a.MiniRoutines.xml', 'template').kind, 'ignored');
  assert.equal(classifyFile('a.docx', 'template').kind, 'unknown');
  // Kalibrier-Bereich: nur die .prg, PDF = Kalibrierprotokoll
  assert.deepEqual(classifyFile('KAL.PRG', 'calibration'), { kind: 'file', role: 'calibration', target: 'program_dir' });
  assert.ok(classifyFile('KAL_Protokoll.pdf', 'calibration').reason.startsWith('Kalibrierprotokoll'));
  assert.equal(classifyFile('KAL.cad', 'calibration').kind, 'ignored');
  assert.equal(classifyFile('KAL.MiniRoutines.xml', 'calibration').kind, 'ignored');
  assert.equal(classifyFile('KAL.PRG~', 'calibration').kind, 'sidecar');
});

test('PC-DMIS-Nebendateien, Wiederherstellung und Unbekanntes', () => {
  assert.equal(classifyFile('A.PRG~').kind, 'sidecar');
  assert.equal(classifyFile('A.PRG^').kind, 'sidecar');
  assert.equal(classifyFile('A.prg.corrupt').kind, 'corrupt');
  assert.equal(classifyFile('A.MiniRoutines.xml').kind, 'miniroutines');
  assert.equal(classifyFile('A.xml').kind, 'unknown');
  assert.equal(classifyFile('A.docx').kind, 'unknown');
  assert.equal(classifyFile('A.stp').kind, 'cad_import');
  assert.equal(classifyFile('A.STEP').kind, 'cad_import');
});

test('MiniRoutines.xml: nur Standard-Inhalt = Nebendatei', () => {
  const standard = '<FeatureBasedMeasurement><EntireRoutine Time="00:12:44" /><DefaultMiniRoutines></DefaultMiniRoutines><MarkSets /></FeatureBasedMeasurement>';
  const own = '<FeatureBasedMeasurement><MiniRoutine ID="MiniRoutine1" UID="1"><Dimension ID="PM1" /></MiniRoutine><MarkSets /></FeatureBasedMeasurement>';
  const marks = '<FeatureBasedMeasurement><MarkSets><MarkSet ID="x" /></MarkSets></FeatureBasedMeasurement>';
  const emptyMarks = '<FeatureBasedMeasurement><MarkSets>\n  </MarkSets></FeatureBasedMeasurement>';
  assert.equal(hasCustomMiniRoutines(standard), false);
  assert.equal(hasCustomMiniRoutines(emptyMarks), false);
  assert.equal(hasCustomMiniRoutines(own), true);
  assert.equal(hasCustomMiniRoutines(marks), true);
});

test('Vorlagen-Basisname und Dateinamen-Kodierung', () => {
  assert.equal(templateBaseName('KD00000_TEIL-0001_C.layout.xml'), 'KD00000_TEIL-0001_C');
  assert.equal(templateBaseName('KD00000_TEIL-0001_C.xlsx'), 'KD00000_TEIL-0001_C');
  assert.equal(templateBaseName('x.prg'), null);
  assert.equal(decodeOriginalName(Buffer.from('Prüfzeichnung.pdf').toString('latin1')), 'Prüfzeichnung.pdf');
  assert.equal(decodeOriginalName('Pruefzeichnung.pdf'), 'Pruefzeichnung.pdf');
  assert.equal(decodeOriginalName('Prüf.pdf'), 'Prüf.pdf'); // schon korrekt (kein gültiges UTF-8 als latin1)
});

// --- Neues Programm ---

test('Neues Programm: komplette Gruppe ok, Vorlagenname ermittelt', () => {
  const plan = planRevision({ uploaded: GROUP, previous: null });
  assert.deepEqual(plan.errors, []);
  assert.equal(plan.files.length, 5);
  assert.ok(plan.files.every(x => x.status === 'new'));
  assert.equal(plan.templateName, 'KD00000_TEIL-0001_C');
});

test('Neues Programm ohne .prg wird abgelehnt', () => {
  const plan = planRevision({ uploaded: GROUP.slice(1), previous: null });
  assert.ok(plan.errors.includes('Messprogramm (.prg) fehlt'));
});

test('Excel-Vorlage nur mit .layout.xml und gleichem Namen', () => {
  let plan = planRevision({ uploaded: GROUP.slice(0, 4), previous: null });
  assert.ok(plan.errors.some(e => e.startsWith('Excel-Vorlage unvollständig')));
  plan = planRevision({ uploaded: [...GROUP.slice(0, 4), f('ANDERS.layout.xml')], previous: null });
  assert.ok(plan.errors.some(e => e.includes('nicht denselben Namen')));
});

test('excel_report=true ohne Vorlage abgelehnt, ohne Schalter ok', () => {
  assert.ok(planRevision({ uploaded: GROUP.slice(0, 3), previous: null, excelReport: true })
    .errors.some(e => e.startsWith('Excel-Protokoll eingeschaltet')));
  assert.deepEqual(planRevision({ uploaded: GROUP.slice(0, 3), previous: null }).errors, []);
});

test('Doppelte Dateien und zwei .prg abgelehnt', () => {
  let plan = planRevision({ uploaded: [GROUP[0], f('teil-0001_op30.PRG')], previous: null });
  assert.ok(plan.errors.some(e => e.startsWith('Datei doppelt')));
  plan = planRevision({ uploaded: [GROUP[0], f('ZWEI.prg')], previous: null });
  assert.ok(plan.errors.some(e => e.includes('Messprogramm (.prg)')));
});

test('CAD mit anderem Namen als .prg → Warnung, kein Fehler', () => {
  const plan = planRevision({ uploaded: [GROUP[0], f('ANDERS.cad')], previous: null });
  assert.deepEqual(plan.errors, []);
  assert.equal(plan.warnings.length, 1);
});

// --- Neue Revision ---

test('Ganzer Ordner hochgeladen, nur .prg geändert → erkannt', () => {
  const uploaded = GROUP.map(x => x.role === 'main' ? { ...x, hash: 'neu' } : x);
  const plan = planRevision({ uploaded, previous: GROUP });
  assert.deepEqual(plan.errors, []);
  const byName = Object.fromEntries(plan.files.map(x => [x.name, x.status]));
  assert.equal(byName['TEIL-0001_OP30.prg'], 'changed');
  assert.equal(byName['TEIL-0001_OP30.cad'], 'unchanged');
  assert.equal(plan.files.length, 5);
});

test('Nur geänderte Datei hochgeladen → Rest übernommen', () => {
  const plan = planRevision({ uploaded: [{ ...GROUP[0], hash: 'neu' }], previous: GROUP });
  assert.deepEqual(plan.errors, []);
  assert.equal(plan.files.filter(x => x.status === 'carried').length, 4);
  assert.equal(plan.files.find(x => x.role === 'main').status, 'changed');
});

test('Nichts geändert → abgelehnt', () => {
  assert.ok(planRevision({ uploaded: GROUP, previous: GROUP }).errors.includes('Keine Änderung gegenüber der Vorversion'));
  assert.ok(planRevision({ uploaded: [], previous: GROUP }).errors.includes('Keine Änderung gegenüber der Vorversion'));
});

test('Neue .prg mit anderem Namen ersetzt die alte', () => {
  const plan = planRevision({ uploaded: [f('TEIL-0001_OP30_NEU.prg')], previous: GROUP });
  assert.deepEqual(plan.errors, []);
  assert.equal(plan.files.filter(x => x.role === 'main').length, 1);
  assert.equal(plan.removed[0].name, 'TEIL-0001_OP30.prg');
  assert.equal(plan.warnings.length, 1); // .cad heißt jetzt anders
});

test('Neue Vorlage (neuer Index) ersetzt das alte Paar', () => {
  const plan = planRevision({
    uploaded: [f('KD00000_TEIL-0001_D.xlsx'), f('KD00000_TEIL-0001_D.layout.xml')],
    previous: GROUP,
  });
  assert.deepEqual(plan.errors, []);
  assert.equal(plan.templateName, 'KD00000_TEIL-0001_D');
  assert.equal(plan.removed.length, 2);
});

test('Nur .xlsx mit neuem Namen → altes Layout passt nicht mehr', () => {
  const plan = planRevision({ uploaded: [f('KD00000_TEIL-0001_D.xlsx')], previous: GROUP });
  assert.ok(plan.errors.some(e => e.includes('nicht denselben Namen')));
});

test('Entfernen: Zeichnung ja, .prg und .cad nein, Vorlage nur über excel_report=false', () => {
  let plan = planRevision({ uploaded: [], previous: GROUP, remove: ['teil-0001_op30_pruefzeichnung.PDF'] });
  assert.deepEqual(plan.errors, []);
  assert.equal(plan.files.length, 4);
  plan = planRevision({ uploaded: [], previous: GROUP, remove: ['TEIL-0001_OP30.prg'] });
  assert.ok(plan.errors.some(e => e.includes('nicht entfernt')));
  plan = planRevision({ uploaded: [], previous: GROUP, remove: ['TEIL-0001_OP30.cad'] });
  assert.ok(plan.errors.some(e => e.startsWith('Die CAD-Datei (.cad) kann nicht entfernt')));
  plan = planRevision({ uploaded: [], previous: GROUP, remove: ['KD00000_TEIL-0001_C.xlsx'] });
  assert.ok(plan.errors.some(e => e.includes('excel_report=false')));
  plan = planRevision({ uploaded: [], previous: GROUP, remove: ['gibtsnicht.pdf'] });
  assert.ok(plan.errors.some(e => e.includes('nicht in der Vorversion')));
});

test('excel_report=false entfernt beide Vorlagendateien', () => {
  const plan = planRevision({ uploaded: [], previous: GROUP, excelReport: false });
  assert.deepEqual(plan.errors, []);
  assert.equal(plan.removed.length, 2);
  assert.equal(plan.templateName, null);
  assert.ok(planRevision({ uploaded: [GROUP[3]], previous: GROUP, excelReport: false })
    .errors.some(e => e.includes('ausgeschaltet')));
});

// --- Kalibrierprogramm ---

const CAL = cal('TEIL-0001_OP30_KAL.prg');

test('Neues Programm mit Kalibrierprogramm', () => {
  const plan = planRevision({ uploaded: [...GROUP, CAL], previous: null, calibration: true });
  assert.deepEqual(plan.errors, []);
  assert.equal(plan.files.length, 6);
  assert.equal(plan.files.filter(x => x.role === 'main').length, 1);
  assert.equal(plan.files.find(x => x.role === 'calibration').name, 'TEIL-0001_OP30_KAL.prg');
});

test('calibration=true ohne .prg abgelehnt, zwei Kalibrierprogramme abgelehnt', () => {
  assert.ok(planRevision({ uploaded: GROUP, previous: null, calibration: true })
    .errors.some(e => e.startsWith('Kalibrierprogramm eingeschaltet')));
  assert.ok(planRevision({ uploaded: [...GROUP, CAL, cal('ZWEI.prg')], previous: null })
    .errors.some(e => e.includes('Kalibrierprogramm (.prg)')));
});

test('Kalibrierprogramm darf nicht wie das Messprogramm heißen', () => {
  const same = cal('TEIL-0001_OP30.prg');
  let plan = planRevision({ uploaded: [GROUP[0], same], previous: null });
  assert.ok(plan.errors.some(e => e.startsWith('Datei doppelt')));
  // Neue Version: gleichnamige Kalibrierung ersetzt nicht das übernommene Messprogramm
  plan = planRevision({ uploaded: [same], previous: GROUP });
  assert.ok(plan.errors.some(e => e.includes('muss anders heißen')));
  assert.equal(plan.files.find(x => x.role === 'main').status, 'carried');
});

test('Neue Version: Kalibrierung wird übernommen, geändert oder ersetzt', () => {
  const prev = [...GROUP, CAL];
  let plan = planRevision({ uploaded: [{ ...GROUP[0], hash: 'neu' }], previous: prev });
  assert.deepEqual(plan.errors, []);
  assert.equal(plan.files.find(x => x.role === 'calibration').status, 'carried');
  plan = planRevision({ uploaded: [{ ...CAL, hash: 'neu' }], previous: prev, calibration: true });
  assert.deepEqual(plan.errors, []);
  assert.equal(plan.files.find(x => x.role === 'calibration').status, 'changed');
  plan = planRevision({ uploaded: [cal('TEIL-0001_OP30_KAL2.prg')], previous: prev });
  assert.deepEqual(plan.errors, []);
  assert.equal(plan.removed[0].name, 'TEIL-0001_OP30_KAL.prg');
  assert.equal(plan.files.filter(x => x.role === 'calibration').length, 1);
});

test('Kalibrierung nur über calibration=false entfernen', () => {
  const prev = [...GROUP, CAL];
  let plan = planRevision({ uploaded: [], previous: prev, remove: ['TEIL-0001_OP30_KAL.prg'] });
  assert.ok(plan.errors.some(e => e.includes('calibration=false')));
  plan = planRevision({ uploaded: [], previous: prev, calibration: false });
  assert.deepEqual(plan.errors, []);
  assert.equal(plan.removed[0].reason, 'ohne Kalibrierprogramm');
  assert.equal(plan.files.length, 5);
  assert.ok(planRevision({ uploaded: [CAL], previous: GROUP, calibration: false })
    .errors.some(e => e.includes('ausgeschaltet')));
  // Ohne Kalibrierung in der Vorversion ändert calibration=false nichts
  assert.ok(planRevision({ uploaded: [], previous: GROUP, calibration: false })
    .errors.includes('Keine Änderung gegenüber der Vorversion'));
});

// --- Ablage am Gerät und im ZIP (Spec MESSPROGRAMME_AGENT_SPEC.md 5.3) ---

test('Ordnername: Windows-verbotene Zeichen und Rand', () => {
  assert.equal(windowsSafeName('TEIL-0001'), 'TEIL-0001');
  assert.equal(windowsSafeName('A/B:C*D?"<>|'), 'A_B_C_D_____');
  assert.equal(windowsSafeName('  Teil. . '), 'Teil');
  assert.equal(windowsSafeName('Prüfteil Ä'), 'Prüfteil Ä');
  assert.equal(windowsSafeName('..'), '_');
  assert.equal(windowsSafeName(''), '_');
  assert.equal(windowsSafeName(null), '_');
  assert.equal(windowsSafeName('x'.repeat(100)).length, 80);
});

test('Ordnername: reservierte Windows-Namen', () => {
  assert.equal(windowsSafeName('CON'), 'CON_');
  assert.equal(windowsSafeName('nul'), 'nul_');
  assert.equal(windowsSafeName('COM1'), 'COM1_');
  assert.equal(windowsSafeName('con.5'), 'con_.5');
  assert.equal(windowsSafeName('CONSOLE'), 'CONSOLE');
});

test('Programmordner: Teilenummer\\Programmnummer, ohne Teil eigener Ordner', () => {
  assert.equal(localDirFor('TEIL-0001', 'KD00000-00004-M1'), 'TEIL-0001\\KD00000-00004-M1');
  assert.equal(localDirFor(null, 'OP30-001'), '_ohne-Teil\\OP30-001');
  assert.equal(localDirFor('A/B', 'X:1'), 'A_B\\X_1');
});

test('Gerät und ZIP: gleiche Struktur, Kalibrierung im Unterordner, Vorlage im Vorlagenverzeichnis', () => {
  const dir = 'TEIL-0001\\KD00000-00004-M1';
  const main = { role: 'main', target: 'program_dir', filename: 'KD00000-00004-M1.prg' };
  const cad = { role: 'cad', target: 'program_dir', filename: 'KD00000-00004-M1.cad' };
  const kal = { role: 'calibration', target: 'program_dir', filename: 'KD00000-00004-M1_KAL.prg' };
  const xlsx = { role: 'report_xlsx', target: 'template_dir', filename: 'KD00000-00004-M1.xlsx' };
  assert.deepEqual(deviceLocation(main, dir), { target: 'program_dir', rel_path: `${dir}\\KD00000-00004-M1.prg` });
  assert.deepEqual(deviceLocation(cad, dir), { target: 'program_dir', rel_path: `${dir}\\KD00000-00004-M1.cad` });
  assert.deepEqual(deviceLocation(kal, dir), { target: 'program_dir', rel_path: `${dir}\\Kalibrierung\\KD00000-00004-M1_KAL.prg` });
  assert.deepEqual(deviceLocation(xlsx, dir), { target: 'template_dir', rel_path: 'KD00000-00004-M1.xlsx' });
  assert.equal(zipEntryName(main), 'KD00000-00004-M1.prg');
  assert.equal(zipEntryName(kal), 'Kalibrierung/KD00000-00004-M1_KAL.prg');
  assert.equal(zipEntryName(xlsx), 'PC-DMIS-Vorlagen/KD00000-00004-M1.xlsx');
});

// --- .p2x und „nicht übernehmen“ ---

test('.p2x (alter Excel-Export) ist Begleitdatei im Programmordner', () => {
  assert.deepEqual(classifyFile('TEIL-0001_OP30.P2X'), { kind: 'file', role: 'other', target: 'program_dir' });
  assert.equal(classifyFile('a.p2x', 'template').kind, 'ignored');
  assert.equal(classifyFile('a.p2x', 'calibration').kind, 'ignored');
  assert.equal(roleLabel('other', 'TEIL-0001_OP30.P2X'), 'Excel-Export-Einstellung (.p2x)');
  assert.equal(roleLabel('other', 'TEIL-0001_OP30.MiniRoutines.xml'), 'Mini-Routinen (.MiniRoutines.xml)');
  const plan = planRevision({ uploaded: [...GROUP, f('TEIL-0001_OP30.P2X')], previous: null });
  assert.deepEqual(plan.errors, []);
  assert.ok(plan.files.some(x => x.name === 'TEIL-0001_OP30.P2X' && x.role === 'other'));
});

test('Neues Programm: Begleitdateien „nicht übernehmen“', () => {
  const plan = planRevision({
    uploaded: [...GROUP, f('TEIL-0001_OP30.P2X')],
    previous: null,
    remove: ['teil-0001_op30.p2x', 'TEIL-0001_OP30_Pruefzeichnung.pdf'],
  });
  assert.deepEqual(plan.errors, []);
  assert.deepEqual(plan.files.map(x => x.name).sort(), ['KD00000_TEIL-0001_C.layout.xml', 'KD00000_TEIL-0001_C.xlsx', 'TEIL-0001_OP30.cad', 'TEIL-0001_OP30.prg']);
  assert.deepEqual(plan.removed.map(x => [x.name, x.reason]).sort(), [
    ['TEIL-0001_OP30.P2X', 'nicht übernommen'], ['TEIL-0001_OP30_Pruefzeichnung.pdf', 'nicht übernommen'],
  ]);
});

test('.prg, .cad und Vorlage lassen sich nicht weglassen', () => {
  const plan = planRevision({ uploaded: GROUP, previous: null, remove: ['TEIL-0001_OP30.cad'] });
  assert.ok(plan.errors.some(e => e.includes('kann nicht weggelassen werden')));
});

test('Neue Version: hochgeladene .p2x weglassen, die der Vorversion entfällt mit (eine Zeile)', () => {
  const prev = [...GROUP, f('TEIL-0001_OP30.P2X')].map(x => ({ ...x }));
  const plan = planRevision({
    uploaded: [{ ...f('TEIL-0001_OP30.prg'), hash: 'neu' }, f('TEIL-0001_OP30.P2X')],
    previous: prev,
    remove: ['TEIL-0001_OP30.P2X'],
  });
  assert.deepEqual(plan.errors, []);
  assert.ok(!plan.files.some(x => x.name === 'TEIL-0001_OP30.P2X'));
  const rows = plan.removed.filter(x => x.name === 'TEIL-0001_OP30.P2X');
  assert.equal(rows.length, 1);
  assert.equal(rows[0].reason, 'nicht übernommen');
});

test('Neue Version: nur eine neue Begleitdatei weggelassen = keine Änderung', () => {
  const plan = planRevision({ uploaded: [f('NEU.P2X')], previous: GROUP.map(x => ({ ...x })), remove: ['NEU.P2X'] });
  assert.ok(plan.errors.includes('Keine Änderung gegenüber der Vorversion'));
});

test('Neue Version: übernommene .p2x entfernen wie andere Begleitdateien', () => {
  const prev = [...GROUP, f('TEIL-0001_OP30.P2X')].map(x => ({ ...x }));
  const plan = planRevision({ uploaded: [], previous: prev, remove: ['TEIL-0001_OP30.P2X'] });
  assert.deepEqual(plan.errors, []);
  assert.equal(plan.removed[0].reason, 'entfernt');
});

test('PC-DMIS-Vorschaubild: .jpg mit Namen der .prg wird Begleitdatei', () => {
  assert.deepEqual(classifyFile('TEIL-0001_OP30.jpg'), { kind: 'file', role: 'other', target: 'program_dir', preview: true });
  assert.equal(classifyFile('TEIL-0001_OP30.JPEG').preview, true);
  const plan = planRevision({ uploaded: [...GROUP, f('teil-0001_op30.JPG')], previous: null });
  assert.deepEqual(plan.errors, []);
  const bild = plan.files.find(x => x.name === 'teil-0001_op30.JPG');
  assert.equal(bild.role, 'other');
  assert.equal(roleLabel('other', 'teil-0001_op30.JPG'), 'Vorschaubild (PC-DMIS, .jpg/.png)');
});

test('PC-DMIS-Vorschaubild: .png (Snipping-Tool) mit Namen der .prg wird Begleitdatei', () => {
  assert.deepEqual(classifyFile('TEIL-0001_OP30.png'), { kind: 'file', role: 'other', target: 'program_dir', preview: true });
  const plan = planRevision({ uploaded: [...GROUP, f('TEIL-0001_OP30.PNG')], previous: null });
  assert.deepEqual(plan.errors, []);
  assert.equal(plan.files.find(x => x.name === 'TEIL-0001_OP30.PNG').role, 'other');
  assert.equal(roleLabel('other', 'TEIL-0001_OP30.PNG'), 'Vorschaubild (PC-DMIS, .jpg/.png)');
  const anders = planRevision({ uploaded: [...GROUP, f('Bildschirmfoto 2026-11-18.png')], previous: null });
  assert.equal(anders.files.some(x => x.name === 'Bildschirmfoto 2026-11-18.png'), false);
  assert.ok(anders.removed.some(x => x.name === 'Bildschirmfoto 2026-11-18.png'));
});

test('Bild mit anderem Namen wird aussortiert, Hinweis aufs Einrichteblatt', () => {
  const plan = planRevision({ uploaded: [...GROUP, f('Aufspannung.jpg')], previous: null });
  assert.deepEqual(plan.errors, []);
  assert.equal(plan.files.some(x => x.name === 'Aufspannung.jpg'), false);
  const raus = plan.removed.find(x => x.name === 'Aufspannung.jpg');
  assert.match(raus.reason, /Einrichteblatt/);
});

test('Neue Version: nur Vorschaubild hochgeladen, Name passt zur .prg der Vorversion', () => {
  const previous = GROUP.map(x => ({ ...x }));
  const plan = planRevision({ uploaded: [f('TEIL-0001_OP30.jpg')], previous });
  assert.deepEqual(plan.errors, []);
  assert.equal(plan.files.find(x => x.name === 'TEIL-0001_OP30.jpg').status, 'new');
});

test('Excel-Vorlage mit Makros (.xlsm) zählt wie .xlsx', () => {
  assert.deepEqual(classifyFile('KD00000_TEIL-0001_C.XLSM', 'template'), { kind: 'file', role: 'report_xlsx', target: 'template_dir' });
  assert.equal(classifyFile('a.xlsm').kind, 'ignored'); // nur im Vorlagen-Bereich
  assert.equal(templateBaseName('KD00000_TEIL-0001_C.xlsm'), 'KD00000_TEIL-0001_C');
  assert.equal(roleLabel('report_xlsx'), 'Excel-Protokollvorlage (.xlsx/.xlsm)');
  const plan = planRevision({
    uploaded: [f('TEIL-0001_OP30.prg'), f('KD00000_TEIL-0001_C.xlsm'), f('KD00000_TEIL-0001_C.layout.xml')],
    previous: null,
  });
  assert.deepEqual(plan.errors, []);
  assert.equal(plan.templateName, 'KD00000_TEIL-0001_C');
  // neue Version: .xlsm ersetzt die bisherige .xlsx
  const next = planRevision({ uploaded: [f('KD00000_TEIL-0001_C.xlsm')], previous: GROUP });
  assert.deepEqual(next.errors, []);
  assert.ok(next.files.some(x => x.name === 'KD00000_TEIL-0001_C.xlsm'));
  assert.equal(next.files.some(x => x.name === 'KD00000_TEIL-0001_C.xlsx'), false);
});

console.log(`\n${passed} Tests bestanden`);
