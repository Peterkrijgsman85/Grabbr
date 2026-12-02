(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.GrabbrColorPresets = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const STANDARD_COLORS=Object.freeze(['#ff3b5c','#ffb020','#45d483','#35a7ff','#765cff']);
  const MAX_PERSONAL_PRESETS=5;

  function normalizeHexColor(value){const color=String(value||'').trim().toLowerCase();return /^#[0-9a-f]{6}$/.test(color)?color:null;}
  function normalizePersonalPresets(values){
    const output=[];
    for(const value of Array.isArray(values)?values:[]){const color=normalizeHexColor(value);if(!color||STANDARD_COLORS.includes(color)||output.includes(color))continue;output.push(color);if(output.length===MAX_PERSONAL_PRESETS)break;}
    return output;
  }
  function addPersonalPreset(values,color){const presets=normalizePersonalPresets(values),normalized=normalizeHexColor(color);if(!normalized)return{ok:false,reason:'Kies een geldige kleur.',presets};if(STANDARD_COLORS.includes(normalized))return{ok:false,reason:'Deze kleur is al een vaste standaardkleur.',presets};if(presets.includes(normalized))return{ok:false,reason:'Deze persoonlijke kleur bestaat al.',presets};if(presets.length>=MAX_PERSONAL_PRESETS)return{ok:false,reason:'Je kunt maximaal vijf persoonlijke kleuren bewaren.',presets};return{ok:true,presets:[...presets,normalized],index:presets.length};}
  function updatePersonalPreset(values,index,color){const presets=normalizePersonalPresets(values),normalized=normalizeHexColor(color),position=Number(index);if(!Number.isInteger(position)||position<0||position>=presets.length)return{ok:false,reason:'Selecteer eerst een persoonlijke kleur.',presets};if(!normalized)return{ok:false,reason:'Kies een geldige kleur.',presets};if(STANDARD_COLORS.includes(normalized))return{ok:false,reason:'Vaste standaardkleuren kunnen niet worden overschreven.',presets};if(presets.some((value,i)=>i!==position&&value===normalized))return{ok:false,reason:'Deze persoonlijke kleur bestaat al.',presets};presets[position]=normalized;return{ok:true,presets,index:position};}
  function removePersonalPreset(values,index){const presets=normalizePersonalPresets(values),position=Number(index);if(!Number.isInteger(position)||position<0||position>=presets.length)return{ok:false,reason:'Selecteer eerst een persoonlijke kleur.',presets};presets.splice(position,1);return{ok:true,presets,index:null};}

  return{STANDARD_COLORS,MAX_PERSONAL_PRESETS,normalizeHexColor,normalizePersonalPresets,addPersonalPreset,updatePersonalPreset,removePersonalPreset};
});
