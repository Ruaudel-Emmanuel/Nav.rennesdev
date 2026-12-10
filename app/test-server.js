#!/usr/bin/env node
/* Tests pour server.js — fonctions pures estIpPrivee() et extraitTexte()
   Usage: node --test app/test-server.js */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

// Charger server.js dans un contexte isolé pour extraire les fonctions sans démarrer le serveur
const src = fs.readFileSync(path.join(__dirname, 'server.js'), 'utf8');
// Couper avant la création du serveur HTTP pour ne pas appeler listen()
const cut = src.indexOf('http.createServer');
const defs = src.slice(0, cut > 0 ? cut : src.length);
const sandbox = { console, URL, require };
vm.createContext(sandbox);
vm.runInContext(defs + '\nthis.estIpPrivee = estIpPrivee; this.extraitTexte = extraitTexte;', sandbox);

const estIpPrivee = sandbox.estIpPrivee;
const extraitTexte = sandbox.extraitTexte;

test('estIpPrivee — IPs privées IPv4', () => {
  assert.strictEqual(estIpPrivee('10.0.0.1'), true);
  assert.strictEqual(estIpPrivee('127.0.0.1'), true);
  assert.strictEqual(estIpPrivee('192.168.1.1'), true);
  assert.strictEqual(estIpPrivee('172.16.0.1'), true);
  assert.strictEqual(estIpPrivee('172.31.255.255'), true);
  assert.strictEqual(estIpPrivee('169.254.1.1'), true);
  assert.strictEqual(estIpPrivee('100.64.0.1'), true); // Tailscale CGNAT
});

test('estIpPrivee — IPs publiques IPv4', () => {
  assert.strictEqual(estIpPrivee('8.8.8.8'), false);
  assert.strictEqual(estIpPrivee('1.1.1.1'), false);
  assert.strictEqual(estIpPrivee('172.32.0.1'), false); // hors range privée
});

test('estIpPrivee — IPv6', () => {
  assert.strictEqual(estIpPrivee('::1'), true);
  assert.strictEqual(estIpPrivee('::ffff:10.0.0.1'), true);
  assert.strictEqual(estIpPrivee('fe80::1'), true);
  assert.strictEqual(estIpPrivee('fd00::1'), true);
});

test('estIpPrivee — invalide', () => {
  assert.strictEqual(estIpPrivee('pas-une-ip'), true);
  assert.strictEqual(estIpPrivee('999.999.999.999'), true);
});

test('extraitTexte — supprime les balises HTML', () => {
  const html = '<html><body><h1>Titre</h1><p>Paragraphe <b>gras</b></p><script>alert(1)</script></body></html>';
  const txt = extraitTexte(html);
  assert.ok(!txt.includes('<script>'), 'le script doit être supprimé');
  assert.ok(txt.includes('Titre'), 'le titre doit être conservé');
  assert.ok(txt.includes('Paragraphe'), 'le texte doit être conservé');
  assert.ok(!txt.includes('alert'), 'le contenu du script ne doit pas apparaître');
});

test('extraitTexte — tronque à MAX_IA', () => {
  const html = '<p>' + 'a'.repeat(5000) + '</p>';
  const txt = extraitTexte(html);
  assert.ok(txt.length <= 2600, `texte tronqué attendu, reçu ${txt.length}`);
  assert.ok(txt.includes('tronqu'), 'indicateur de troncature présent');
});

test('extraitTexte — nettoie les espaces', () => {
  const html = '<p>ligne1\n\n\n\nligne2   avec    espaces</p>';
  const txt = extraitTexte(html);
  assert.ok(!txt.includes('   '), 'pas de triple espace');
  assert.ok(!txt.includes('\n\n\n'), 'pas de triple saut de ligne');
});
