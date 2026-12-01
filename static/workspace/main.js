import {clearUtilityMemory} from './utilities.js';
import {$,$$,safe,initSettings,motion,node,btn,api,t,field,modal,showDialog} from './shared.js';
import {initNotes,leaveNotes} from './notes.js';
import {renderScreen,cancelTools,initTools} from './tools.js';
let screen='notes',busy=false;
async function show(which){if(busy||which===screen)return;busy=true;try{if(screen==='notes'&&!(await leaveNotes()))return;screen=which;$$('[data-screen]').forEach(b=>{if(b.dataset.screen===which)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current')});$('#notes-screen').hidden=which!=='notes';$('#tools-screen').hidden=which==='notes';if(which==='notes'){cancelTools();motion($('#notes-screen'));}else{await renderScreen(which)}}finally{busy=false}}
initSettings();initNotes();initTools();$$('[data-screen]').forEach(b=>b.onclick=()=>safe(()=>show(b.dataset.screen)));document.addEventListener('unp:preferenceschange',()=>{if(screen!=='notes')safe(()=>renderScreen(screen))});

$('#account-open').onclick=()=>safe(async()=>{const data=await api('/api/account');const d=$('#account-dialog');$('#account-body').replaceChildren(node('h3',{text:data.username}),node('a',{href:'/api/account/export',class:'primary',text:t('dataExport')}),btn('changePassword',()=>{d.close();modal('changePassword',[field('currentPassword','current','','password',{required:true,autocomplete:'current-password'}),field('newPassword','password','','password',{required:true,minlength:12,maxlength:256,autocomplete:'new-password'})],async values=>{if(!(await leaveNotes()))throw new Error('pleaseWait');await api('/api/account/password',values);clearUtilityMemory();location.replace('/login');});}),btn('logout',()=>safe(async()=>{if(!(await leaveNotes()))return;await api('/account/logout',{});clearUtilityMemory();location.replace('/login');})));showDialog(d);});

window.addEventListener('pageshow',event=>{if(event.persisted)location.reload();});
