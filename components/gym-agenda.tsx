"use client";
import {useCallback,useEffect,useRef,useState} from "react";
import {CalendarDays,ChevronLeft,ChevronRight,Clock,Plus,Search,UserRound,GraduationCap,Check,CheckCheck,X,AlertCircle,RefreshCw,History,ClipboardList,ArrowRight,CalendarCheck} from "lucide-react";
import {Modal} from "@/components/gym-forms";
import {today,shift,weekdays,week,prettyDate,type Student} from "@/lib/gym";
import {kindLabels,statusLabels,eventLabels,appointmentKinds,appointmentStatuses,isOpen,clockLabel,parseClock,weekStart,upcomingDefault,futureSlot,reachedSlot,academyClock,type Appointment,type AppointmentKind,type AppointmentStatus,type AppointmentEvent,type Professional,type DueAssessment} from "@/lib/appointments";
import type {User} from "@/lib/portable-auth";
import type {TeacherLink} from "@/lib/teacher-links";

type AgendaData={appointments:Appointment[];professionals:Professional[];due:DueAssessment[];dueMore:boolean};
export type AgendaSeed={appointmentId?:string;studentId?:string;kind?:AppointmentKind;day?:string};
const empty:AgendaData={appointments:[],professionals:[],due:[],dueMore:false};
async function request<T>(path:string,body?:unknown,signal?:AbortSignal):Promise<T>{
 const r=await fetch(path,body?{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body),signal}:{cache:"no-store",signal});
 const data=await r.json();if(!r.ok)throw Error(data.error||"Não foi possível acessar a agenda.");return data;
}
const update=(body:unknown)=>request<{ok:boolean}>("/api/agenda",body);
const norm=(s:string)=>s.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().trim();
const timeRange=(a:Appointment)=>clockLabel(a.start)+" – "+clockLabel(a.end);
const sortDate=(a:Appointment,b:Appointment)=>a.day.localeCompare(b.day)||a.start-b.start||a.id.localeCompare(b.id);
export function AppointmentBadge({status}:{status:AppointmentStatus}){
 return <span className={"agenda-badge agenda-"+status}>{statusLabels[status]}</span>;
}
function AppointmentEditor({value,seed,students,professionals,teachers,user,onClose,onSaved}:{value?:Appointment;seed?:AgendaSeed;students:Student[];professionals:Professional[];teachers:TeacherLink[];user:User;onClose:()=>void;onSaved:(day:string)=>void}){
 const valid=students.filter(s=>!s.demo);
 const initialStudent=value?.studentId||seed?.studentId||"";
 const linked=teachers.filter(t=>t.studentIds.includes(initialStudent)).map(t=>t.id);
 const allowed=professionals.filter(p=>p.active&&(user.role!=="teacher"||p.id===user.id));
 const defaultProfessional=user.role==="teacher"?user.id:allowed.find(p=>p.role==="teacher"&&linked.includes(p.id))?.id||allowed.find(p=>p.role==="teacher")?.id||allowed.find(p=>p.id===user.id)?.id||allowed[0]?.id||"";
 const initialDay=value?.day||seed?.day||today();
 const proposed=initialDay<today()?today():initialDay;
 const availableDay=proposed===today()&&upcomingDefault(proposed)>1410?shift(today(),1):proposed;
 const [studentId,setStudent]=useState(initialStudent),[professionalId,setProfessional]=useState(value?.professionalId||defaultProfessional);
 const [day,setDay]=useState(value?.day||availableDay),[start,setStart]=useState(clockLabel(value?.start??upcomingDefault(availableDay))),[duration,setDuration]=useState(value?value.end-value.start:30),[kind,setKind]=useState<AppointmentKind>(value?.kind||seed?.kind||"assessment");
 const [query,setQuery]=useState(""),[notes,setNotes]=useState(value?.notes||""),[busy,setBusy]=useState(false),[error,setError]=useState("");
 const lock=useRef(false);
 const studentOptions=valid.filter(s=>s.id===studentId||norm(s.name).includes(norm(query)));
 const responsible=teachers.filter(t=>t.enabled&&t.activated&&t.studentIds.includes(studentId));
 const end=parseClock(start)+duration;
 async function submit(e:React.FormEvent<HTMLFormElement>){
  e.preventDefault();if(lock.current)return;lock.current=true;setBusy(true);setError("");
  try{
   const body={studentId,professionalId,day,start:parseClock(start),duration,kind,notes};
   if(!Number.isFinite(body.start)||!futureSlot(day,body.start)||end>1440)throw Error("Escolha um horário futuro que termine no mesmo dia.");
   await update(value?{action:"edit",id:value.id,version:value.version,...body}:{action:"create",...body});onSaved(day);
  }catch(e){setError((e as Error).message)}finally{lock.current=false;setBusy(false)}
 }
 return <Modal title={value?"Remarcar atendimento":"Novo atendimento"} subtitle="Horários de Brasília (America/Sao_Paulo)" onClose={()=>{if(!busy)onClose()}}>
 <form className="club-form agenda-editor" onSubmit={submit}>
 {value?.status==="confirmed"&&<p className="agenda-hint"><AlertCircle size={17}/> Se o horário, aluno, tipo ou profissional mudar, o aluno precisará confirmar novamente.</p>}
 <label>Buscar aluno<input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Digite o nome do aluno"/></label>
 <label>Aluno<select required value={studentId} onChange={e=>setStudent(e.target.value)}><option value="">Selecione o aluno</option>{studentOptions.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
 {!!responsible.length&&<p className="helper">Professores vinculados: {responsible.map(t=>t.name).join(", ")}. O atendimento pode ser realizado por outro profissional.</p>}
 <label>Profissional responsável<select required value={professionalId} onChange={e=>setProfessional(e.target.value)} disabled={user.role==="teacher"}><option value="">Selecione o responsável</option>{value&&!allowed.some(p=>p.id===value.professionalId)&&<option value={value.professionalId} disabled>{value.professionalName} (inativo)</option>}{allowed.map(p=><option key={p.id} value={p.id}>{p.name}{p.role==="admin"?" · Administração":""}</option>)}</select></label>
 <label>Tipo de atendimento<select value={kind} onChange={e=>setKind(e.target.value as AppointmentKind)}>{appointmentKinds.map(k=><option key={k} value={k}>{kindLabels[k]}</option>)}</select></label>
 <div className="agenda-form-grid"><label>Data<input required type="date" value={day} min={today()} max={shift(today(),365)} onChange={e=>{setDay(e.target.value);if(e.target.value===today()&&!futureSlot(e.target.value,parseClock(start)))setStart(clockLabel(Math.min(1425,upcomingDefault(e.target.value))))}}/></label><label>Início<input required type="time" step={300} value={start} onChange={e=>setStart(e.target.value)}/></label><label>Duração<select value={duration} onChange={e=>setDuration(Number(e.target.value))}>{[...new Set([15,20,30,45,60,90,120,150,180,duration])].sort((a,b)=>a-b).map(n=><option key={n} value={n}>{n} min</option>)}</select></label></div>
 {Number.isFinite(end)&&end<=1440&&<div className="agenda-time-summary"><Clock size={17}/><span>Horário reservado</span><strong>{start} – {clockLabel(end)}</strong></div>}
 <label>Observações internas<textarea rows={3} value={notes} onChange={e=>setNotes(e.target.value)} maxLength={1000} placeholder="Instruções para a equipe (não aparecem no portal)"/></label>
 {error&&<p role="alert" className="formerror">{error}</p>}
 {!valid.length&&<p className="helper">Cadastre alunos reais antes de agendar.</p>}
 {!allowed.length&&<p className="helper">A equipe precisa de pelo menos uma conta ativa para atender.</p>}
 <button type="submit" className="btn lime" disabled={busy||!valid.length||!allowed.length}><CalendarCheck size={18}/>{busy?"Salvando…":value?"Salvar alteração":"Reservar horário"}</button>
 </form></Modal>
}
function AppointmentDetail({a,user,onEdit,onClose,onSaved,onOpenStudent,onAssess}:{a:Appointment;user:User;onEdit:()=>void;onClose:()=>void;onSaved:()=>void;onOpenStudent:()=>void;onAssess:()=>void}){
 const [events,setEvents]=useState<AppointmentEvent[]|null>(null),[historyError,setHistoryError]=useState(""),[busy,setBusy]=useState(false),[error,setError]=useState("");
 const lock=useRef(false),[showHistory,setShowHistory]=useState(false);
 const editable=user.role==="admin"||user.id===a.professionalId,open=isOpen(a.status),future=futureSlot(a.day,a.start);
 async function change(status:AppointmentStatus){
  if(lock.current)return;if(status==="cancelled"&&!window.confirm("Cancelar este agendamento? O histórico será mantido."))return;
  lock.current=true;setBusy(true);setError("");
  try{await update({action:"status",id:a.id,version:a.version,status});onSaved()}catch(e){setError((e as Error).message)}finally{lock.current=false;setBusy(false)}
 }
 async function history(){
  if(showHistory){setShowHistory(false);return}setShowHistory(true);setHistoryError("");
  if(events)return;
  try{const d=await request<{events:AppointmentEvent[]}>("/api/agenda?history="+encodeURIComponent(a.id));setEvents(d.events)}catch(e){setHistoryError((e as Error).message)}
 }
 return <Modal title={kindLabels[a.kind]} subtitle={a.studentName} onClose={()=>{if(!busy)onClose()}}>
 <div className="agenda-detail"><div className="agenda-detail-date"><span className="team-symbol"><CalendarDays size={22}/></span><div><strong>{prettyDate(a.day,true)}</strong><p>{timeRange(a)} · {a.end-a.start} min</p></div><AppointmentBadge status={a.status}/></div>
 <div className="agenda-detail-line"><GraduationCap size={18}/><span>Responsável</span><strong>{a.professionalName}</strong></div>
 {a.notes&&<div className="agenda-notes"><strong>Observações internas</strong><p>{a.notes}</p></div>}
 {!editable&&open&&<p className="helper">A edição é restrita ao profissional responsável ou à administração. Você pode acessar a ficha de qualquer aluno.</p>}
 <div className="agenda-detail-actions">
 <button className="btn outline" onClick={onOpenStudent}><UserRound size={17}/> Abrir ficha</button>
 {(a.kind==="assessment"||a.kind==="reassessment")&&<button className="btn outline" onClick={onAssess}><ClipboardList size={17}/> Avaliações</button>}
 {editable&&open&&future&&<button className="btn outline" onClick={onEdit} disabled={busy}><CalendarDays size={17}/> Remarcar</button>}
 {editable&&open&&future&&a.status==="scheduled"&&<button className="btn lime" disabled={busy} onClick={()=>void change("confirmed")}><Check size={17}/> Confirmar</button>}
 {editable&&open&&reachedSlot(a.day,a.start)&&<button className="btn lime" disabled={busy} onClick={()=>void change("completed")}><CheckCheck size={17}/> Realizado</button>}
 {editable&&open&&reachedSlot(a.day,a.end)&&<button className="btn outline" disabled={busy} onClick={()=>void change("missed")}><AlertCircle size={17}/> Registrar falta</button>}
 {editable&&open&&<button className="btn outline agenda-danger" disabled={busy} onClick={()=>void change("cancelled")}><X size={17}/> Cancelar</button>}
 </div>{error&&<p role="alert" className="formerror">{error}</p>}
 <button type="button" className="btn outline" onClick={()=>void history()} aria-expanded={showHistory}><History size={17}/> {showHistory?"Ocultar histórico":"Ver histórico"}</button>
 {showHistory&&<div className="agenda-history">{historyError?<p role="alert" className="formerror">{historyError}</p>:events?events.map((e,i)=><article key={i}><strong>{eventLabels[e.action]||e.action}</strong><small>{e.actor} · {new Date(e.at).toLocaleString("pt-BR",{timeZone:"America/Sao_Paulo",dateStyle:"short",timeStyle:"short"})}</small><span>{prettyDate(e.day)} · {clockLabel(e.start)} – {clockLabel(e.end)} · {e.professionalName}</span><AppointmentBadge status={e.status}/></article>):<p className="helper">Carregando histórico…</p>}</div>}
 </div></Modal>
}
export function GymAgenda({user,students,teachers,seed,onOpenStudent,onAssess}:{user:User;students:Student[];teachers:TeacherLink[];seed?:AgendaSeed;onOpenStudent:(id:string)=>void;onAssess:(id:string)=>void}){
 const [startWeek,setStartWeek]=useState(()=>weekStart(seed?.day||today())),[selectedDay,setSelectedDay]=useState(()=>seed?.day||today()),[allDays,setAllDays]=useState(false),[professional,setProfessional]=useState(user.role==="teacher"?user.id:"all"),[status,setStatus]=useState("all"),[query,setQuery]=useState("");
 const [data,setData]=useState<AgendaData>(empty),[initialized,setInitialized]=useState(false),[loading,setLoading]=useState(true),[error,setError]=useState(""),[notice,setNotice]=useState(""),[reload,setReload]=useState(0);
 const openSeed=useRef(seed?.appointmentId);
 const [editor,setEditor]=useState<{value?:Appointment;seed?:AgendaSeed}|null>(seed&&!seed.appointmentId?{seed}:null),[detail,setDetail]=useState<Appointment|null>(null);
 const days=Array.from({length:7},(_,i)=>shift(startWeek,i));
 useEffect(()=>{
  if(!initialized||!openSeed.current)return;
  const selected=data.appointments.find(a=>a.id===openSeed.current);
  openSeed.current=undefined;
  if(selected)setDetail(selected);
  else setNotice("Este atendimento não está mais disponível nesta semana.");
 },[initialized,data.appointments]);
 useEffect(()=>{const c=new AbortController();setLoading(true);setError("");request<AgendaData>("/api/agenda?from="+startWeek+"&to="+shift(startWeek,6),undefined,c.signal).then(d=>{setData(d);setInitialized(true);setLoading(false)}).catch(e=>{if(!c.signal.aborted){setError((e as Error).message);setLoading(false)}});return()=>c.abort()},[startWeek,reload]);
 useEffect(()=>{const focus=()=>setReload(r=>r+1);window.addEventListener("focus",focus);return()=>window.removeEventListener("focus",focus)},[]);
 const base=data.appointments.filter(a=>(professional==="all"||a.professionalId===professional)&&norm(a.studentName+" "+a.professionalName+" "+kindLabels[a.kind]).includes(norm(query)));
 const visible=base.filter(a=>(allDays||a.day===selectedDay)&&(status==="all"||a.status===status)).sort(sortDate);
 const count=(s:AppointmentStatus)=>base.filter(a=>a.status===s).length;
 const dayCount=(d:string)=>base.filter(a=>a.day===d&&a.status!=="cancelled").length;
 const real=students.filter(s=>!s.demo);
 function changeWeek(n:number){setStartWeek(shift(startWeek,n*7));setSelectedDay(shift(selectedDay,n*7))}
 function saved(day?:string){setEditor(null);setDetail(null);if(day){setStartWeek(weekStart(day));setSelectedDay(day);setAllDays(false);setStatus("all");setQuery("");setProfessional(user.role==="teacher"?user.id:"all")}setReload(n=>n+1);setNotice("Agenda atualizada.")}
 function newSlot(s?:AgendaSeed){setNotice("");setEditor({seed:{day:selectedDay,...s}})}
 return <div className="agenda-layout">
 <div className="agenda-kpis">
 <article className="card agenda-kpi"><span className="team-symbol"><CalendarDays size={20}/></span><div><small>Agendamentos na semana</small><strong>{loading?"—":base.filter(a=>a.status!=="cancelled").length}</strong></div></article>
 <article className="card agenda-kpi"><span className="team-symbol"><Clock size={20}/></span><div><small>Aguardando confirmação</small><strong>{loading?"—":count("scheduled")}</strong></div></article>
 <article className="card agenda-kpi"><span className="team-symbol"><CheckCheck size={20}/></span><div><small>Confirmados</small><strong>{loading?"—":count("confirmed")}</strong></div></article>
 <article className="card agenda-kpi"><span className="team-symbol"><CalendarCheck size={20}/></span><div><small>Realizados</small><strong>{loading?"—":count("completed")}</strong></div></article>
 </div>
 {notice&&<p className="club-success" role="status">{notice}</p>}
 <section className="card agenda-calendar">
 <div className="agenda-toolbar"><div><h2>Agenda de atendimentos</h2><p className="helper">Horários de Brasília · {prettyDate(startWeek)} a {prettyDate(shift(startWeek,6),true)}</p></div><button className="btn lime" disabled={loading||!!error||!real.length} onClick={()=>newSlot()}><Plus size={18}/> Novo atendimento</button></div>
 <div className="agenda-week-navigation"><button className="btn outline compact" aria-label="Semana anterior" onClick={()=>changeWeek(-1)}><ChevronLeft size={20}/></button><button className="btn outline compact" onClick={()=>{setStartWeek(weekStart());setSelectedDay(today());setAllDays(false)}}>Hoje</button><button className="btn outline compact" aria-label="Próxima semana" onClick={()=>changeWeek(1)}><ChevronRight size={20}/></button><label className="agenda-date-picker"><span>Ir para data</span><input aria-label="Ir para data" type="date" value={selectedDay} onChange={e=>{if(!e.target.value)return;setSelectedDay(e.target.value);setStartWeek(weekStart(e.target.value));setAllDays(false)}}/></label><button className={"btn "+(allDays?"dark":"outline")+" compact"} aria-pressed={allDays} onClick={()=>setAllDays(v=>!v)}>{allDays?"Semana completa":"Ver semana"}</button></div>
 <div className="agenda-week" aria-label="Dias da semana">{days.map(d=><button type="button" key={d} className={d===selectedDay&&!allDays?"selected":d===today()?"today":""} aria-pressed={d===selectedDay&&!allDays} onClick={()=>{setSelectedDay(d);setAllDays(false)}}><span>{week[weekdays(d)]}</span><strong>{d.slice(-2)}</strong><small>{loading?"—":dayCount(d)}</small></button>)}</div>
 <div className="agenda-filters"><label className="search"><Search size={17}/><input placeholder="Buscar aluno ou profissional" aria-label="Buscar atendimento" value={query} onChange={e=>setQuery(e.target.value)}/></label><label>Profissional<select value={professional} onChange={e=>setProfessional(e.target.value)}><option value="all">Todos os profissionais</option>{data.professionals.map(p=><option key={p.id} value={p.id}>{p.name}{p.id===user.id?" (você)":!p.active?" (inativo)":""}</option>)}</select></label><label>Situação<select value={status} onChange={e=>setStatus(e.target.value)}><option value="all">Todas as situações</option>{appointmentStatuses.map(s=><option key={s} value={s}>{statusLabels[s]}</option>)}</select></label></div>
 <div className="agenda-list-head"><h3>{allDays?"Atendimentos da semana":prettyDate(selectedDay,true)}</h3><small>{loading?"Carregando…":visible.length+" atendimento(s)"}</small><button className="iconbtn" aria-label="Atualizar agenda" onClick={()=>setReload(r=>r+1)}><RefreshCw size={17}/></button></div>
 {error?<div className="agenda-empty"><AlertCircle size={24}/><p role="alert">{error}</p><button className="btn outline" onClick={()=>setReload(n=>n+1)}>Tentar novamente</button></div>:loading?<div className="agenda-empty"><CalendarDays size={28}/><p>Carregando horários…</p></div>:!visible.length?<div className="agenda-empty"><CalendarDays size={30}/><h3>Nenhum atendimento neste filtro</h3><p className="helper">{real.length?"Escolha outro período ou reserve um novo horário.":"Cadastre alunos para organizar os atendimentos."}</p>{real.length>0&&<button className="btn outline" onClick={()=>newSlot()}><Plus size={17}/> Agendar horário</button>}</div>:visible.map(a=><button className={"agenda-appointment "+a.status} key={a.id} onClick={()=>setDetail(a)}><div className="agenda-appointment-time"><strong>{clockLabel(a.start)}</strong><small>{clockLabel(a.end)}{allDays?" · "+prettyDate(a.day):""}</small></div><div className="agenda-appointment-body"><span>{kindLabels[a.kind]}</span><strong>{a.studentName}</strong><small><GraduationCap size={15}/>{a.professionalName}</small></div><AppointmentBadge status={a.status}/><ChevronRight size={19}/></button>)}
 </section>
 <section className="card agenda-due"><div className="agenda-toolbar"><div><h2>Reavaliações a agendar</h2><p className="helper">Fichas com retorno em atraso ou nos próximos 14 dias, sem horário reservado.</p></div><span className="pill neutral">{loading?"—":data.due.length+(data.dueMore?"+":"")}</span></div>
 {loading?<p className="helper">Consultando fichas…</p>:error?<p className="helper">Atualize a agenda para consultar as reavaliações.</p>:!data.due.length?<div className="agenda-due-empty"><CheckCheck size={23}/><div><strong>Nenhuma reavaliação pendente</strong><p className="helper">Os retornos registrados nas fichas aparecerão aqui.</p></div></div>:data.due.map(d=><article key={d.studentId} className="agenda-due-row"><span className="team-symbol"><ClipboardList size={20}/></span><div className="grow"><strong>{d.studentName}</strong><small>Retorno: {prettyDate(d.nextDate,true)}</small></div><span className={"agenda-badge "+(d.nextDate<today()?"agenda-missed":"agenda-scheduled")}>{d.nextDate<today()?"Em atraso":d.nextDate===today()?"Hoje":"A vencer"}</span><button className="btn outline compact" onClick={()=>newSlot({studentId:d.studentId,kind:"reassessment",day:d.nextDate<today()?today():d.nextDate})}><CalendarDays size={16}/> Agendar</button></article>)}
 </section>
 {editor&&initialized&&<AppointmentEditor key={editor.value?.id||"new-"+(editor.seed?.studentId||"")} value={editor.value} seed={editor.seed} students={students} professionals={data.professionals} teachers={teachers} user={user} onClose={()=>setEditor(null)} onSaved={saved}/>}
 {detail&&<AppointmentDetail a={detail} user={user} onClose={()=>setDetail(null)} onEdit={()=>{setEditor({value:detail});setDetail(null)}} onSaved={()=>saved()} onOpenStudent={()=>onOpenStudent(detail.studentId)} onAssess={()=>onAssess(detail.studentId)}/>}
 </div>;
}
export function StudentAgenda({studentId,preview}:{studentId:string;preview:boolean}){
 const [items,setItems]=useState<Appointment[]>([]),[loading,setLoading]=useState(true),[error,setError]=useState(""),[notice,setNotice]=useState(""),[busy,setBusy]=useState("");
 const lock=useRef(false),requestNumber=useRef(0);
 const load=useCallback(async()=>{const n=++requestNumber.current;setLoading(true);try{const d=await request<{appointments:Appointment[]}>("/api/agenda?portal=1&student="+encodeURIComponent(studentId));if(n===requestNumber.current){setItems(d.appointments);setError("")}}catch(e){if(n===requestNumber.current)setError((e as Error).message)}finally{if(n===requestNumber.current)setLoading(false)}},[studentId]);
 useEffect(()=>{void load();const focus=()=>void load();window.addEventListener("focus",focus);return()=>{requestNumber.current++;window.removeEventListener("focus",focus)}},[load]);
 async function change(a:Appointment,status:"confirmed"|"cancelled"){
  if(lock.current||preview)return;if(status==="cancelled"&&!window.confirm("Cancelar este atendimento? Para outro horário, procure a academia."))return;
  setBusy(a.id);lock.current=true;setError("");setNotice("");
  try{await update({action:"status",id:a.id,version:a.version,status});setNotice(status==="confirmed"?"Presença no horário confirmada.":"Agendamento cancelado.");await load()}catch(e){setError((e as Error).message)}finally{lock.current=false;setBusy("")}
 }
 const now=academyClock(),next=items.filter(a=>isOpen(a.status)&&!reachedSlot(a.day,a.end,now)).sort(sortDate),history=items.filter(a=>!next.some(x=>x.id===a.id)).sort((a,b)=>sortDate(b,a));
 return <section className="card club-panel student-agenda"><div className="agenda-toolbar"><div><h2>Meus atendimentos</h2><p className="helper">Consulte os horários agendados pela academia e confirme sua presença.</p></div><button className="iconbtn" aria-label="Atualizar atendimentos" onClick={()=>void load()}><RefreshCw size={19}/></button></div>
 {preview&&<p className="helper">Prévia administrativa: somente o aluno confirma pelo próprio acesso. A equipe pode alterar na Agenda.</p>}
 {error&&<p className="formerror" role="alert">{error}</p>}{notice&&<p role="status" className="club-success">{notice}</p>}
 {loading&&!items.length?<div className="agenda-empty"><CalendarDays size={26}/><p>Carregando atendimentos…</p></div>:!error&&!next.length?<div className="agenda-empty"><CalendarDays size={32}/><strong>Nenhum atendimento próximo</strong><p className="helper">Procure a recepção ou seu professor para agendar.</p></div>:null}
 {next.map(a=><article className="student-appointment" key={a.id}><div className="student-appointment-top"><span className="team-symbol"><CalendarDays size={21}/></span><div className="grow"><strong>{kindLabels[a.kind]}</strong><small>{prettyDate(a.day,true)} · {timeRange(a)}</small></div><AppointmentBadge status={a.status}/></div><div className="agenda-detail-line"><GraduationCap size={18}/><span>Responsável</span><strong>{a.professionalName}</strong></div>
 {!preview&&futureSlot(a.day,a.start,now)&&<div className="agenda-detail-actions">{a.status==="scheduled"&&<button className="btn lime" disabled={!!busy} onClick={()=>void change(a,"confirmed")}><Check size={18}/> Confirmar presença</button>}<button className="btn outline" disabled={!!busy} onClick={()=>void change(a,"cancelled")}><X size={16}/> Cancelar</button></div>}</article>)}
 {!!history.length&&<div className="student-agenda-history"><h3>Histórico recente</h3>{history.map(a=><article key={a.id}><div><strong>{kindLabels[a.kind]}</strong><small>{prettyDate(a.day)} · {timeRange(a)} · {a.professionalName}</small></div><AppointmentBadge status={a.status}/></article>)}</div>}
 </section>;
}
