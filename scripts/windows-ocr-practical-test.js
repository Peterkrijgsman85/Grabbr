'use strict';

const { runProcess } = require('../src/native-clipboard.js');
const { recognizeTextFromPng } = require('../src/native-ocr.js');
const { writeTextToSystemClipboard } = require('../src/system-text-clipboard.js');

const TEST_TEXT = 'GRABBR OCR TEST';

function encodedPowerShell(script) {
  return Buffer.from(script, 'utf16le').toString('base64');
}

function powerShellSpec(script, label) {
  return {
    command: process.env.SystemRoot
      ? `${process.env.SystemRoot}\\System32\\WindowsPowerShell\\v1.0\\powershell.exe`
      : 'powershell.exe',
    args: ['-NoProfile', '-NonInteractive', '-STA', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', encodedPowerShell(script)],
    input: '',
    label
  };
}

async function createFixturePng() {
  const script = String.raw`
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing
$bitmap = [System.Drawing.Bitmap]::new(1400, 260)
$graphics = [System.Drawing.Graphics]::FromImage($bitmap)
$font = [System.Drawing.Font]::new('Segoe UI', 78, [System.Drawing.FontStyle]::Bold, [System.Drawing.GraphicsUnit]::Pixel)
$brush = [System.Drawing.SolidBrush]::new([System.Drawing.Color]::Black)
$stream = [System.IO.MemoryStream]::new()
try {
  $graphics.Clear([System.Drawing.Color]::White)
  $graphics.TextRenderingHint = [System.Drawing.Text.TextRenderingHint]::AntiAliasGridFit
  $graphics.DrawString('${TEST_TEXT}', $font, $brush, 36, 66)
  $bitmap.Save($stream, [System.Drawing.Imaging.ImageFormat]::Png)
  [Console]::Out.Write([Convert]::ToBase64String($stream.ToArray()))
} finally {
  $stream.Dispose(); $brush.Dispose(); $font.Dispose(); $graphics.Dispose(); $bitmap.Dispose()
}`;
  const result = await runProcess(powerShellSpec(script, 'Windows OCR testafbeelding'), { timeoutMs: 20000 });
  return Buffer.from(result.stdout.trim(), 'base64');
}

async function readClipboardExternally() {
  const script = String.raw`
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Windows.Forms
$text = [System.Windows.Forms.Clipboard]::GetText()
[Console]::Out.Write([Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes($text)))`;
  const result = await runProcess(powerShellSpec(script, 'Windows Clipboard externe readback'), { timeoutMs: 15000 });
  return Buffer.from(result.stdout.trim(), 'base64').toString('utf8');
}

function comparable(value) {
  return String(value || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
}

async function main() {
  if (process.platform !== 'win32') throw new Error('Deze praktijktest moet op Windows worden uitgevoerd.');
  console.log('1/3 Genereer een echte PNG met scherp testschrift…');
  const png = await createFixturePng();
  if (png.length < 1000) throw new Error('De gegenereerde PNG is onverwacht klein.');

  console.log('2/3 Herken de PNG met Windows.Media.Ocr…');
  const recognition = await recognizeTextFromPng(png, 'win32', {
    log: (stage, details) => console.log(`    ${stage}`, details)
  });
  if (!comparable(recognition.text).includes(comparable(TEST_TEXT))) {
    throw new Error(`Windows OCR herkende niet de verwachte tekst. Resultaat: ${JSON.stringify(recognition.text)}`);
  }

  console.log('3/3 Schrijf de herkende tekst en lees die terug in een apart STA-proces…');
  const copied = await writeTextToSystemClipboard(recognition.text, { platform: 'win32' });
  if (!copied.ok) throw new Error(copied.error || 'Tekst schrijven naar Windows Clipboard mislukte.');
  const externalReadback = await readClipboardExternally();
  if (externalReadback !== recognition.text) throw new Error('Een apart Windows-proces las andere klembordtekst terug.');

  console.log(`GESLAAGD — OCR: ${recognition.method}; clipboard: ${copied.method}`);
  console.log(`Herkende en extern teruggelezen tekst: ${JSON.stringify(recognition.text)}`);
}

main().catch(error => {
  console.error(`MISLUKT — ${error.message}`);
  process.exitCode = 1;
});
