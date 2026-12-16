const test=require('node:test');const assert=require('node:assert/strict');const {normalizeOcrText,hasRecognizedText}=require('../src/ocr-text.js');
test('OCR-tekst normaliseert CRLF, tabs, spaties en lege regels',()=>{assert.equal(normalizeOcrText('  Eerste\r\nTweede\t regel\r\n\r\n\r\n Derde  '),'Eerste\nTweede regel\n\nDerde');});
test('lege of uitsluitend whitespace OCR-resultaten zijn leeg',()=>{for(const value of ['',null,' \t\r\n ']){assert.equal(normalizeOcrText(value),'');assert.equal(hasRecognizedText(value),false);}});
test('regelvolgorde en betekenisvolle enkele lege regel blijven behouden',()=>{assert.equal(normalizeOcrText('A\n\nB\nC'),'A\n\nB\nC');});

test('OCR bewaart diakritische tekens en regelafbrekingen',()=>{assert.equal(normalizeOcrText('Caf\u00e9\r\nE\u00e9n\r\nGe\u00efnstalleerd'), 'Caf\u00e9\nE\u00e9n\nGe\u00efnstalleerd');assert.equal(normalizeOcrText('e\u0301'), '\u00e9');});
