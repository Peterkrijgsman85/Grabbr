(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.GrabbrTextDialog = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  class TextDialogController {
    constructor({modal,input,submitButton,errorOutput,editor,focusDelay=20}={}) {
      this.modal=modal;this.input=input;this.submitButton=submitButton;this.errorOutput=errorOutput;this.editor=editor;this.focusDelay=focusDelay;
      this.callback=null;this.submitting=false;
    }

    open(callback,initialText='') {
      if(typeof callback!=='function')throw new TypeError('Tekstcallback ontbreekt.');
      this.callback=callback;this.submitting=false;this.submitButton.disabled=false;
      this.input.value=String(initialText||'');this.clearError();this.modal.classList.remove('hidden');
      setTimeout(()=>this.input.focus(),this.focusDelay);
    }

    clearError(){this.errorOutput.textContent='';this.errorOutput.classList.add('hidden');}
    showError(message){this.errorOutput.textContent=message;this.errorOutput.classList.remove('hidden');}

    async submit(event=null) {
      event?.preventDefault?.();event?.stopPropagation?.();
      if(this.submitting||!this.callback||this.modal.classList.contains('hidden'))return{ok:false,ignored:true};
      const text=String(this.input.value||'').trim();
      if(!text){this.showError('Voer eerst tekst in.');this.input.focus();return{ok:false,reason:'empty'};}
      this.submitting=true;this.submitButton.disabled=true;this.clearError();
      try{
        const callback=this.callback;
        const result=await callback(text);
        if(result===false||result?.ok===false)throw new Error(result?.reason||'De tekstannotatie kon niet worden toegevoegd.');
        this.callback=null;this.modal.classList.add('hidden');this.input.value='';this.editor?.focus?.();
        return{ok:true};
      }catch(error){
        this.showError(error?.message||'De tekstannotatie kon niet worden toegevoegd.');this.input.focus();
        return{ok:false,reason:error?.message||'unknown'};
      }finally{
        this.submitting=false;this.submitButton.disabled=false;
      }
    }

    close() {
      this.callback=null;this.submitting=false;this.submitButton.disabled=false;this.clearError();this.modal.classList.add('hidden');this.editor?.focus?.();
    }
  }

  return { TextDialogController };
});
