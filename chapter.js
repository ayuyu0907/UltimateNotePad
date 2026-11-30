/* UNP_CHAPTER10_V1 — folder and template dialogs, safe lifecycle mutations */
(() => {
  'use strict';
  function initChapter() {
    const $ = (s,root=document) => root.querySelector(s);
    const list = $('.note-list'), dialog = $('#unp-organize-dialog');
    if (!list || !dialog) return;
    const filter = $('#unp-folder-filter'), editor = $('#unp-note-organize');
    const noteId = editor?.dataset.noteId || '';
    const folderForm = $('#unp-folder-form'), templateForm = $('#unp-template-form');
    const forms = {folders:folderForm,templates:templateForm};
    const catalogs = {folders:$('#unp-folder-catalog'),templates:$('#unp-template-catalog')};
    const t = key => window.UNPSettings.translate(key);
    let state = {folders:[],templates:[],note:null}, busy=false, uncertain=false, opener=null, tab='folders';
    const editing = {folders:null,templates:null};
    const status = $('#unp-organize-status'), outside = $('#unp-chapter-status');
    let errorKey='';
    const dirty = () => {const s=$('#save-status');return !!s && s.dataset.state!=='saved';};
    const otherBusy=()=>list.getAttribute('aria-busy')==='true'||list.dataset.tagBusy==='true';
    function show(key='') {errorKey=key;status.textContent=key?t(key):'';if(outside)outside.textContent=dialog.open?'':status.textContent;}
    function element(tag,cls,text){const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n;}
    function button(key,action,id,danger=false){const b=element('button',danger?'unp-organize-danger':'',t(key));b.type='button';b.dataset.action=action;b.dataset.id=id;return b;}
    function reset(kind){editing[kind]=null;const f=forms[kind];f.reset();const b=$('[type=submit]',f);b.dataset.unpI18n='chapter.add';b.textContent=t('chapter.add');$('[data-organize-reset]',f).hidden=true;}
    function edit(kind,item){const f=forms[kind];editing[kind]=item.id;f.elements.name.value=item.name;if(kind==='templates'){f.elements.title.value=item.title;f.elements.content.value=item.content;}const b=$('[type=submit]',f);b.dataset.unpI18n='tag.save';b.textContent=t('tag.save');$('[data-organize-reset]',f).hidden=false;f.elements.name.focus();}
    function setTab(kind){tab=kind;for(const b of dialog.querySelectorAll('[data-organize-tab]'))b.setAttribute('aria-pressed',String(b.dataset.organizeTab===kind));$('#unp-folder-panel').hidden=kind!=='folders';$('#unp-template-panel').hidden=kind!=='templates';}
    function render(){for(const kind of ['folders','templates']){const nodes=state[kind].map(item=>{const row=element('div','unp-organize-row');const name=element('strong','',item.name);name.title=item.name;row.append(name);if(kind==='templates')row.append(button('chapter.use','use',item.id));row.append(button('tag.edit','edit',item.id),button('tag.delete','delete',item.id,true));return row;});catalogs[kind].replaceChildren(...nodes);if(!nodes.length)catalogs[kind].append(element('p','unp-tag-empty',t('chapter.empty')));}show(errorKey);}
    function setBusy(value){busy=value;if(value)list.dataset.chapterBusy='true';else delete list.dataset.chapterBusy;dialog.setAttribute('aria-busy',String(value));for(const b of dialog.querySelectorAll('button,input,textarea'))b.disabled=value||(uncertain&&b.id!=='unp-organize-close');if(!value&&!uncertain)$('#unp-copy-template').disabled=!$('#note-title');}
    async function json(url,options={}){const r=await fetch(url,{credentials:'same-origin',cache:'no-store',...options});const data=await r.json();if(!r.ok||!data.ok){const e=new Error(data.error||'database');e.rejected=[400,404,409].includes(r.status);throw e;}return data;}
    const post=(url,body,signal)=>json(url,{method:'POST',body,signal});
    async function load(signal){const url=new URL(dialog.dataset.stateUrl,location.href);if(noteId)url.searchParams.set('note_id',noteId);state=await json(url,{signal});if(!Array.isArray(state.folders)||!Array.isArray(state.templates))throw new Error('bad state');}
    function urlFor(kind,action,id){return dialog.dataset[`${kind}${action}`].replace('/0/',`/${encodeURIComponent(id)}/`);}
    async function refresh(signal){
      const url=new URL(location.href);url.hash='';const active=list.dataset.folderId||'0';
      const folder=active==='-1'||state.folders.some(f=>String(f.id)===active)?active:'0';
      url.searchParams.set('folder',folder);if(noteId)url.searchParams.set('id',noteId);
      const response=await fetch(url,{credentials:'same-origin',cache:'no-store',signal});if(!response.ok)throw new Error('refresh');
      const doc=new DOMParser().parseFromString(await response.text(),'text/html');const snap=$('.note-list',doc);
      if(!snap||snap.dataset.folderId!==folder||snap.dataset.view!==list.dataset.view||snap.dataset.tagId!==list.dataset.tagId||snap.dataset.favoriteOnly!==list.dataset.favoriteOnly)throw new Error('snapshot');
      const scroll=list.scrollTop;const nodes=[...snap.children].map(n=>document.importNode(n,true));
      for(const n of nodes){const a=$('.note-card',n);if(!a)continue;const active=n.dataset.unpNoteId===noteId;a.classList.toggle('active',active);if(active)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current');}
      list.replaceChildren(...nodes);list.dataset.folderId=folder;list.scrollTop=scroll;$('.unp-list-heading .count').textContent=String(list.querySelectorAll('.unp-note-row').length);
      const newFilter=$('#unp-folder-filter',doc);filter.replaceChildren(...[...newFilter.children].map(n=>document.importNode(n,true)));filter.value=folder;filter.dataset.applied=folder;for(const o of filter.querySelectorAll('[data-unp-i18n]'))o.textContent=t(o.dataset.unpI18n);const createFolder=$('form.dialog-form input[name=folder_id]');if(createFolder)createFolder.value=Number(folder)>0?folder:'0';
      const move=$('#unp-note-folder');if(move&&state.note){const zero=element('option','',t('chapter.unfiled'));zero.value='0';zero.dataset.unpI18n='chapter.unfiled';move.replaceChildren(zero,...state.folders.map(f=>{const n=element('option','',f.name);n.value=f.id;return n;}));move.value=String(state.note.folder_id||0);move.dataset.applied=move.value;}
      for(const a of document.querySelectorAll('.unp-favorite-filter a,.unp-view-nav a')){const u=new URL(a.href);u.searchParams.set('folder',folder);a.href=u;}
      if((new URL(location.href).searchParams.get('folder')||'0')!==folder)history.replaceState(history.state,'',url);
      window.UNPFormatDates?.(list);window.dispatchEvent(new Event('unp:tags-list-updated'));
    }
    async function run(action,refreshList=false){if(busy||uncertain||otherBusy()||list.dataset.tagUncertain==='true'||list.dataset.actionUncertain==='true')return;show();setBusy(true);const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),20000);try{const result=await action?.(controller.signal);if(result?.navigate){location.assign(result.navigate);return;}await load(controller.signal);if(refreshList)await refresh(controller.signal);render();}catch(e){if(e.rejected){show(e.message==='duplicate'?'chapter.duplicate':e.message==='invalid'?'chapter.invalid':'chapter.notFound');}else{console.warn('Chapter 10 state uncertain',e);uncertain=true;list.dataset.chapterUncertain='true';show('tag.error.uncertain');}}finally{clearTimeout(timer);setBusy(false);}}
    for(const b of document.querySelectorAll('[data-open-organize]'))b.addEventListener('click',()=>{if(busy||otherBusy()||dialog.open)return;opener=b;setTab(b.dataset.openOrganize);dialog.showModal();if(!uncertain){reset('folders');reset('templates');void run(null);}else show('tag.error.uncertain');});
    $('#unp-organize-close').addEventListener('click',()=>{if(!busy)dialog.close();});dialog.addEventListener('cancel',e=>{if(busy)e.preventDefault();});dialog.addEventListener('close',()=>{opener?.focus();show(errorKey);});
    for(const b of dialog.querySelectorAll('[data-organize-tab]'))b.addEventListener('click',()=>setTab(b.dataset.organizeTab));
    for(const kind of ['folders','templates']){
      const form=forms[kind];$('[data-organize-reset]',form).addEventListener('click',()=>reset(kind));
      form.addEventListener('submit',e=>{e.preventDefault();const body=new FormData(form);const endpoint=editing[kind]===null?dialog.dataset[`${kind}Create`]:urlFor(kind,'Update',editing[kind]);void run(async signal=>{await post(endpoint,body,signal);reset(kind);},kind==='folders');});
      catalogs[kind].addEventListener('click',e=>{const b=e.target.closest('button[data-action]');if(!b||busy||uncertain)return;const item=state[kind].find(x=>String(x.id)===b.dataset.id);if(!item)return;if(b.dataset.action==='edit'){edit(kind,item);return;}if(b.dataset.action==='delete'){if(!confirm(t(kind==='folders'?'chapter.deleteFolder':'chapter.deleteTemplate')))return;void run(async signal=>{await post(urlFor(kind,'Delete',item.id),new FormData(),signal);reset(kind);},kind==='folders');}if(b.dataset.action==='use'){if(dirty()){show('chapter.saveFirst');return;}const body=new FormData();if(Number(list.dataset.folderId)>0)body.set('folder_id',list.dataset.folderId);void run(async signal=>{const result=await post(urlFor(kind,'Use',item.id),body,signal);return {navigate:result.url};});}});
    }
    $('#unp-copy-template').addEventListener('click',()=>{if(!$('#note-title'))return;templateForm.elements.title.value=$('#note-title').value;templateForm.elements.content.value=$('#note-content').value;if(!templateForm.elements.name.value)templateForm.elements.name.value=$('#note-title').value.slice(0,60);});
    filter.dataset.applied=filter.value;filter.addEventListener('change',()=>{if(busy||otherBusy()){filter.value=filter.dataset.applied;return;}$('#note-search-form').requestSubmit();});
    const move=$('#unp-note-folder');if(move){move.dataset.applied=move.value;move.addEventListener('change',()=>{if(busy||otherBusy()||uncertain){move.value=move.dataset.applied;return;}const body=new FormData();body.set('folder_id',move.value);void run(signal=>post(move.dataset.url,body,signal),true).finally(()=>{move.value=move.dataset.applied;});});}
    for(const b of document.querySelectorAll('[data-chapter-action]'))b.addEventListener('click',()=>{if(busy||otherBusy()||uncertain)return;if(dirty()){show('chapter.saveFirst');return;}const action=b.dataset.chapterAction;if(['purge','empty'].includes(action)&&!confirm(t(action==='empty'?'chapter.emptyConfirm':'chapter.purgeConfirm')))return;const body=new FormData();if(action==='archive')body.set('is_archived',b.dataset.value);if(['purge','empty'].includes(action))body.set('confirm','1');void run(async signal=>{await post(b.dataset.url,body,signal);return {navigate:b.dataset.next};});});
    document.querySelector('#note-search-form')?.addEventListener('submit',e=>{if(busy||otherBusy())e.preventDefault();});
    document.querySelector('.sidebar-content')?.addEventListener('click',e=>{if(busy&&e.target.closest('a'))e.preventDefault();});
    document.querySelector('.delete-dialog-actions')?.addEventListener('submit',e=>{if(dirty()||busy||otherBusy()){e.preventDefault();alert(t('chapter.saveFirst'));}});
    window.addEventListener('unp:preferenceschange',()=>{if(dialog.open)render();else show(errorKey);});
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',initChapter,{once:true});else initChapter();
})();
