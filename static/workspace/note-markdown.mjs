import {marked, Renderer} from './vendor/marked.mjs';
import {t} from './shared.js';

const allowed = new Set('P BR HR H1 H2 H3 H4 H5 H6 STRONG EM DEL BLOCKQUOTE PRE CODE UL OL LI TABLE THEAD TBODY TR TH TD A INPUT'.split(' '));
export function renderMarkdown(source, target) {
  // Parse into inert template. Only freshly created allowlisted nodes enter the document.
  const template = document.createElement('template');
  const renderer=new Renderer();
  renderer.html=token=>token.text.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
  template.innerHTML=marked.parse(source,{gfm:true,breaks:true,async:false,renderer});
  function copy(n, parent) {
    if(n.nodeType===3){parent.append(document.createTextNode(n.data));return;}
    if(n.nodeType!==1)return;
    if(!allowed.has(n.tagName)){parent.append(document.createTextNode(n.tagName==='IMG' ? n.getAttribute('alt')||'' : n.textContent));return;}
    const el=document.createElement(n.tagName.toLowerCase());
    if(n.tagName==='A'){
      try {const url=new URL(n.getAttribute('href'));if(['https:','http:','mailto:'].includes(url.protocol)){el.href=url.href;el.target='_blank';el.rel='noopener noreferrer';}}
      catch {}
    }
    if(n.tagName==='INPUT'){if(n.type!=='checkbox')return;el.type='checkbox';el.disabled=true;el.checked=n.hasAttribute('checked');}
    if(n.tagName==='OL'&&/^\d{1,9}$/.test(n.getAttribute('start')||''))el.start=Number(n.getAttribute('start'));
    if(['TH','TD'].includes(n.tagName)&&['left','center','right'].includes(n.getAttribute('align')))el.style.textAlign=n.getAttribute('align');
    for(const child of n.childNodes)copy(child,el);
    parent.append(el);
  }
  const fragment=document.createDocumentFragment();
  for(const child of template.content.childNodes)copy(child,fragment);
  target.replaceChildren(fragment);
}

export function formatSelection(value,start,end,kind){
  const pairs={bold:['**','**'],italic:['*','*'],strike:['~~','~~'],code:['`','`'],link:['[','](https://example.com)'],fence:['```\n','\n```']};
  if(pairs[kind]){
    const [a,b]=pairs[kind],s=value.slice(start,end);
    if(s.startsWith(a)&&s.endsWith(b)&&s.length>=a.length+b.length)return {value:value.slice(0,start)+s.slice(a.length,-b.length)+value.slice(end),start,end:end-a.length-b.length};
    if(value.slice(Math.max(0,start-a.length),start)===a&&value.slice(end,end+b.length)===b)return {value:value.slice(0,start-a.length)+s+value.slice(end+b.length),start:start-a.length,end:end-a.length};
    return {value:value.slice(0,start)+a+s+b+value.slice(end),start:start+a.length,end:end+a.length};
  }
  const prefixes={h1:'# ',h2:'## ',h3:'### ',bullet:'- ',ordered:'1. ',task:'- [ ] ',quote:'> '};
  if(kind==='rule'){const insertion='\n\n---\n\n';return {value:value.slice(0,start)+insertion+value.slice(end),start:start+insertion.length,end:start+insertion.length};}
  const prefix=prefixes[kind];if(!prefix)return {value,start,end};
  const from=start===0?0:value.lastIndexOf('\n',start-1)+1;
  const until=value.indexOf('\n',end>start&&value[end-1]==='\n'?end-1:end);
  const to=until<0?value.length:until;
  const lines=value.slice(from,to).split('\n');
  const remove=lines.every(l=>l.startsWith(prefix));
  const changed=lines.map(l=>remove?l.slice(prefix.length):prefix+(/^h[123]$/.test(kind)?l.replace(/^#{1,6}\s+/,''):l)).join('\n');
  return {value:value.slice(0,from)+changed+value.slice(to),start:from,end:from+changed.length};
}

export function headingTokens(source){
 let cursor=0;const headings=[];
 for(const token of marked.lexer(source,{gfm:true})){
  const raw=token.raw||'';const found=raw?source.indexOf(raw,cursor):-1;const start=found<0?cursor:found;
  if(token.type==='heading')headings.push({...token,sourceOffset:start});
  cursor=Math.min(source.length,start+raw.length);
 }
 return headings;
}
const labels={bold:['B','mdBold'],italic:['I','mdItalic'],strike:['S','mdStrike'],h1:['H1','mdH1'],h2:['H2','mdH2'],h3:['H3','mdH3'],bullet:['≡','mdBullet'],ordered:['1.','mdOrdered'],task:['✓','mdTask'],quote:['❝','mdQuote'],code:['<>','mdCode'],fence:['{}','mdFence'],link:['↗','mdLink'],rule:['—','mdRule']};
export function localizeMarkdown(form){
 if(!form)return;
 const toolbar=form.querySelector('.note-md-toolbar');if(!toolbar)return;
 toolbar.setAttribute('aria-label',t('formatting'));
 for(const b of toolbar.querySelectorAll('[data-format]')){const label=t(labels[b.dataset.format][1]);b.setAttribute('aria-label',label);b.dataset.tip=label;const text=b.querySelector('.format-label');if(text)text.textContent=label;}
 for(const b of toolbar.querySelectorAll('[data-mode]')){const key={edit:'mdEdit',split:'mdSplit',preview:'mdPreview'}[b.dataset.mode];b.textContent=t(key);b.setAttribute('aria-label',t(key));b.dataset.tip=t(key);}
 const more=toolbar.querySelector('.md-more summary');if(more){more.setAttribute('aria-label',t('formatMore'));more.dataset.tip=t('formatMore');}
 const preview=form.querySelector('.note-md-preview');if(preview){preview.setAttribute('aria-label',t('mdPreview'));if(!form.querySelector('textarea').value)preview.textContent=t('mdEmpty');}
}
let mode='edit';
export function mountMarkdown(body,form){
  const toolbar=document.createElement('div');toolbar.className='note-md-toolbar';toolbar.setAttribute('role','group');toolbar.setAttribute('aria-label',t('formatting'));
  const controls=document.createElement('div');controls.className='note-md-buttons';
  const modes=document.createElement('div');modes.className='note-md-modes';
  const preview=document.createElement('div');preview.className='note-md-preview';preview.setAttribute('aria-label',t('mdPreview'));
  preview.tabIndex=0;
  function button(text,title,handler){const b=document.createElement('button');b.type='button';b.textContent=text;b.dataset.tip=title;b.setAttribute('aria-label',title);b.addEventListener('pointerdown',e=>{if(e.pointerType==='mouse')e.preventDefault()});b.addEventListener('click',handler);return b;}
  let timer;
  function refresh(){clearTimeout(timer);if(!preview.hidden){try{renderMarkdown(body.value,preview);}catch{preview.textContent=body.value;}if(!body.value)preview.textContent=t('mdEmpty');}}
  function apply(kind){
    if(body.disabled)return;
    const r=formatSelection(body.value,body.selectionStart,body.selectionEnd,kind);
    if(r.value.length>body.maxLength)return;
    // A single replacement via the native editor preserves undo on supporting browsers.
    const old=body.value;let left=0,right=0;while(left<old.length&&left<r.value.length&&old[left]===r.value[left])left++;
    while(right<old.length-left&&right<r.value.length-left&&old[old.length-1-right]===r.value[r.value.length-1-right])right++;
    body.focus();body.setSelectionRange(left,old.length-right);
    const replacement=r.value.slice(left,r.value.length-right);
    if(!document.execCommand?.('insertText',false,replacement)||body.value!==r.value){body.value=r.value;body.dispatchEvent(new Event('input',{bubbles:true}));}
    body.setSelectionRange(r.start,r.end);refresh();
  }
  const more=document.createElement('details');more.className='md-more';const summary=document.createElement('summary');summary.textContent='⋯';summary.setAttribute('aria-label',t('formatMore'));more.append(summary);const extra=document.createElement('div');more.append(extra);
  for(const [key,[short,labelKey]] of Object.entries(labels)){
    const label=t(labelKey),b=button(short,label,()=>apply(key));b.dataset.format=key;
    if(key==='bold')b.style.fontWeight='800';if(key==='italic')b.style.fontStyle='italic';if(key==='strike')b.style.textDecoration='line-through';
    if(key==='bold'||key==='italic'){const k=key==='bold'?'B':'I';b.dataset.shortcut='Ctrl+'+k;b.setAttribute('aria-keyshortcuts','Control+'+k+' Meta+'+k);}
    if(['bold','italic','strike','h1','h2','bullet','task'].includes(key))controls.append(b);else{const symbol=document.createElement('span');symbol.textContent=short;symbol.setAttribute('aria-hidden','true');const text=document.createElement('span');text.className='format-label';text.textContent=label;b.replaceChildren(symbol,text);extra.append(b);b.addEventListener('click',()=>{more.open=false;});}
  }
  form.addEventListener('keydown',e=>{if(e.key==='Escape'&&more.open){more.open=false;summary.focus();}});
  toolbar.addEventListener('focusout',e=>{if(more.open&&!more.contains(e.relatedTarget)&&e.relatedTarget!==body)more.open=false;});
  form.addEventListener('click',e=>{if(more.open&&!more.contains(e.target))more.open=false;});
  controls.append(more);
  const modeButtons=[];
  function setMode(next){mode=next;body.hidden=next==='preview';controls.hidden=body.hidden;preview.hidden=next==='edit';form.dataset.markdownMode=next;for(const b of modeButtons)b.setAttribute('aria-pressed',String(b.dataset.mode===next));refresh();form.dispatchEvent(new CustomEvent('unp:markdownmode',{bubbles:true,detail:next}));}
  for(const [key,label] of [['edit',t('mdEdit')],['split',t('mdSplit')],['preview',t('mdPreview')]]){const b=button(label,label,()=>setMode(key));b.dataset.mode=key;modeButtons.push(b);modes.append(b);}
  toolbar.append(controls,modes);
  // Keep the original textarea and form structure so autosave and guards remain unchanged.
  body.before(toolbar);body.after(preview);
  body.addEventListener('input',()=>{clearTimeout(timer);timer=setTimeout(refresh,100)});
  body.addEventListener('keydown',e=>{if((e.ctrlKey||e.metaKey)&&!e.altKey&&!e.shiftKey&&['b','i'].includes(e.key.toLowerCase())){e.preventDefault();apply(e.key.toLowerCase()==='b'?'bold':'italic');}});
  localizeMarkdown(form);setMode(mode);
}
