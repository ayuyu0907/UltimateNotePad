import {$,node,btn,icon,t,api,safe,localDate,dateLabel,getPrefs} from './shared.js';
import {toolLabel} from './tools.js';
let generation=0;
export function cancelHome(){generation++;}
const quick=['discord','ansi','markdown','epoch','discordTime','converter','scratch','json'];
function section(title,...children){return node('section',{class:'home-card'},node('h2',{text:t(title)}),...children);}
function shortButton(key,description,onClick){return node('button',{class:'home-shortcut',type:'button',on:{click:onClick}},node('span',{class:'home-icon'},icon(key)),node('span',{class:'home-shortcut-text'},node('strong',{text:t(key)}),node('small',{text:t(description)})),icon('arrow'));}
function item(label,sub,action){return node('button',{type:'button',class:'home-item',on:{click:action}},node('span',{},node('strong',{text:label}),sub?node('small',{text:sub}):null),icon('arrow'));}
export async function renderHome(actions){
 const version=++generation,root=$('#home-screen'),day=localDate();
 const format=new Intl.DateTimeFormat(getPrefs().language==='ja'?'ja-JP':'en-US',{dateStyle:'full'});
 const header=node('header',{class:'home-header'},node('div',{},node('p',{class:'eyebrow',text:format.format(new Date())}),node('h1',{text:t('homeTitle')}),node('p',{class:'muted',text:t('homeDesc')})),btn('newNote',actions.newNote,{class:'primary',icon:'plus'}));
 const links=node('div',{class:'home-shortcuts'},...['notes','tasks','calendar','tools'].map(k=>shortButton(k,{notes:'homeNotesDesc',tasks:'homeTasksDesc',calendar:'homeCalendarDesc',tools:'homeToolsDesc'}[k],()=>actions.show(k))));
 const quickTools=section('quickTools',node('div',{class:'home-tool-links'},quick.map(k=>node('button',{type:'button',text:toolLabel(k),on:{click:()=>actions.tool(k)}}))),btn('browseTools',()=>actions.show('tools'),{class:'subtle',icon:'tools'}));
 const overview=node('div',{class:'home-overview','aria-busy':'true'},node('p',{class:'muted',text:t('loading')}));
 root.replaceChildren(header,node('section',{class:'home-quick'},node('h2',{text:t('quickAccess')}),links),quickTools,overview);
 try{
  const r=await api('/api/home?day='+encodeURIComponent(day));if(version!==generation||root.hidden)return;
  const noteItems=r.recent.map(n=>item(n.title,dateLabel(n.updated_at),()=>actions.note(n.id)));
  const taskItems=r.tasks.map(x=>item(x.title,x.due_date?`${t('due')}: ${x.due_date}`:'',()=>actions.show('tasks')));
  const eventItems=r.events.map(x=>item(x.title,x.event_time||'',()=>actions.show('calendar')));
  overview.replaceChildren(section('recentNotes',node('p',{class:'home-count',text:`${r.note_count} ${t('count')}`}),...(noteItems.length?noteItems:[node('p',{class:'empty',text:t('noNotes')})]),btn('openNotes',()=>actions.show('notes'),{class:'subtle'})),section('pendingTasks',node('p',{class:'home-count',text:r.task_count}),...(taskItems.length?taskItems:[node('p',{class:'empty',text:t('noItems')})]),btn('openTasks',()=>actions.show('tasks'),{class:'subtle'})),section('todayEvents',...(eventItems.length?eventItems:[node('p',{class:'empty',text:t('noEvents')})]),btn('openCalendar',()=>actions.show('calendar'),{class:'subtle'})));
 }catch(e){if(version!==generation||root.hidden)return;overview.replaceChildren(node('p',{class:'muted',text:t(e.message)}),btn('homeReload',()=>safe(()=>renderHome(actions))));}
 finally{overview.setAttribute('aria-busy','false');}
}
