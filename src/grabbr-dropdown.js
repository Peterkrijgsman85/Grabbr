(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.GrabbrDropdown = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const instances = new Set();
  let openInstance = null;
  const boundDocuments = new WeakSet();
  let idCounter = 0;
  const SVG_CHEVRON = '<svg aria-hidden="true" viewBox="0 0 16 16" focusable="false"><path d="m4 6 4 4 4-4" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>';

  function optionList(select) { return [...(select?.options || [])]; }
  function selectedIndex(select) { const options=optionList(select),index=options.findIndex(option=>option.value===select.value);return index>=0?index:Math.max(0,Number(select.selectedIndex)||0); }
  function nextEnabledIndex(options, current, delta) {
    if (!options.length) return -1;
    let index = current;
    for (let count=0;count<options.length;count++) { index=(index+delta+options.length)%options.length;if(!options[index].disabled)return index; }
    return current;
  }
  function edgeEnabledIndex(options, fromEnd=false) { const indices=options.map((_option,index)=>index);if(fromEnd)indices.reverse();return indices.find(index=>!options[index].disabled)??-1; }
  function placement(rect, menuHeight, viewportHeight) { const below=Math.max(0,viewportHeight-rect.bottom),above=Math.max(0,rect.top);return below<Math.min(menuHeight,220)&&above>below?'above':'below'; }

  function closeOpen(except=null) { if(openInstance&&openInstance!==except)openInstance.close(false); }
  function bindDocument(doc) {
    if(!doc?.addEventListener||boundDocuments.has(doc))return;
    doc.addEventListener('pointerdown',event=>{if(openInstance&&!openInstance.root.contains(event.target))openInstance.close(false);});
    doc.addEventListener('keydown',event=>{if(event.key==='Escape'&&openInstance){event.preventDefault();openInstance.close(true);}});
    boundDocuments.add(doc);
  }

  class Dropdown {
    constructor(select, options={}) {
      if(!select||select._grabbrDropdown)return select?._grabbrDropdown||null;
      this.select=select;this.doc=options.document||select.ownerDocument||globalThis.document;this.win=options.window||this.doc?.defaultView||globalThis.window;
      this.id=`grabbr-listbox-${++idCounter}`;this.opened=false;this.activeIndex=-1;
      this.root=this.doc.createElement('div');this.root.className='grabbr-dropdown';
      this.button=this.doc.createElement('button');this.button.type='button';this.button.id=`${select.id||this.id}-grabbr-trigger`;this.button.className='grabbr-dropdown-trigger';this.button.setAttribute('role','combobox');this.button.setAttribute('aria-haspopup','listbox');this.button.setAttribute('aria-expanded','false');this.button.setAttribute('aria-controls',this.id);
      this.label=this.doc.createElement('span');this.label.className='grabbr-dropdown-value';
      this.chevron=this.doc.createElement('span');this.chevron.className='grabbr-dropdown-chevron';this.chevron.innerHTML=SVG_CHEVRON;
      this.button.append(this.label,this.chevron);
      this.listbox=this.doc.createElement('div');this.listbox.id=this.id;this.listbox.className='grabbr-dropdown-listbox hidden';this.listbox.setAttribute('role','listbox');this.listbox.setAttribute('tabindex','-1');
      const parent=select.parentNode;parent.insertBefore(this.root,select);this.root.append(select,this.button,this.listbox);
      const label=select.id?this.doc.querySelector?.(`label[for="${select.id}"]`):null;if(label){label.htmlFor=this.button.id;this.button.setAttribute('aria-labelledby',label.id||(label.id=`${this.button.id}-label`));}
      select.classList.add('grabbr-native-select');select.setAttribute('aria-hidden','true');select.tabIndex=-1;select._grabbrDropdown=this;
      this.button.addEventListener('click',()=>this.toggle());this.button.addEventListener('keydown',event=>this.onTriggerKey(event));this.listbox.addEventListener('keydown',event=>this.onListKey(event));
      select.addEventListener('change',()=>this.sync());
      if(typeof MutationObserver==='function'){this.observer=new MutationObserver(()=>this.rebuild());this.observer.observe(select,{attributes:true,childList:true,subtree:true,attributeFilter:['disabled','label','value']});}
      this.rebuild();instances.add(this);bindDocument(this.doc);
    }
    rebuild(){
      const options=optionList(this.select);this.listbox.innerHTML='';
      options.forEach((option,index)=>{const item=this.doc.createElement('div');item.className='grabbr-dropdown-option';item.id=`${this.id}-option-${index}`;item.setAttribute('role','option');item.setAttribute('tabindex','-1');item.dataset.index=String(index);item.textContent=option.textContent;item.setAttribute('aria-disabled',String(Boolean(option.disabled)));item.addEventListener('pointerdown',event=>event.preventDefault());item.addEventListener('click',()=>this.choose(index));item.addEventListener('mousemove',()=>this.setActive(index,false));this.listbox.append(item);});
      this.sync();
    }
    sync(){
      const options=optionList(this.select),index=selectedIndex(this.select),option=options[index];this.label.textContent=option?.textContent||'';this.button.disabled=Boolean(this.select.disabled);this.button.setAttribute('aria-disabled',String(Boolean(this.select.disabled)));this.button.setAttribute('aria-label',this.select.getAttribute('aria-label')||option?.textContent||'Keuzelijst');
      [...this.listbox.children].forEach((item,itemIndex)=>{const selected=itemIndex===index;item.classList.toggle('selected',selected);item.setAttribute('aria-selected',String(selected));});
      if(this.select.disabled&&this.opened)this.close(false);
    }
    choose(index){const options=optionList(this.select),option=options[index];if(!option||option.disabled)return;const changed=this.select.value!==option.value;this.select.value=option.value;this.sync();this.close(true);if(changed){const EventCtor=this.win?.Event||globalThis.Event;this.select.dispatchEvent(new EventCtor('change',{bubbles:true}));}}
    setActive(index,focus=true){const items=[...this.listbox.children],options=optionList(this.select);if(index<0||!items[index]||options[index]?.disabled)return;this.activeIndex=index;items.forEach((item,itemIndex)=>item.classList.toggle('active',itemIndex===index));this.button.setAttribute('aria-activedescendant',items[index].id);if(focus)items[index].scrollIntoView?.({block:'nearest'});}
    open(){if(this.opened||this.select.disabled)return;closeOpen(this);this.opened=true;openInstance=this;this.root.classList.add('open');this.listbox.classList.remove('hidden');this.button.setAttribute('aria-expanded','true');const rect=this.button.getBoundingClientRect(),height=Math.min(this.listbox.scrollHeight||optionList(this.select).length*38+12,240),where=placement(rect,height,this.win?.innerHeight||768);this.root.classList.toggle('open-above',where==='above');this.listbox.style.left=`${Math.round(rect.left)}px`;this.listbox.style.width=`${Math.round(rect.width)}px`;this.listbox.style.top=`${Math.round(where==='above'?Math.max(8,rect.top-height-6):rect.bottom+6)}px`;this.activeIndex=selectedIndex(this.select);this.setActive(this.activeIndex,false);}
    close(restoreFocus=false){if(!this.opened)return;this.opened=false;if(openInstance===this)openInstance=null;this.root.classList.remove('open','open-above');this.listbox.classList.add('hidden');this.button.setAttribute('aria-expanded','false');this.button.removeAttribute('aria-activedescendant');if(restoreFocus)this.button.focus();}
    toggle(){this.opened?this.close(false):this.open();}
    move(delta){const options=optionList(this.select);this.setActive(nextEnabledIndex(options,this.activeIndex<0?selectedIndex(this.select):this.activeIndex,delta));}
    onTriggerKey(event){if(['ArrowDown','ArrowUp','Enter',' '].includes(event.key)){event.preventDefault();if(!this.opened)this.open();if(event.key==='ArrowDown')this.move(1);if(event.key==='ArrowUp')this.move(-1);return;}if(event.key==='Home'||event.key==='End'){event.preventDefault();if(!this.opened)this.open();this.setActive(edgeEnabledIndex(optionList(this.select),event.key==='End'));}if(event.key==='Escape')this.close(true);}
    onListKey(event){if(event.key==='ArrowDown'||event.key==='ArrowUp'){event.preventDefault();this.move(event.key==='ArrowDown'?1:-1);}else if(event.key==='Home'||event.key==='End'){event.preventDefault();this.setActive(edgeEnabledIndex(optionList(this.select),event.key==='End'));}else if(event.key==='Enter'||event.key===' '){event.preventDefault();this.choose(this.activeIndex);}else if(event.key==='Escape'){event.preventDefault();this.close(true);}else if(event.key==='Tab')this.close(false);}
    destroy(){this.close(false);this.observer?.disconnect();this.root.parentNode?.insertBefore(this.select,this.root);this.root.remove();this.select.classList.remove('grabbr-native-select');this.select.removeAttribute('aria-hidden');this.select.tabIndex=0;delete this.select._grabbrDropdown;instances.delete(this);}
  }

  function enhanceSelect(select, options={}) { return select?._grabbrDropdown||new Dropdown(select,options); }
  function enhanceAll(root=globalThis.document) { const values=[...(root?.querySelectorAll?.('select')||[])].map(select=>enhanceSelect(select,{document:root.ownerDocument||root,window:(root.ownerDocument||root).defaultView||globalThis.window}));syncAll();return values; }
  function syncAll(){for(const instance of instances)instance.sync();}
  return { Dropdown, enhanceSelect, enhanceAll, syncAll, closeOpen, nextEnabledIndex, edgeEnabledIndex, placement, SVG_CHEVRON };
});
