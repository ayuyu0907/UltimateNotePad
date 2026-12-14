import {marked, Renderer} from './vendor/marked.mjs';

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

export function headingTokens(source){return marked.lexer(source,{gfm:true}).filter(t=>t.type==='heading');}
const labels={bold:['B','太文字'],italic:['𝑰','斜体'],strike:['S','取り消し線'],h1:['H1','見出し'],h2:['H2','小見出し'],h3:['H3','小見出し 3'],bullet:['•','箇条書き'],ordered:['1.','番号付き'],task:['☑','チェックリスト'],quote:['❝','引用'],code:['<>','コード'],fence:['{}','コードブロック'],link:['↗','リンク'],rule:['—','区切り線']};
let mode='edit';
export function mountMarkdown(body,form){
  const toolbar=document.createElement('div');toolbar.className='note-md-toolbar';toolbar.setAttribute('role','group');toolbar.setAttribute('aria-label','文字装飾');
  const controls=document.createElement('div');controls.className='note-md-buttons';
  const modes=document.createElement('div');modes.className='note-md-modes';
  const preview=document.createElement('div');preview.className='note-md-preview';preview.setAttribute('aria-label','Markdownプレビュー');
  preview.tabIndex=0;
  function button(text,title,handler){const b=document.createElement('button');b.type='button';b.textContent=text;b.title=title;b.setAttribute('aria-label',title);b.addEventListener('pointerdown',e=>{if(e.pointerType==='mouse')e.preventDefault()});b.addEventListener('click',handler);return b;}
  let timer;
  function refresh(){clearTimeout(timer);if(!preview.hidden){try{renderMarkdown(body.value,preview);}catch{preview.textContent=body.value;}if(!body.value)preview.textContent='プレビューする内容がありません。';}}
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
  const more=document.createElement('details');more.className='md-more';const summary=document.createElement('summary');summary.textContent='⋯';summary.setAttribute('aria-label','その他の装飾 / More formatting');more.append(summary);const extra=document.createElement('div');more.append(extra);
  for(const [key,[short,label]] of Object.entries(labels)){
    const b=button(short,label,()=>apply(key));if(key==='bold')b.style.fontWeight='800';if(key==='strike')b.style.textDecoration='line-through';b.dataset.format=key;if(key==='bold'||key==='italic')b.setAttribute('aria-label',label+' (Ctrl+'+(key==='bold'?'B':'I')+')');if(key==='task')b.textContent='✓';if(['bold','italic','strike','h1','h2','bullet','task'].includes(key))controls.append(b);else{extra.append(b);b.addEventListener('click',()=>{more.open=false})}
  }
  controls.append(more);
  const modeButtons=[];
  function setMode(next){mode=next;body.hidden=next==='preview';controls.hidden=body.hidden;preview.hidden=next==='edit';form.dataset.markdownMode=next;for(const b of modeButtons)b.setAttribute('aria-pressed',String(b.dataset.mode===next));refresh();}
  for(const [key,label] of [['edit','編集'],['split','分割'],['preview','プレビュー']]){const b=button(label,label,()=>setMode(key));b.dataset.mode=key;modeButtons.push(b);modes.append(b);}
  toolbar.append(controls,modes);
  // Keep the original textarea and form structure so autosave and guards remain unchanged.
  body.before(toolbar);body.after(preview);
  body.addEventListener('input',()=>{clearTimeout(timer);timer=setTimeout(refresh,100)});
  body.addEventListener('keydown',e=>{if((e.ctrlKey||e.metaKey)&&!e.altKey&&!e.shiftKey&&['b','i'].includes(e.key.toLowerCase())){e.preventDefault();apply(e.key.toLowerCase()==='b'?'bold':'italic');}});
  setMode(mode);
}
