const test=require('node:test');
const assert=require('node:assert/strict');
const {WINDOWS_OCR_POWERSHELL}=require('../src/native-ocr.js');
test('Windows OCR behoudt de juiste generieke AsTask bridge',()=>{
 assert.match(WINDOWS_OCR_POWERSHELL,/IAsyncOperation`1/);
 assert.doesNotMatch(WINDOWS_OCR_POWERSHELL,/IAsyncOperation\\`1/);
});
test('Windows OCR gebruikt Lines en behoudt UTF-8',()=>{
 assert.match(WINDOWS_OCR_POWERSHELL,/\$result\.Lines/);
 assert.match(WINDOWS_OCR_POWERSHELL,/\[string\]::Join/);
 assert.match(WINDOWS_OCR_POWERSHELL,/UTF8\.GetBytes\(\$recognizedText\)/);
});
