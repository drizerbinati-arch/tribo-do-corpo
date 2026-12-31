"use client";
import {useEffect,useRef,useState} from "react";
import {Bell,CalendarDays,Check,CheckCircle2,ChevronLeft,ChevronRight,Clock3,Gift,History,MessageCircle,Phone,RefreshCw,Search,ShieldCheck,UserRound,Users,Wallet} from "lucide-react";
import {Modal} from "./gym-forms";
import {prettyDate,today} from "@/lib/gym";
import {normalizePhone,validBirthday,validBirthDate,hasPermission,eventKey,suggestedMessage,purposes,type ContactPreference,type ContactEvent,type Reminder,type RelationshipStudent,type RelationshipDashboard} from "@/lib/relationships";

async function api<T>(path="",body?:Record<string,unknown>){
 const r=await fetch("/api/relationships"+path,body?{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)}:{cache:"no-store"});
 const j=await r.json();if(!r.ok)throw Error(j.error||"Não foi possível consultar o relacionamento.");return j as T;
}
const showPhone=(p:string)=>p?"+"+p:"Não informado";
const when=(v:string|null)=>v?new Intl.DateTimeFormat("pt-BR",{timeZone:"America/Sao_Paulo",dateStyle:"short",timeStyle:"short"}).format(new Date(v)):"";
const normal=(s:string)=>s.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().trim();
const reminderText=(r:Reminder)=>r.days===0?"Hoje":r.days<0?`${Math.abs(r.days)} dia(s) em atraso`:r.days===1?"Amanhã":`Em ${r.days} dias`;
const months=["Janeiro","Fevereiro","Março","Abril","Maio","Junho","Julho","Agosto","Setembro","Outubro","Novembro","Dezembro"];
function ConsentBadge({allowed}:{allowed:boolean}){return <span className={"crm-badge "+(allowed?"yes":"no")}>{allowed?<ShieldCheck size={14}/>:<Clock3 size={14}/>} {allowed?"Autorizado":"Sem autorização"}</span>}
function EventBadge({event}:{event?:ContactEvent}){return <span className={"crm-badge "+(event?.sentAt?"yes":event?"ready":"plain")}>{event?.sentAt?<CheckCircle2 size={14}/>:event?<MessageCircle size={14}/>:<Clock3 size={14}/>} {event?.sentAt?"Envio informado":event?"Preparado":"Pendente"}</span>}

export function ContactForm({contact,studentId,student,readOnly=false,onSaved}:{contact:ContactPreference;studentId:string;student:boolean;readOnly?:boolean;onSaved:(value:ContactPreference)=>void}){
 const [phone,setPhone]=useState(contact.phone?"+"+contact.phone:""),[month,setMonth]=useState(contact.birthMonth),[day,setDay]=useState(contact.birthDay),[birthday,setBirthday]=useState(contact.birthdayAllowed),[renewal,setRenewal]=useState(contact.renewalAllowed),[busy,setBusy]=useState(false),[error,setError]=useState(""),[notice,setNotice]=useState("");
 const [year,setYear]=useState(contact.birthYear?String(contact.birthYear):"");
 const [base,setBase]=useState(contact),lock=useRef(false);
 const normalized=normalizePhone(phone),changed=normalized!==base.phone,disabled=busy||readOnly;
 const allowedPhone=!!normalized;
 function changePhone(v:string){setPhone(v);if(normalizePhone(v)!==base.phone){setBirthday(false);setRenewal(false)}setNotice("")}
 async function save(e:React.FormEvent){
  e.preventDefault();if(lock.current||readOnly)return;
  if(normalized===null){setError("Informe um número com DDD, ou código internacional (+).");return}
  if(!validBirthday(month,day)){setError("Selecione dia e mês válidos, ou deixe os dois em branco.");return}
  if(!validBirthDate(month,day,year?Number(year):null,today())){setError("Confira a data de nascimento. O ano é opcional.");return}
  if(!normalized&&(birthday||renewal)){setError("Informe o WhatsApp antes de autorizar.");return}
  lock.current=true;setBusy(true);setError("");setNotice("");
  try{
   const result=await api<{contact:ContactPreference}>("",{action:"contact",studentId,phone,birthMonth:month,birthDay:day,birthYear:year?Number(year):null,birthdayAllowed:birthday,renewalAllowed:renewal,version:base.version});
   setBase(result.contact);setYear(result.contact.birthYear?String(result.contact.birthYear):"");setPhone(result.contact.phone?"+"+result.contact.phone:"");setBirthday(result.contact.birthdayAllowed);setRenewal(result.contact.renewalAllowed);setMonth(result.contact.birthMonth);setDay(result.contact.birthDay);setNotice("Preferências salvas.");onSaved(result.contact);
  }catch(e){setError((e as Error).message)}finally{setBusy(false);lock.current=false}
 }
 return <form className="crm-contact-form" onSubmit={save}>
  <div className="crm-fields"><label>WhatsApp com DDD<input type="tel" autoComplete="tel" maxLength={48} value={phone} disabled={disabled} placeholder="(16) 99999-9999" onChange={e=>changePhone(e.target.value)}/><small>{normalized?showPhone(normalized):"Opcional. Para outro país, use + e o código do país."}</small></label><div className="crm-birthday-fields"><label>Dia do aniversário<select value={day??""} disabled={disabled} onChange={e=>setDay(e.target.value?Number(e.target.value):null)}><option value="">Dia</option>{Array.from({length:31},(_,i)=><option key={i+1} value={i+1}>{i+1}</option>)}</select></label><label>Mês do aniversário<select value={month??""} disabled={disabled} onChange={e=>setMonth(e.target.value?Number(e.target.value):null)}><option value="">Mês</option>{months.map((m,i)=><option key={m} value={i+1}>{m}</option>)}</select></label></div></div>
  <label className="rg-year">Ano de nascimento (opcional)<input inputMode="numeric" pattern="[0-9]{4}" maxLength={4} placeholder="AAAA" disabled={disabled} value={year} onChange={e=>{setYear(e.target.value);setNotice("")}}/></label>
  <div className="crm-consent-head"><ShieldCheck size={21}/><div><h3>Autorizações de contato</h3><p>{student?"Escolha quais mensagens deseja receber da Tribo do Corpo Academia neste número. Ao autorizar, confirme que você pode receber mensagens neste número. É opcional e pode ser alterado a qualquer momento.":"Somente o aluno pode conceder uma autorização no próprio portal. A administração pode revogá-la."}</p></div></div>
  <label className="crm-permission"><span className="crm-purpose-icon"><Gift size={20}/></span><span><strong>Mensagens de aniversário</strong><small>Felicitações personalizadas da academia.{base.birthdayConsentAt?" Autorizada em "+when(base.birthdayConsentAt)+".":""}</small></span><input type="checkbox" checked={birthday} disabled={disabled||!allowedPhone||!student&&(!base.birthdayAllowed||changed)} onChange={e=>{setBirthday(e.target.checked);setNotice("")}} aria-label="Autorizar mensagens de aniversário"/></label>
  <label className="crm-permission"><span className="crm-purpose-icon"><CalendarDays size={20}/></span><span><strong>Lembretes de renovação</strong><small>Informações sobre o vencimento e a renovação do seu plano.{base.renewalConsentAt?" Autorizada em "+when(base.renewalConsentAt)+".":""}</small></span><input type="checkbox" checked={renewal} disabled={disabled||!allowedPhone||!student&&(!base.renewalAllowed||changed)} onChange={e=>{setRenewal(e.target.checked);setNotice("")}} aria-label="Autorizar lembretes de renovação"/></label>
  {changed&&<p className="crm-info">{student?"Ao alterar o número, confirme novamente somente as opções que deseja autorizar.":"Alterar o número revoga as autorizações anteriores. O aluno deve autorizar novamente."}</p>}
  {student&&<p className="helper">O aniversário e o telefone são opcionais. Desativar uma opção não altera seu plano, treino ou acesso ao portal.</p>}
  {error&&<p className="formerror" role="alert">{error}</p>}{notice&&<p className="club-success" role="status"><Check size={16}/>{notice}</p>}
  {!readOnly&&<div className="crm-form-actions">{student&&(birthday||renewal)&&<button type="button" className="btn outline" disabled={busy} onClick={()=>{setBirthday(false);setRenewal(false);setNotice("");}}>Desmarcar autorizações</button>}<button className="btn lime" disabled={busy} type="submit"><Check size={17}/>{busy?"Salvando…":"Salvar preferências"}</button></div>}
 </form>
}

export function StudentContactPreferences({studentId,preview}:{studentId:string;preview:boolean}){
 const [info,setInfo]=useState<{studentId:string;name:string;contact:ContactPreference;preview:boolean}|null>(null),[error,setError]=useState(""),[loading,setLoading]=useState(true);
 const requestId=useRef(0);
 async function load(){const seq=++requestId.current;setLoading(true);setError("");try{const v=await api<typeof info>("?portal=1&student="+encodeURIComponent(studentId));if(seq===requestId.current)setInfo(v)}catch(e){if(seq===requestId.current)setError((e as Error).message)}finally{if(seq===requestId.current)setLoading(false)}}
 useEffect(()=>{void load();return()=>{requestId.current++}},[studentId]);
 return <section className="crm-layout"><div className="crm-hero"><div><span>Meu portal</span><h2>Contato e preferências</h2><p>Controle quais mensagens você deseja receber pelo WhatsApp.</p></div><ShieldCheck size={38}/></div>
 {error&&<div className="card crm-empty" role="alert">{error}<button className="btn outline compact" onClick={()=>void load()}>Tentar novamente</button></div>}
 {loading&&!info&&<div className="card crm-empty">Carregando preferências…</div>}
 {info&&<section className="card crm-portal-card">{(preview||info.preview)&&<p className="crm-info">Prévia administrativa: somente o aluno pode autorizar mensagens nesta tela.</p>}<ContactForm key={info.studentId} contact={info.contact} studentId={info.studentId} student readOnly={preview||info.preview} onSaved={v=>setInfo(x=>x?{...x,contact:v}:x)}/></section>}
 </section>
}

function ContactDialog({student,onClose,onSaved}:{student:RelationshipStudent;onClose:()=>void;onSaved:()=>Promise<void>}){
 return <Modal title={"Contato de "+student.name} subtitle="Cadastro de contato e autorizações" onClose={onClose}><div className="modalbody"><ContactForm contact={student.contact} studentId={student.id} student={false} onSaved={()=>void onSaved()}/></div></Modal>
}
function MessageDialog({student,reminder,event,onClose,onSaved}:{student:RelationshipStudent;reminder:Reminder;event?:ContactEvent;onClose:()=>void;onSaved:()=>Promise<void>}){
 const [message,setMessage]=useState(()=>suggestedMessage(student,reminder)),[draft,setDraft]=useState(event?.draftId||""),[sent,setSent]=useState(!!event?.sentAt),[busy,setBusy]=useState(false),[error,setError]=useState(""),[notice,setNotice]=useState(""),[blocked,setBlocked]=useState(false);
 const lock=useRef(false),authorized=hasPermission(student.contact,reminder.purpose);
 async function openWhatsApp(sameTab=false){
  if(lock.current||sent||!authorized||!message.trim())return;
  let popup:Window|null=null;
  if(!sameTab){popup=window.open("about:blank","_blank");if(!popup){setBlocked(true);setError("O navegador bloqueou a nova aba. Permita pop-ups ou use a opção de abrir nesta aba.");return}popup.opener=null}
  lock.current=true;setBusy(true);setError("");setNotice("");setBlocked(false);
  try{
   const result=await api<{url:string;draftId:string}>("",{action:"prepare",studentId:student.id,purpose:reminder.purpose,eventDay:reminder.eventDay,message});
   setDraft(result.draftId);
   if(sameTab){location.assign(result.url);return}
   if(!popup||popup.closed){setNotice("Mensagem preparada, mas a aba foi fechada. Abra novamente para enviar.")}
   else{popup.location.replace(result.url);setNotice("WhatsApp aberto com a mensagem pronta. O envio deve ser feito por você.")}
   await onSaved();
  }catch(e){popup?.close();setError((e as Error).message)}finally{setBusy(false);lock.current=false}
 }
 async function markSent(){
  if(!draft||lock.current||sent||!window.confirm("Confirma que você efetivamente enviou esta mensagem pelo WhatsApp? O sistema não verifica a entrega."))return;
  lock.current=true;setBusy(true);setError("");
  try{await api("",{action:"sent",draftId:draft});setSent(true);setNotice("Envio manual registrado.");await onSaved()}catch(e){setError((e as Error).message)}finally{setBusy(false);lock.current=false}
 }
 return <Modal title={purposes[reminder.purpose]+" · "+student.name} subtitle={prettyDate(reminder.eventDay,true)} onClose={()=>{if(!busy)onClose()}}><div className="modalbody crm-message-dialog">
  <div className="crm-recipient"><span className="crm-purpose-icon"><UserRound size={22}/></span><div><strong>{student.name}</strong><small>{showPhone(student.contact.phone)} · {student.unit||"Sem unidade"}</small></div><ConsentBadge allowed={authorized}/></div>
  {!authorized&&<p className="crm-info">Este aluno não autorizou mensagens desta finalidade. Oriente-o a atualizar as preferências no portal.</p>}
  <label className="crm-message-label">Mensagem personalizada<textarea rows={7} value={message} maxLength={1500} disabled={busy||sent||!authorized} onChange={e=>setMessage(e.target.value)}/><small>{message.length}/1500 caracteres · use apenas o assunto autorizado</small></label>
  <p className="helper">A mensagem será aberta no WhatsApp para revisão e envio manual. Não inclua informações de saúde ou financeiras sensíveis. O sistema não envia nem confirma a entrega.</p>
  {error&&<p className="formerror" role="alert">{error}</p>}{notice&&<p className="club-success" role="status">{notice}</p>}
  <div className="crm-form-actions">
   {!sent&&authorized&&<button className="btn lime crm-whatsapp" disabled={busy||!message.trim()} onClick={()=>void openWhatsApp()}><MessageCircle size={19}/>{busy?"Aguarde…":draft?"Abrir WhatsApp novamente":"Abrir WhatsApp"}</button>}
   {blocked&&authorized&&!sent&&<button className="btn outline" disabled={busy} onClick={()=>void openWhatsApp(true)}>Abrir nesta aba</button>}
   {draft&&!sent&&<button className="btn outline" disabled={busy} onClick={()=>void markSent()}><Check size={18}/> Registrar envio manual</button>}
   {sent&&<span className="crm-badge yes"><CheckCircle2 size={16}/> Envio informado</span>}
  </div>
 </div></Modal>
}

type Tab="birthday"|"renewal"|"contacts"|"history";
export function RelationshipManager({seedStudentId}:{seedStudentId?:string}){
 const [data,setData]=useState<RelationshipDashboard|null>(null),[error,setError]=useState(""),[loading,setLoading]=useState(true),[tab,setTab]=useState<Tab>(seedStudentId?"contacts":"birthday"),[range,setRange]=useState("7"),[filter,setFilter]=useState("pending"),[search,setSearch]=useState(""),[unit,setUnit]=useState(""),[page,setPage]=useState(0);
 const [contactId,setContactId]=useState<string|null>(seedStudentId||null),[message,setMessage]=useState<Reminder|null>(null),[marking,setMarking]=useState("");
 const seq=useRef(0),markLock=useRef(false);
 async function load(){const n=++seq.current;setLoading(true);try{const v=await api<RelationshipDashboard>();if(n===seq.current){setData(v);setError("")}}catch(e){if(n===seq.current)setError((e as Error).message)}finally{if(n===seq.current)setLoading(false)}}
 useEffect(()=>{void load();const refresh=()=>void load();window.addEventListener("focus",refresh);const t=setInterval(refresh,60000);return()=>{seq.current++;window.removeEventListener("focus",refresh);clearInterval(t)}},[]);
 useEffect(()=>{if(seedStudentId){setContactId(seedStudentId);setTab("contacts")}},[seedStudentId]);
 const students=data?.students||[],byId=new Map(students.map(s=>[s.id,s])),events=data?.events||[],byKey=new Map(events.map(e=>[eventKey(e.studentId,e.purpose,e.eventDay),e]));
 const related=(r:Reminder)=>byKey.get(eventKey(r.studentId,r.purpose,r.eventDay));
 const pending=(r:Reminder)=>!related(r)?.sentAt;
 const reminders=data?.reminders||[],kpis=[{label:"Aniversários hoje",value:reminders.filter(r=>r.purpose==="birthday"&&r.days===0&&pending(r)).length,icon:Gift,click:()=>{choose("birthday");setRange("0")}},{label:"Renovações · 7 dias",value:reminders.filter(r=>r.purpose==="renewal"&&r.days>=0&&r.days<=7&&pending(r)).length,icon:CalendarDays,click:()=>{choose("renewal");setRange("7")}},{label:"Renovações atrasadas",value:reminders.filter(r=>r.purpose==="renewal"&&r.days<0&&pending(r)).length,icon:Wallet,click:()=>{choose("renewal");setRange("overdue")}},{label:"Com WhatsApp autorizado",value:students.filter(s=>hasPermission(s.contact,"birthday")||hasPermission(s.contact,"renewal")).length,icon:ShieldCheck,click:()=>{choose("contacts");setFilter("authorized")}}];
 function choose(t:Tab){setTab(t);setRange("7");setFilter(t==="contacts"||t==="history"?"all":"pending");setPage(0)}
 const matches=(s:RelationshipStudent)=>normal(s.name+" "+s.unit).includes(normal(search))&&(!unit||s.unit===unit);
 const units=[...new Set(students.map(s=>s.unit).filter(Boolean))].sort();
 const reminderRows=reminders.filter(r=>r.purpose===tab&&byId.has(r.studentId)&&matches(byId.get(r.studentId)!)&&(range==="overdue"?r.days<0:range==="0"?r.days===0:range==="all30"?r.days<=30:r.days>=0&&r.days<=Number(range))&&(filter==="all"||filter==="pending"&&pending(r)||filter==="unauthorized"&&pending(r)&&!r.authorized||filter==="sent"&&!pending(r)));
 const contactRows=students.filter(s=>matches(s)&&(filter==="all"||filter==="authorized"&&(hasPermission(s.contact,"birthday")||hasPermission(s.contact,"renewal"))||filter==="unauthorized"&&!hasPermission(s.contact,"birthday")&&!hasPermission(s.contact,"renewal")||filter==="incomplete"&&(!s.contact.phone||s.contact.birthMonth===null||s.contact.birthDay===null)));
 const historyRows=events.filter(e=>byId.has(e.studentId)&&matches(byId.get(e.studentId)!)&&(filter==="all"||filter==="prepared"&&!e.sentAt||filter==="sent"&&!!e.sentAt));
 const size=tab==="contacts"?contactRows.length:tab==="history"?historyRows.length:reminderRows.length,maxPage=Math.max(0,Math.ceil(size/25)-1),p=Math.min(page,maxPage),slice=<T,>(a:T[])=>a.slice(p*25,p*25+25);
 async function mark(e:ContactEvent){
  if(markLock.current||e.sentAt||!window.confirm("Você efetivamente enviou esta mensagem pelo WhatsApp? O registro não é confirmação de entrega."))return;
  markLock.current=true;setMarking(e.draftId);setError("");
  try{await api("",{action:"sent",draftId:e.draftId});await load()}catch(e){setError((e as Error).message)}finally{setMarking("");markLock.current=false}
 }
 const contact=contactId?byId.get(contactId):undefined,msgStudent=message?byId.get(message.studentId):undefined;
 return <div className="crm-layout">
  <section className="crm-hero"><div><span>{data?prettyDate(data.day,true):"Relacionamento"}</span><h2>Cuide de cada aluno</h2><p>Acompanhe aniversários e renovações. Envie mensagens individuais somente com autorização.</p></div><MessageCircle size={42}/></section>
  {error&&<p className="formerror" role="alert">{error} <button className="textbtn" onClick={()=>void load()}>Atualizar</button></p>}
  <div className="crm-kpis">{kpis.map(k=><button key={k.label} className="card crm-kpi" onClick={k.click}><k.icon size={23}/><div><small>{k.label}</small><strong>{data?k.value:"—"}</strong></div></button>)}</div>
  <section className="card crm-list"><nav className="crm-tabs" aria-label="Central de relacionamento">{([{key:"birthday",label:"Aniversários",icon:Gift},{key:"renewal",label:"Renovações",icon:CalendarDays},{key:"contacts",label:"Contatos",icon:Users},{key:"history",label:"Histórico",icon:History}] as const).map(t=><button key={t.key} aria-pressed={tab===t.key} onClick={()=>choose(t.key)}><t.icon size={18}/>{t.label}</button>)}</nav>
   <div className="crm-tools"><label className="search"><Search size={18}/><input type="search" aria-label="Buscar aluno" placeholder="Buscar aluno" value={search} onChange={e=>{setSearch(e.target.value);setPage(0)}}/></label><label>Unidade<select value={unit} onChange={e=>{setUnit(e.target.value);setPage(0)}}><option value="">Todas</option>{units.map(u=><option key={u}>{u}</option>)}</select></label>
   {(tab==="birthday"||tab==="renewal")&&<label>Período<select value={range} onChange={e=>{setRange(e.target.value);setPage(0)}}><option value="0">Hoje</option><option value="7">Próximos 7 dias</option><option value="30">Próximos 30 dias</option>{tab==="renewal"&&<><option value="overdue">Atrasados</option><option value="all30">Atrasados e próximos 30 dias</option></>}</select></label>}
   <label>Situação<select value={filter} onChange={e=>{setFilter(e.target.value);setPage(0)}}><option value="all">Todos</option>{tab==="contacts"?<><option value="authorized">Com autorização</option><option value="unauthorized">Sem autorização</option><option value="incomplete">Cadastro incompleto</option></>:tab==="history"?<><option value="prepared">Preparados</option><option value="sent">Envio informado</option></>:<><option value="pending">Pendentes</option><option value="unauthorized">Sem autorização</option><option value="sent">Envio informado</option></>}</select></label>
   </div>
   <div className="crm-list-head"><small>{loading&&!data?"Carregando…":size+" registro(s)"}</small><button className="btn outline compact" onClick={()=>void load()} disabled={loading}><RefreshCw size={16}/> Atualizar</button></div>
   {!size&&data&&<p className="crm-empty">{tab==="contacts"?"Nenhum aluno nos filtros.":tab==="history"?"Nenhuma mensagem preparada nos filtros.":"Nenhum lembrete neste período. Cadastre o aniversário em Contatos ou o vencimento no plano do aluno."}</p>}
   {(tab==="birthday"||tab==="renewal")&&slice(reminderRows).map(r=>{const s=byId.get(r.studentId)!,event=related(r);return <div className="crm-row" key={eventKey(s.id,r.purpose,r.eventDay)}>
    <div className="crm-person"><span className="crm-purpose-icon">{r.purpose==="birthday"?<Gift size={21}/>:<CalendarDays size={21}/>}</span><div><strong>{s.name}</strong><small>{prettyDate(r.eventDay,true)} · {s.unit||"Sem unidade"}</small><span className={"crm-badge "+(r.days<0?"late":r.days===0?"ready":"plain")}>{reminderText(r)}</span></div></div>
    <div className="crm-row-status"><ConsentBadge allowed={r.authorized}/><EventBadge event={event}/></div>
    <div className="crm-row-actions">{r.authorized&&!event?.sentAt?<button className="btn lime compact crm-whatsapp" onClick={()=>setMessage(r)}><MessageCircle size={17}/> {event?"Revisar":"Mensagem"}</button>:<button className="btn outline compact" onClick={()=>setContactId(s.id)}><Phone size={16}/> Contato</button>}{event&&!event.sentAt&&<button className="btn outline compact" disabled={!!marking} onClick={()=>void mark(event)}><Check size={16}/> Informar envio</button>}</div>
   </div>})}
   {tab==="contacts"&&slice(contactRows).map(s=><div className="crm-row" key={s.id}><div className="crm-person"><span className="crm-purpose-icon"><UserRound size={21}/></span><div><strong>{s.name}</strong><small>{s.unit||"Sem unidade"} · {showPhone(s.contact.phone)}</small><small>{s.contact.birthMonth&&s.contact.birthDay?"Aniversário: "+s.contact.birthDay+"/"+s.contact.birthMonth:"Aniversário não informado"}</small></div></div><div className="crm-row-status"><span><Gift size={15}/> <ConsentBadge allowed={hasPermission(s.contact,"birthday")}/></span><span><CalendarDays size={15}/> <ConsentBadge allowed={hasPermission(s.contact,"renewal")}/></span></div><button className="btn outline compact" onClick={()=>setContactId(s.id)}>Editar contato <ChevronRight size={16}/></button></div>)}
   {tab==="history"&&slice(historyRows).map(e=><div className="crm-row" key={e.draftId}><div className="crm-person"><span className="crm-purpose-icon"><History size={21}/></span><div><strong>{e.studentName}</strong><small>{purposes[e.purpose]} · {prettyDate(e.eventDay,true)}</small><small>Preparado: {when(e.preparedAt)} · {e.preparedBy}</small>{e.sentAt&&<small>Envio informado: {when(e.sentAt)} · {e.sentBy}</small>}</div></div><EventBadge event={e}/>{!e.sentAt&&<button className="btn outline compact" disabled={!!marking} onClick={()=>void mark(e)}><Check size={16}/> Informar envio</button>}</div>)}
   {size>25&&<div className="crm-pagination"><button className="btn outline compact" aria-label="Página anterior" disabled={p===0} onClick={()=>setPage(p-1)}><ChevronLeft size={17}/></button><span>{p+1} de {maxPage+1}</span><button className="btn outline compact" aria-label="Próxima página" disabled={p===maxPage} onClick={()=>setPage(p+1)}><ChevronRight size={17}/></button></div>}
  </section>
  <p className="helper crm-footer">Os lembretes são atualizados na central; não há disparos automáticos. Aniversários de 29/02 são lembrados em 28/02 nos anos não bissextos. Planos pausados não entram nas renovações.</p>
  {contact&&<ContactDialog key={contact.id} student={contact} onClose={()=>setContactId(null)} onSaved={load}/>}
  {message&&msgStudent&&<MessageDialog key={eventKey(message.studentId,message.purpose,message.eventDay)} student={msgStudent} reminder={message} event={related(message)} onClose={()=>setMessage(null)} onSaved={load}/>}
 </div>
}

export function RelationshipShortcut({onOpen}:{onOpen:()=>void}){
 const [count,setCount]=useState<{birthdays:number;renewals:number;overdue:number}|null>(null);
 useEffect(()=>{let active=true;const load=()=>void api<typeof count>("?summary=1").then(v=>{if(active)setCount(v)}).catch(()=>{});load();const t=setInterval(load,60000);window.addEventListener("focus",load);return()=>{active=false;clearInterval(t);window.removeEventListener("focus",load)}},[]);
 return <section className="card crm-shortcut"><span className="crm-purpose-icon"><Bell size={24}/></span><div className="grow"><h2>Lembretes da academia</h2>{count?<div className="crm-shortcut-counts"><span><b>{count.birthdays}</b> {count.birthdays===1?"aniversário":"aniversários"} hoje</span><span><b>{count.renewals}</b> {count.renewals===1?"renovação":"renovações"} em 7 dias</span><span><b>{count.overdue}</b> em atraso</span></div>:<p className="helper">Consulte aniversários e renovações pendentes.</p>}</div><button className="btn outline compact" onClick={onOpen}>Relacionamento <ChevronRight size={17}/></button></section>
}
