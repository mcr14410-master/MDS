/* eslint-disable camelcase */

/**
 * Migration: leere Lieferantennummer → NULL
 *
 * Das Lieferanten-Formular hat ein leeres Feld als '' gespeichert. supplier_code ist eindeutig, also war
 * '' nach dem ersten Lieferanten ohne Nummer vergeben: Anlegen und Aktualisieren weiterer Lieferanten ohne
 * Nummer scheiterten an suppliers_supplier_code_key. Das Backend speichert leere Felder seit diesem Fix
 * als NULL (beliebig oft erlaubt); hier wird der Altbestand angeglichen (Produktion 11.12.2026: ein
 * Lieferant mit '', keiner mit NULL).
 */

exports.shorthands = undefined;

exports.up = (pgm) => {
  pgm.sql(`UPDATE suppliers SET supplier_code = NULL WHERE trim(supplier_code) = '';`);
};

// Kein Rückweg nötig: '' und NULL bedeuten beide „keine Nummer“, der alte Code liest NULL genauso
exports.down = () => {};
