import {headingTokens,renderMarkdown,localizeMarkdown} from './note-markdown.mjs';
import {t} from './shared.js';
const shell=document.getElementById('shell');
const editor=document.getElementById('editor-content');
const desktop=matchMedia('(min-width:761px)');
const svgNS='http://www.w3.org/2000/svg';
function svgPath(d){const svg=document.createElementNS(svgNS,'svg');svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('fill','none');svg.setAttribute('stroke','currentColor');svg.setAttribute('stroke-width','1.7');svg.setAttribute('stroke-linecap','round');svg.setAttribute('stroke-linejoin','round');svg.setAttribute('aria-hidden','true');const path=document.createElementNS(svgNS,'path');path.setAttribute('d',d);svg.append(path);return svg;}
if(shell&&editor){
 const key='unp.library.open.v2';let manualOpen=true,temporary=null,lastSplit=false,lastWidth=0;
 try{manualOpen=localStorage.getItem(key)!=='false';}catch{}
 const library=shell.querySelector('.library');library.id||='outline-library';
 const toggle=document.createElement('button');toggle.type='button';toggle.id='outline-library-toggle';toggle.className='icon';toggle.setAttribute('aria-controls',library.id);
 const label=document.createElement('span');label.className='toggle-label';toggle.append(svgPath('M4 5h16a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1z M9 5v14'),label);
 document.querySelector('.editor-top').prepend(toggle);
 const notes=document.getElementById('notes-screen');
 function sync(){const open=temporary??manualOpen;shell.dataset.libraryOpen=String(open);toggle.setAttribute('aria-expanded',String(open));toggle.setAttribute('aria-label',t(open?'libraryClose':'libraryOpen'));toggle.dataset.tip=t(open?'libraryClose':'libraryOpen');label.textContent=t('libraryLabel');}
 function chooseSplit(force=false){
   const form=editor.querySelector('.note-edit-form');const split=form?.dataset.markdownMode==='split';const width=notes.clientWidth;
   if(!width)return;
   if(split){
     if(!lastSplit||force||width!==lastWidth){
       // Even when the library is hidden, reserve a practical two-column width for reopening it.
       const railWidth=shell.querySelector('.rail').getBoundingClientRect().width;
       const preferredLibrary=Math.max(270,Math.min(304,innerWidth*.23));
       const openWidth=width-preferredLibrary;
       const side=desktop.matches&&width>=940&&openWidth>=755;
       shell.dataset.splitDirection=side?'side':'stack';
       if(!lastSplit){temporary=side&&manualOpen&&openWidth<900?false:null;sync();}
     }
   }else if(lastSplit){temporary=null;sync();}
   lastWidth=width;lastSplit=split;
   const splitButton=form?.querySelector('[data-mode=split]');
   if(splitButton){const side=shell.dataset.splitDirection==='side';splitButton.textContent=split?t(side?'splitSideShort':'splitStackShort'):t('mdSplit');splitButton.setAttribute('aria-label',t(side?'splitSide':'splitStack'));splitButton.dataset.tip=t(side?'splitSide':'splitStack');}
 }
 toggle.addEventListener('click',()=>{const open=shell.dataset.libraryOpen!=='true';manualOpen=open;temporary=null;try{localStorage.setItem(key,String(open));}catch{}sync();if(!open&&library.contains(document.activeElement))toggle.focus();});
 sync();
 document.addEventListener('keydown',e=>{if(e.key==='/'&&!e.ctrlKey&&!e.metaKey&&!e.altKey&&e.target instanceof Element&&!e.target.closest('input,textarea,select,[contenteditable]')&&!document.querySelector('dialog[open]')&&!notes.hidden){if(desktop.matches){temporary=true;sync();}}},true);
 editor.addEventListener('unp:markdownmode',()=>chooseSplit(true));
 window.addEventListener('resize',()=>chooseSplit(true));
 new MutationObserver(()=>{if(!notes.hidden)chooseSplit(true)}).observe(notes,{attributes:true,attributeFilter:['hidden']});
 const toc=document.createElement('aside');toc.className='outline-toc';
 let lastBody,lastValue,lastLang;
 function update(){
   const body=editor.querySelector('textarea[name=content]');
   chooseSplit();
   if(!body){toc.remove();lastBody=null;return;}
   if(toc.parentNode!==editor)editor.append(toc);
   const lang=document.documentElement.lang;
   if(lastBody===body&&lastValue===body.value&&lastLang===lang)return;
   lastBody=body;lastValue=body.value;lastLang=lang;
   const focused=document.activeElement?.dataset?.headingIndex;
   const title=document.createElement('h2');title.textContent=t('contents');toc.setAttribute('aria-label',t('contents'));toc.replaceChildren(title);
   let tokens;try{tokens=headingTokens(body.value);}catch{tokens=[];}
   toc.hidden=tokens.length===0;
   for(const [idx,token] of tokens.entries()){
     const b=document.createElement('button');b.type='button';b.dataset.headingIndex=String(idx);b.dataset.level=String(Math.min(3,token.depth));
     const parsed=document.createElement('div');try{renderMarkdown(token.raw,parsed);}catch{}b.textContent=parsed.textContent.trim()||token.text;
     b.addEventListener('click',()=>{
       const preview=editor.querySelector('.note-md-preview:not([hidden])');
       const heading=preview&&Array.from(preview.children).filter(x=>/^H[1-6]$/.test(x.tagName))[idx];
       if(heading){heading.scrollIntoView({block:'center'});return;}
       if(body.hidden)return;
       const pos=Math.max(0,Math.min(body.value.length,token.sourceOffset??0));body.focus();body.setSelectionRange(pos,pos);
       const mirror=document.createElement('div'),cs=getComputedStyle(body);for(const k of ['font','lineHeight','letterSpacing','padding','boxSizing','whiteSpace','overflowWrap','wordBreak','tabSize'])mirror.style[k]=cs[k];
       Object.assign(mirror.style,{position:'fixed',visibility:'hidden',width:body.clientWidth+'px',whiteSpace:'pre-wrap',overflowWrap:'break-word',height:'auto'});
       mirror.textContent=body.value.slice(0,pos)+'\u200b';document.body.append(mirror);body.scrollTop=Math.max(0,mirror.offsetHeight-body.clientHeight/3);mirror.remove();
       body.scrollIntoView({block:'nearest'});
     });toc.append(b);
   }
   if(focused!==undefined)toc.querySelector(`[data-heading-index="${focused}"]`)?.focus({preventScroll:true});
 }
 let timer;const schedule=()=>{clearTimeout(timer);timer=setTimeout(update,100);};
 editor.addEventListener('input',schedule);
 new MutationObserver(records=>{if(records.some(r=>r.target===editor))schedule();}).observe(editor,{childList:true});
 new MutationObserver(()=>{sync();localizeMarkdown(editor.querySelector('.note-edit-form'));chooseSplit();schedule();}).observe(document.documentElement,{attributes:true,attributeFilter:['lang']});
 update();
}
// Mobile disclosure forwards to the original, guarded navigation/account actions.
const more=document.getElementById('mobile-more'),menu=document.getElementById('mobile-more-menu');
if(more&&menu){
 const close=(focus=false)=>{menu.hidden=true;more.setAttribute('aria-expanded','false');if(focus&&!desktop.matches)more.focus({preventScroll:true});};
 more.addEventListener('click',()=>{if(!menu.hidden){close(true);return;}menu.hidden=false;more.setAttribute('aria-expanded','true');menu.querySelector('button')?.focus({preventScroll:true});});
 menu.addEventListener('click',e=>{const b=e.target.closest('[data-mobile-action]');if(!b)return;const id=b.dataset.mobileAction;close(true);const target=id==='tools'?document.querySelector('.app-nav [data-screen=tools]'):document.getElementById(id+'-open');target?.click();});
 document.addEventListener('pointerdown',e=>{if(!menu.hidden&&!menu.contains(e.target)&&!more.contains(e.target))close();});
 document.addEventListener('focusin',e=>{if(!menu.hidden&&!menu.contains(e.target)&&!more.contains(e.target))close();});
 document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!menu.hidden){e.preventDefault();close(true);}});
 desktop.addEventListener('change',()=>close());
}
// Single tooltip layer. Uses text nodes; no untrusted HTML and no native title overlap.
const tip=document.createElement('div');tip.className='outline-tip';tip.id='outline-tooltip';tip.role='tooltip';tip.hidden=true;document.body.append(tip);
let active=null,wait,hideTimer,oldDescription,oldTitle;
function closePopover(){if(tip.matches(':popover-open'))try{tip.hidePopover();}catch{}tip.hidden=true;}
function hide(){clearTimeout(wait);clearTimeout(hideTimer);if(active){if(oldTitle!==null)active.setAttribute('title',oldTitle);if(oldDescription===null)active.removeAttribute('aria-describedby');else active.setAttribute('aria-describedby',oldDescription);}active=null;tip.dataset.visible='false';hideTimer=setTimeout(closePopover,150);}
function show(el){
 if(!el||el===active||el.disabled)return;hide();clearTimeout(hideTimer);closePopover();
 const label=el.dataset.tip||el.getAttribute('aria-label')||el.getAttribute('title')||el.querySelector('.row-body strong')?.textContent||el.textContent.trim();
 if(!label||label.length>120)return;
 active=el;oldTitle=el.getAttribute('title');oldDescription=el.getAttribute('aria-describedby');el.removeAttribute('title');
 wait=setTimeout(()=>{
   if(!el.isConnected||active!==el||!el.getClientRects().length){hide();return;}
   tip.replaceChildren(document.createTextNode(label));if(el.dataset.shortcut){const k=document.createElement('kbd');k.textContent=el.dataset.shortcut;tip.append(k);}
   tip.hidden=false;
   if(typeof tip.showPopover==='function'){tip.setAttribute('popover','manual');try{tip.showPopover();}catch{tip.removeAttribute('popover');}}
   el.setAttribute('aria-describedby',[oldDescription,tip.id].filter(Boolean).join(' '));
   const r=el.getBoundingClientRect(),b=tip.getBoundingClientRect();tip.style.left=Math.max(8,Math.min(innerWidth-b.width-8,r.left+(r.width-b.width)/2))+'px';tip.style.top=Math.max(8,Math.min(innerHeight-b.height-8,r.top>b.height+12?r.top-b.height-6:r.bottom+6))+'px';
   requestAnimationFrame(()=>{if(active===el)tip.dataset.visible='true';});
 },350);
}
const target=e=>e.target instanceof Element?e.target.closest('button,summary,[role=button],a[aria-label]'):null;
document.addEventListener('pointerover',e=>{if(e.pointerType==='mouse')show(target(e));});
document.addEventListener('pointerout',e=>{if(active&&!active.contains(e.relatedTarget))hide();});
document.addEventListener('focusin',e=>{const el=target(e);if(el?.matches(':focus-visible'))show(el);});
document.addEventListener('focusout',hide);document.addEventListener('click',hide);
document.addEventListener('keydown',e=>{if(e.key==='Escape')hide();});window.addEventListener('resize',hide);window.addEventListener('scroll',hide,true);
