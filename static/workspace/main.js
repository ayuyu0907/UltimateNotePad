import {$,$$,safe,initSettings,motion} from './shared.js';
import {initNotes,leaveNotes} from './notes.js';
import {renderScreen,cancelTools,initTools} from './tools.js';
let screen='notes',busy=false;
async function show(which){if(busy||which===screen)return;busy=true;try{if(screen==='notes'&&!(await leaveNotes()))return;screen=which;$$('[data-screen]').forEach(b=>{if(b.dataset.screen===which)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current')});$('#notes-screen').hidden=which!=='notes';$('#tools-screen').hidden=which==='notes';if(which==='notes'){cancelTools();motion($('#notes-screen'));}else{await renderScreen(which)}}finally{busy=false}}
initSettings();initNotes();initTools();$$('[data-screen]').forEach(b=>b.onclick=()=>safe(()=>show(b.dataset.screen)));document.addEventListener('unp:preferenceschange',()=>{if(screen!=='notes')safe(()=>renderScreen(screen))});
