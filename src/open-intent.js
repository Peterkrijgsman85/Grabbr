'use strict';

const OPEN_INTENTS=Object.freeze({
  HOME:'home',
  LAST_SCREENSHOT:'last-screenshot',
  HISTORY:'history-item',
  PROJECT:'project-file',
  IMAGE:'image-file',
  CAPTURE:'capture',
  SETTINGS:'settings'
});

function normalizeOpenIntent(value){return Object.values(OPEN_INTENTS).includes(value)?value:OPEN_INTENTS.HOME;}
function shouldResetToHome({intent=OPEN_INTENTS.HOME,source='menu',hasVisibleWindow=false}={}){
  if(normalizeOpenIntent(intent)!==OPEN_INTENTS.HOME)return false;
  if(source==='activate'&&hasVisibleWindow)return false;
  return true;
}
function intentPreservesHistory(intent){return Object.values(OPEN_INTENTS).includes(normalizeOpenIntent(intent));}

module.exports={OPEN_INTENTS,normalizeOpenIntent,shouldResetToHome,intentPreservesHistory};
