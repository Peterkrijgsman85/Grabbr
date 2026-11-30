const test=require('node:test');const assert=require('node:assert/strict');const {projectDecision}=require('../src/project-policy.js');
test('nieuw kaal screenshot maakt geen onnodig project',()=>assert.deepEqual(projectDecision({annotations:[]},'copy',null),{create:false,retain:false,reason:'no-annotations'}));
test('save autosave copy en history maken bij annotaties een project',()=>{for(const trigger of ['save','autosave','copy','history'])assert.equal(projectDecision({annotations:[{id:'1'}]},trigger).create,true);});
test('bestaand project wordt ook na verwijderen van de laatste annotatie naar hetzelfde bestand bijgewerkt',()=>assert.deepEqual(projectDecision({annotations:[]},'autosave','/shots/a.grabbr'),{create:true,retain:false,reason:'update'}));
