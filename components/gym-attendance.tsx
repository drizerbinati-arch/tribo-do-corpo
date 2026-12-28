"use client";
import {useEffect,useRef,useState} from "react";
import {Activity,CalendarDays,Check,CheckCircle2,ChevronLeft,ChevronRight,Clock3,Download,Dumbbell,History,RefreshCw,ScanLine,Search,ShieldCheck,TriangleAlert,Users,UserRound} from "lucide-react";
import {Modal} from "./gym-forms";
import {CardScanner} from "./student-card";
import {prettyDate,shift,weekdays} from "@/lib/gym";
import {attendanceStatusLabels,attendanceSourceLabels,attendanceTime,csvAttendance,riskStatus,type AttendanceRecord,type AttendanceSummary,type AttendanceDashboard,type AttendanceDetail} from "@/lib/attendance";

async function request<T>(path="",body?:Record<string,unknown>):Promise<T>{
 const r=await fetch("/api/attendance"+path,body?{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)}:{cache:"no-store"});
 const j=await r.json();if(!r.ok)throw Error(j.error||"Não foi possível consultar a frequência.");return j as T;
}
const normalize=(s:string)=>s.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().trim();
function Origin({record}:{record:AttendanceRecord|null}){
 if(!record)return <span className="attendance-badge none">Sem check-in</span>;
 return <span className={"attendance-badge "+(record.confirmedAt?"verified":"reported")}>{record.confirmedAt?<><ShieldCheck size={14}/> Confirmada</>:<><Clock3 size={14}/> Não confirmada</>}</span>
}
function Status({student}:{student:AttendanceSummary}){return <span className={"attendance-badge "+student.status}>{attendanceStatusLabels[student.status]}</span>}
function RecordList({records,staff=false}:{records:AttendanceRecord[];staff?:boolean}){
 return <div className="attendance-records">{records.length?records.map(r=><div className="attendance-record" key={r.day}>
  <div className="attendance-record-icon"><CalendarDays size={18}/></div><div className="grow"><strong>{prettyDate(r.day,true)}</strong><small>{attendanceSourceLabels[r.source]}{attendanceTime(r.recordedAt)?" · "+attendanceTime(r.recordedAt):""}</small>
  {r.confirmedAt&&<small>{r.method==="qr"?"QR conferido":"Confirmação manual"} · {attendanceTime(r.confirmedAt)}{staff&&r.confirmedBy?" · "+r.confirmedBy:""}</small>}</div><Origin record={r}/>
 </div>):<p className="attendance-empty">Nenhum registro de presença disponível.</p>}</div>
}
function SummaryNumbers({student}:{student:AttendanceSummary}){
 return <div className="attendance-mini-kpis"><div><small>Últimos 7 dias</small><strong>{student.last7}</strong></div><div><small>Últimos 30 dias</small><strong>{student.last30}</strong></div><div><small>Confirmados em 30 dias</small><strong>{student.verified30}</strong></div><div><small>Dias com treino concluído</small><strong>{student.workoutDays}</strong></div></div>
}
function CalendarHistory({day,records}:{day:string;records:AttendanceRecord[]}){
 const start=shift(day,-29),startIndex=(weekdays(start)+6)%7,map=new Map(records.map(r=>[r.day,r]));
 return <section className="attendance-calendar"><div className="attendance-calendar-head"><h3>Últimos 30 dias</h3><small>{prettyDate(start)} a {prettyDate(day)}</small></div>
 <div className="attendance-calendar-grid">{["Seg","Ter","Qua","Qui","Sex","Sáb","Dom"].map(d=><small key={d}>{d}</small>)}{Array.from({length:startIndex},(_,i)=><span key={"blank"+i}/>)}{Array.from({length:30},(_,i)=>{const d=shift(start,i),r=map.get(d);return <div key={d} className={"attendance-calendar-day "+(r?.confirmedAt?"verified":r?"reported":"none")+(d===day?" today":"")} title={prettyDate(d,true)+" · "+(r?.confirmedAt?"Confirmada":r?"Registrada":"Sem registro")} aria-label={prettyDate(d,true)+": "+(r?.confirmedAt?"Confirmada":r?"Registrada":"Sem registro")}><b>{Number(d.slice(-2))}</b>{r?.confirmedAt?<Check size={15}/>:r?<Clock3 size={13}/>:<span>–</span>}</div>})}</div>
 <div className="attendance-legend"><span><i className="verified"/> Confirmada pela equipe</span><span><i className="reported"/> Registrada, não confirmada</span><span><i className="none"/> Sem registro</span></div></section>
}
function PersonDialog({studentId,code,onClose,onSaved}:{studentId:string;code?:string;onClose:()=>void;onSaved:()=>Promise<void>}){
 const [data,setData]=useState<AttendanceDetail|null>(null),[error,setError]=useState(""),[notice,setNotice]=useState(""),[busy,setBusy]=useState(false),[loading,setLoading]=useState(true);
 const lock=useRef(false),seq=useRef(0);
 async function load(){const n=++seq.current;setLoading(true);setError("");try{const d=await request<AttendanceDetail>("?student="+encodeURIComponent(studentId));if(n===seq.current)setData(d)}catch(e){if(n===seq.current)setError((e as Error).message)}finally{if(n===seq.current)setLoading(false)}}
 useEffect(()=>{void load();return()=>{seq.current++}},[studentId]);
 async function confirm(){if(!data||lock.current||data.student.todayRecord?.confirmedAt)return;lock.current=true;setBusy(true);setError("");setNotice("");try{
  const result=await request<{already:boolean;record:AttendanceRecord}>("",{action:"confirm",studentId,code,day:data.day});
  setNotice(result.already?"Presença já confirmada nesta data.":"Presença confirmada com sucesso.");
  // Immediately update confirmation, even if follow-up refresh fails.
  setData(old=>old?{...old,student:{...old.student,todayRecord:result.record},records:[result.record,...old.records.filter(r=>r.day!==result.record.day)]}:old);
  await load();await onSaved();
 }catch(e){setError((e as Error).message)}finally{setBusy(false);lock.current=false}}
 const s=data?.student;
 return <Modal title={code?"Confirmar presença pelo QR":"Frequência do aluno"} subtitle={code?"Confira a identidade do aluno antes de confirmar.":"Histórico e presença de hoje"} onClose={()=>{if(!busy)onClose()}}><div className="modalbody attendance-person">
  {error&&<p className="formerror" role="alert">{error}</p>}{notice&&<p className="club-success" role="status"><CheckCircle2 size={18}/>{notice}</p>}
  {!data&&<div className="attendance-empty">{loading?"Carregando aluno…":<button className="btn outline" onClick={()=>void load()}><RefreshCw size={17}/> Tentar novamente</button>}</div>}
  {s&&data&&<><div className="attendance-person-head"><div className="attendance-person-avatar"><UserRound size={27}/></div><div className="grow"><h2>{s.name}</h2><small>{s.unit||"Sem unidade"} {s.teachers.length?" · "+s.teachers.join(", "):""}</small></div><Status student={s}/></div>
   <div className="attendance-confirm-panel"><div><strong>Presença de hoje · {prettyDate(data.day)}</strong><Origin record={s.todayRecord}/>{s.paused&&<p className="helper">Acompanhamento pausado. Confira a situação na recepção; este registro não autoriza a entrada.</p>}{s.todayRecord?.confirmedAt&&<small>{attendanceTime(s.todayRecord.confirmedAt)} {s.todayRecord.confirmedBy?"· "+s.todayRecord.confirmedBy:""}</small>}</div>
    <button type="button" className="btn lime" disabled={busy||loading||!!s.todayRecord?.confirmedAt||!!error} onClick={()=>void confirm()}><ShieldCheck size={19}/>{busy?"Confirmando…":s.todayRecord?.confirmedAt?"Presença confirmada":s.todayRecord?"Confirmar presença registrada":"Registrar e confirmar presença"}</button>
    {error&&<button className="btn outline compact" onClick={()=>void load()}>Atualizar situação</button>}
   </div>
   <SummaryNumbers student={s}/><CalendarHistory day={data.day} records={data.records}/><h3><History size={18}/> Histórico de registros</h3><RecordList records={data.records} staff/>
  </>}
 </div></Modal>
}
export function AttendanceManager({admin,seedStudentId,onOpenStudent,onSaved}:{admin:boolean;seedStudentId?:string;onOpenStudent:(id:string)=>void;onSaved:()=>Promise<boolean>}){
 const [data,setData]=useState<AttendanceDashboard|null>(null),[loading,setLoading]=useState(true),[error,setError]=useState(""),[search,setSearch]=useState(""),[unit,setUnit]=useState(""),[teacher,setTeacher]=useState(""),[mode,setMode]=useState<"today"|"follow">("today"),[filter,setFilter]=useState("all"),[page,setPage]=useState(0);
 const [scanner,setScanner]=useState(false),[scanning,setScanning]=useState(false),[person,setPerson]=useState<{studentId:string;code?:string}|null>(seedStudentId?{studentId:seedStudentId}:null);
 const seq=useRef(0),scanSeq=useRef(0);
 async function load(){const n=++seq.current;setLoading(true);try{const d=await request<AttendanceDashboard>();if(n===seq.current){setData(d);setError("")}}catch(e){if(n===seq.current)setError((e as Error).message)}finally{if(n===seq.current)setLoading(false)}}
 useEffect(()=>{void load();const refresh=()=>void load();window.addEventListener("focus",refresh);const timer=setInterval(refresh,30000);return()=>{window.removeEventListener("focus",refresh);clearInterval(timer);seq.current++;scanSeq.current++}},[]);
 useEffect(()=>{if(seedStudentId)setPerson({studentId:seedStudentId})},[seedStudentId]);
 async function lookup(value:string){const n=++scanSeq.current;setScanning(true);setError("");try{const result=await request<{student:{id:string}}>("",{action:"inspect",code:value});if(n===scanSeq.current)setPerson({studentId:result.student.id,code:value})}catch(e){if(n===scanSeq.current)setError((e as Error).message)}finally{if(n===scanSeq.current)setScanning(false)}}
 const all=data?.students||[],units=[...new Set(all.map(s=>s.unit).filter(Boolean))].sort(),teachers=[...new Set(all.flatMap(s=>s.teachers))].sort(),group=all.filter(s=>(!unit||s.unit===unit)&&(!teacher||s.teachers.includes(teacher)));
 const presented=group.filter(s=>s.todayRecord),confirmed=group.filter(s=>s.todayRecord?.confirmedAt),risk=group.filter(riskStatus),noHistory=group.filter(s=>!s.paused&&s.status==="new");
 const filters=mode==="today"?[["all","Todos"],["present","Registrados hoje"],["verified","Confirmados"],["reported","A confirmar"],["missing","Sem registro hoje"]]:[["all","Todos"],["alert","Precisam de atenção"],["risk","14+ dias sem registro"],["attention","7 a 13 dias sem registro"],["decline","Redução de frequência"],["new","Sem histórico"],["paused","Pausados"]];
 const matches=(s:AttendanceSummary)=>filter==="all"||filter==="present"&&!!s.todayRecord||filter==="verified"&&!!s.todayRecord?.confirmedAt||filter==="reported"&&!!s.todayRecord&&!s.todayRecord.confirmedAt||filter==="missing"&&!s.todayRecord||filter==="alert"&&riskStatus(s)||filter==="decline"&&s.decline||s.status===filter;
 const rows=group.filter(s=>normalize([s.name,s.unit,...s.teachers].join(" ")).includes(normalize(search))&&matches(s)).sort((a,b)=>mode==="today"?Number(!!b.todayRecord)-Number(!!a.todayRecord)||a.name.localeCompare(b.name,"pt-BR"):Number(riskStatus(b))-Number(riskStatus(a))||(b.daysSince??-1)-(a.daysSince??-1)||a.name.localeCompare(b.name,"pt-BR"));
 const maxPage=Math.max(0,Math.ceil(rows.length/25)-1),currentPage=Math.min(page,maxPage);
 function change(t:"today"|"follow",f="all"){setMode(t);setFilter(f);setPage(0)}
 function exportCsv(){if(!data)return;const values=[["Aluno","Unidade","Professores","Última presença","Dias em 7","Dias em 30","Dias confirmados em 30","Treinos concluídos em dias (30)","Situação","Redução de frequência","Presença de hoje","Confirmada às"],...rows.map(s=>[s.name,s.unit,s.teachers.join(", "),s.last||"",String(s.last7),String(s.last30),String(s.verified30),String(s.workoutDays),attendanceStatusLabels[s.status],s.decline?"Sim":"Não",s.todayRecord?s.todayRecord.confirmedAt?"Confirmada":"Não confirmada":"Sem registro",attendanceTime(s.todayRecord?.confirmedAt??null)])];const url=URL.createObjectURL(new Blob([csvAttendance(values)],{type:"text/csv;charset=utf-8"})),a=document.createElement("a");a.href=url;a.download="tribo-frequencia-"+data.day+".csv";a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}
 const chart=data?.trend||[],maximum=Math.max(1,...chart.map(d=>d.total)),chartTotal=chart.reduce((n,d)=>n+d.total,0);
 return <div className="attendance-layout">
  <section className="attendance-hero"><div><small>{data?prettyDate(data.day,true):"Frequência da academia"}</small><h2>Controle de presença</h2><p>Leia o cartão do aluno e confira a identidade antes de confirmar a entrada.</p></div><button className="btn attendance-scan" disabled={scanning} onClick={()=>setScanner(true)}><ScanLine size={24}/> {scanning?"Localizando…":"Ler QR de presença"}</button></section>
  {error&&<p className="formerror" role="alert">{error} <button type="button" className="textbtn" onClick={()=>void load()}>Atualizar</button></p>}
  <div className="attendance-kpis">
   {([{label:"Registrados hoje",value:presented.length,icon:Users,click:()=>change("today","present")},{label:"Confirmados hoje",value:confirmed.length,icon:ShieldCheck,click:()=>change("today","verified")},{label:"Precisam de atenção",value:risk.length,icon:TriangleAlert,click:()=>change("follow","alert")},{label:"Sem histórico",value:noHistory.length,icon:History,click:()=>change("follow","new")}] as const).map(k=><button key={k.label} type="button" className="card attendance-kpi" onClick={k.click}><k.icon size={21}/><div><small>{k.label}</small><strong>{data?k.value:"—"}</strong></div></button>)}
  </div>
  {data&&<section className="card attendance-chart"><div className="attendance-chart-head"><div><h3>Frequência da academia · 30 dias</h3><p className="helper">{chartTotal} presenças diárias registradas · todas as unidades</p></div><div className="attendance-legend"><span><i className="verified"/> Confirmadas</span><span><i className="reported"/> Não confirmadas</span></div></div>
   <div className="attendance-bars" role="img" aria-label="Registros e confirmações diárias dos últimos 30 dias">{chart.map(d=><div className="attendance-bar-cell" title={prettyDate(d.day,true)+": "+d.total+" registros, "+d.confirmed+" confirmados"} key={d.day}><div className="attendance-bar" style={{height:(d.total?Math.max(2,100*d.total/maximum):0)+"%"}}>{d.confirmed>0&&<i style={{height:(d.confirmed/d.total*100)+"%"}}/>}</div></div>)}</div>
   <div className="attendance-chart-axis"><small>{prettyDate(chart[0].day)}</small><small>{prettyDate(chart[14].day)}</small><small>{prettyDate(chart[29].day)}</small></div></section>}
  <section className="card attendance-directory"><nav className="attendance-tabs" aria-label="Visões de frequência"><button type="button" aria-pressed={mode==="today"} onClick={()=>change("today")}><CalendarDays size={19}/> Recepção</button><button type="button" aria-pressed={mode==="follow"} onClick={()=>change("follow","alert")}><Activity size={19}/> Acompanhamento</button></nav>
   <div className="attendance-filters"><label className="search"><Search size={18}/><input type="search" placeholder="Buscar aluno" aria-label="Buscar aluno" value={search} onChange={e=>{setSearch(e.target.value);setPage(0)}}/></label>
    <label>Unidade<select aria-label="Unidade" value={unit} onChange={e=>{setUnit(e.target.value);setPage(0)}}><option value="">Todas</option>{units.map(u=><option key={u}>{u}</option>)}</select></label>
    <label>Professor<select aria-label="Professor" value={teacher} onChange={e=>{setTeacher(e.target.value);setPage(0)}}><option value="">Todos</option>{teachers.map(t=><option key={t}>{t}</option>)}</select></label>
    <label>Situação<select value={filter} onChange={e=>{setFilter(e.target.value);setPage(0)}}>{filters.map(([v,t])=><option key={v} value={v}>{t}</option>)}</select></label>
   </div>
   <div className="attendance-list-head"><small>{data?rows.length+" aluno(s)":loading?"Carregando…":"Sem dados"}</small><div>{admin&&<button className="btn outline compact" disabled={!rows.length} onClick={exportCsv}><Download size={16}/> CSV</button>}<button className="btn outline compact" disabled={loading} onClick={()=>void load()}><RefreshCw size={16}/> Atualizar</button></div></div>
   {mode==="follow"&&<p className="attendance-info">Sinais de acompanhamento: 7 a 13 dias sem registro, 14 dias ou mais, ou menos da metade das presenças dos 30 dias anteriores (mínimo de 4). Alunos pausados não entram nos alertas; ausência de registro não prova falta.</p>}
   {data&&!rows.length&&<p className="attendance-empty">Nenhum aluno nos filtros selecionados.</p>}
   {rows.slice(currentPage*25,currentPage*25+25).map(s=><div className="attendance-row" key={s.id}>
    <button className="attendance-name" onClick={()=>onOpenStudent(s.id)}><span className="attendance-person-avatar"><UserRound size={19}/></span><span><strong>{s.name}</strong><small>{[s.unit,s.teachers.join(" · ")].filter(Boolean).join(" · ")||"Sem unidade"}</small></span></button>
    <div className="attendance-row-stats">{mode==="today"?<><Origin record={s.todayRecord}/><small>{s.todayRecord?attendanceTime(s.todayRecord.confirmedAt||s.todayRecord.recordedAt)||"Hoje":s.last?"Última: "+prettyDate(s.last):"Sem histórico"}</small></>:<><Status student={s}/>{s.decline&&<span className="attendance-badge decline">Frequência reduziu</span>}<small>{s.last30} em 30 dias · {s.previous30} no período anterior</small></>}</div>
    <button className={"btn compact "+(mode==="today"&&!s.todayRecord?.confirmedAt?"lime":"outline")} onClick={()=>setPerson({studentId:s.id})}>{mode==="today"&&!s.todayRecord?.confirmedAt?<><Check size={16}/> {s.todayRecord?"Confirmar":"Registrar"}</>:<>Histórico <ChevronRight size={15}/></>}</button>
   </div>)}
   {rows.length>25&&<div className="attendance-pagination"><button className="btn outline compact" aria-label="Página anterior" disabled={currentPage===0} onClick={()=>setPage(currentPage-1)}><ChevronLeft size={18}/></button><span>{currentPage+1} de {maxPage+1}</span><button className="btn outline compact" aria-label="Próxima página" disabled={currentPage===maxPage} onClick={()=>setPage(currentPage+1)}><ChevronRight size={18}/></button></div>}
  </section>
  {scanner&&<CardScanner onClose={()=>setScanner(false)} onCode={v=>void lookup(v)}/>}
  {person&&<PersonDialog key={person.studentId+":"+(person.code||"manual")} studentId={person.studentId} code={person.code} onClose={()=>setPerson(null)} onSaved={async()=>{await load();await onSaved()}}/>}
 </div>
}
export function StudentAttendance({studentId,preview,onCard,onCheckIn,busy}:{studentId:string;preview:boolean;onCard:()=>void;onCheckIn:()=>Promise<boolean>;busy:boolean}){
 const [data,setData]=useState<AttendanceDetail|null>(null),[error,setError]=useState(""),[loading,setLoading]=useState(true),[saving,setSaving]=useState(false);
 const seq=useRef(0),lock=useRef(false);
 async function load(){const n=++seq.current;setLoading(true);try{const d=await request<AttendanceDetail>("?portal=1&student="+encodeURIComponent(studentId));if(n===seq.current){setData(d);setError("")}}catch(e){if(n===seq.current)setError((e as Error).message)}finally{if(n===seq.current)setLoading(false)}}
 useEffect(()=>{void load();const refresh=()=>void load();window.addEventListener("focus",refresh);const t=setInterval(refresh,20000);return()=>{seq.current++;window.removeEventListener("focus",refresh);clearInterval(t)}},[studentId]);
 const s=data?.student;
 async function checkIn(){if(lock.current||preview||s?.todayRecord)return;lock.current=true;setSaving(true);try{if(await onCheckIn())await load()}finally{setSaving(false);lock.current=false}}
 return <section className="student-attendance attendance-layout"><div className="attendance-hero"><div><small>Minha rotina</small><h2>Minha frequência</h2><p>Registre sua presença e acompanhe sua constância.</p></div><button type="button" className="btn attendance-scan" onClick={onCard}><ScanLine size={21}/> Meu QR</button></div>
  {error&&<p className="formerror" role="alert">{error} <button className="textbtn" onClick={()=>void load()}>Tentar novamente</button></p>}
  {!data&&!error&&<div className="card attendance-empty">{loading?"Carregando frequência…":"Nenhum registro encontrado."}</div>}
  {data&&s&&<><section className="card attendance-student-now"><div><h3>Hoje · {prettyDate(data.day,true)}</h3><Origin record={s.todayRecord}/><p className="helper">{s.todayRecord?.confirmedAt?"A equipe conferiu sua presença.":s.todayRecord?"Sua presença foi registrada. Mostre o cartão na recepção para confirmação.":"Ao chegar na academia, faça check-in ou mostre seu cartão à recepção."}</p></div>
   {!preview&&!s.todayRecord&&<button className="btn lime" disabled={busy||saving||loading} onClick={()=>void checkIn()}><Check size={17}/>{saving?"Registrando…":"Registrar presença"}</button>}</section>
   <SummaryNumbers student={s}/><section className="card attendance-calendar-card"><CalendarHistory day={data.day} records={data.records}/></section>
   <section className="card attendance-history"><div className="cardhead"><h2>Histórico de presença</h2><History size={19}/></div><RecordList records={data.records}/></section>
  </>}
 </section>
}
