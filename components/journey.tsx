"use client";
import {RegistrationPanel} from "./student-registration";
import {useEffect,useState,useRef,useMemo} from "react";
import {Activity,ArrowRight,Check,ChevronRight,ClipboardCheck,LockKeyhole,RefreshCw,Users,CalendarDays,Search} from "lucide-react";
import {dims,prettyDate,shift,type Entry,type Student} from "@/lib/gym";
import {byStudent,journey,reviewLoad,complete,type Snapshot} from "@/lib/journey";
import {seriesHistory,kgText} from "@/lib/training";
import {initials,matchesSearch,type Page} from "@/lib/workspace";
import type {TeacherLink} from "@/lib/teacher-links";
import {PhotoComparison} from "./assessment-photos";

type Common={data:Entry[];day:string;teachers:TeacherLink[];admin:boolean};
type Detail=ReturnType<typeof journey>;
const localDate=(at:string)=>new Date(at).toLocaleDateString("pt-BR",{timeZone:"America/Sao_Paulo"});
function useJourney(day:string,id?:string){
 const [data,set]=useState<Snapshot>(),[failed,fail]=useState(false),[serial,update]=useState(0);
 useEffect(()=>{
  const ctrl=new AbortController();
  let pending=false;
  async function read(){
   if(pending||document.hidden)return;
   pending=true;
   try{
    const res=await fetch("/api/journey"+(id?"?student="+encodeURIComponent(id):""),{cache:"no-store",signal:ctrl.signal});
    if(!res.ok)throw Error();
    const value=await res.json();
    if(!ctrl.signal.aborted){set(value);fail(false)}
   }catch{if(!ctrl.signal.aborted)fail(true)}
   finally{pending=false}
  }
  void read();const timer=setInterval(read,45000);
  document.addEventListener("visibilitychange",read);
  return()=>{ctrl.abort();clearInterval(timer);document.removeEventListener("visibilitychange",read)};
 },[day,id,serial]);
 return {snapshot:data?.day===day&&!failed?data:undefined,failed,retry:()=>update(v=>v+1)};
}
function Load({failed,retry}:{failed:boolean;retry:()=>void}){
 return <div role="status" className="jr-load">{failed?<><span>Não foi possível consultar a jornada.</span><button onClick={retry}>Tentar novamente</button></>:"Consultando a jornada…"}</div>
}
export function CoachHub({data,day,teachers,admin,actor,open,refresh}:Common&{actor:string;open:(id:string)=>void;refresh:()=>Promise<boolean>}){
 const {snapshot,failed,retry}=useJourney(day);
 const [group,choose]=useState("Todos"),[term,search]=useState(""),[max,limit]=useState(5),[mine,toggle]=useState(false);
 const rows=useMemo(()=>{
  if(!snapshot)return [];
  const index=byStudent(data,day),markers=new Map(snapshot.students.map(m=>[m.id,m]));
  return data.filter((e):e is Student=>e.kind==="student"&&!e.demo).map(s=>journey(s,index,teachers,markers.get(s.id),admin,day))
   .filter(x=>!mine||x.coaches.some(c=>c.id===actor)).sort((a,b)=>a.priority-b.priority||a.student.name.localeCompare(b.student.name,"pt-BR"));
 },[data,day,teachers,admin,actor,mine,snapshot]);
 const filters:[string,(r:Detail)=>boolean][]=[["Todos",()=>true],["Na academia",x=>x.inGym],["Início",x=>x.remaining.length>0],["Avaliações",x=>x.evaluation||!x.assess.length],["Fichas",x=>!!x.review||!x.plans.length],["Relatos",x=>!!x.alerts.length]];
 const visible=rows.filter(x=>filters.find(([s])=>s===group)![1](x)&&matchesSearch(x.student.name,term));
 const [expanded,expand]=useState(true);
 if(!data.some(s=>s.kind==="student"&&!s.demo))return null;
 return <section className="jr jr-hub">
  <div className="jr-head"><Activity/><h2>Central do professor</h2>
   <button onClick={()=>{retry();void refresh()}} aria-label="Atualizar central"><RefreshCw size={16}/></button>
   <button onClick={()=>expand(!expanded)} aria-expanded={expanded}>{expanded?"Recolher":"Abrir"}</button>
  </div>
  {expanded&&(!snapshot?<Load failed={failed} retry={retry}/>:<>
   <div className="jr-tabs">{filters.map(([f,test])=><button key={f} aria-pressed={group===f} onClick={()=>{choose(f);limit(5)}}>{f} <b>{rows.filter(test).length}</b></button>)}</div>
   <div className="jr-line"><label className="jr-find"><Search size={17}/><input aria-label="Buscar na central" placeholder="Buscar aluno" value={term} onChange={e=>{search(e.target.value);limit(5)}}/></label>
    {!admin&&<button aria-pressed={mine} onClick={()=>{toggle(!mine);limit(5)}}><Users size={16}/>Só meus alunos</button>}</div>
   {group==="Na academia"&&<p>Entradas e check-ins de hoje sem saída registrada. Confirme a presença no salão.</p>}
   {visible.slice(0,max).map(x=><button key={x.student.id} className="jr-person" onClick={()=>open(x.student.id)}>
    <span className="jr-avatar">{initials(x.student.name)}</span>
    <span><strong>{x.student.name}</strong><small>{[x.presence,x.novice?"Primeiros treinos":"",x.coaches.map(t=>t.name).join(", ")||"Sem professor"].filter(Boolean).join(" · ")}</small></span>
    <span className={x.pain?"jr-danger":"jr-label"}>{x.action}</span><ChevronRight size={16}/>
   </button>)}
   {!visible.length&&<p>Nenhum aluno para este filtro.</p>}
   {max<visible.length&&<button onClick={()=>limit(max+10)}>Mostrar mais ({visible.length-max})</button>}
  </>)}
 </section>
}
function Trend({values,labels,unit}:{values:number[];labels:string[];unit:string}){
 const [cursor,select]=useState(-1);
 if(!values.length)return <p>Aguardando o primeiro registro.</p>;
 const lo=Math.min(...values),hi=Math.max(...values),pos=cursor>=0&&cursor<values.length?cursor:values.length-1;
 const points=values.map((v,i)=>[values.length===1?150:10+280*i/(values.length-1),hi===lo?39:67-55*(v-lo)/(hi-lo)]);
 return <div className="jr-trend">
  <div className="jr-line"><strong>{values[pos].toLocaleString("pt-BR")} {unit}</strong><small>{prettyDate(labels[pos])}</small></div>
  <svg viewBox="0 0 300 78" aria-hidden="true">
   {[12,39,67].map(y=><path key={y} d={"M0 "+y+"h300"} stroke="var(--lv-line)" strokeDasharray="4 4"/>)}
   <polyline points={points.map(p=>p.join(",")).join(" ")} stroke="currentColor" strokeWidth="3" fill="none" strokeLinejoin="round"/>
   {points.map(([x,y],i)=><circle key={i} cx={x} cy={y} r={pos===i?6:3} fill="currentColor" onClick={()=>select(i)}/>)}
  </svg>
  {values.length>1?<><input type="range" min="0" max={values.length-1} value={pos} aria-label="Percorrer registros" aria-valuetext={prettyDate(labels[pos])+" · "+values[pos]+" "+unit} onChange={e=>select(Number(e.target.value))}/><div className="jr-line"><small>{prettyDate(labels[0])}</small><small>{prettyDate(labels.at(-1)!)}</small></div></>:<small>Primeiro registro</small>}
 </div>
}
function Evolution({x,day}:{x:Detail;day:string}){
 const [metric,set]=useState("weight"),[movement,pick]=useState("");
 const points=x.assess.flatMap(a=>{
  const value=metric==="weight"?a.weight:metric==="fat"?a.fat:a.measures[metric];
  return typeof value==="number"?[{date:a.date,value}]:[];
 });
 const history=seriesHistory(x.sessions,day),key=history.has(movement)?movement:[...history.keys()][0],series=history.get(key)||[];
 const signal=series.length?reviewLoad(x.sessions,series.at(-1)!.item):"";
 return <div className="jr-grid">
  <section><h3>Medidas corporais</h3><select aria-label="Medida" value={metric} onChange={e=>set(e.target.value)}><option value="weight">Peso</option><option value="fat">Gordura corporal</option>{dims.map(([k,v])=><option key={k} value={k}>{v}</option>)}</select>
   <Trend key={metric} values={points.map(p=>p.value)} labels={points.map(p=>p.date)} unit={metric==="weight"?"kg":metric==="fat"?"%":"cm"}/></section>
  <section><h3>Carga máxima por sessão</h3>
   {series.length>0&&<select aria-label="Exercício" value={key} onChange={e=>pick(e.target.value)}>{[...history].map(([k,v])=><option key={k} value={k}>{v[0].item.name} · {v[0].item.machineName||"Livre"}</option>)}</select>}
   <Trend key={key} values={series.map(p=>p.peak)} labels={series.map(p=>p.date)} unit="kg"/>
   {signal&&<p className="jr-signal">{signal}</p>}</section>
 </div>
}
function ActivityList({x,day}:{x:Detail;day:string}){
 const [offset,move]=useState(0);
 const first=new Date(day.slice(0,7)+"-01T12:00Z");first.setUTCMonth(first.getUTCMonth()+offset);
 const begin=first.toISOString().slice(0,10),skip=(first.getUTCDay()+6)%7;
 const count=new Date(Date.UTC(first.getUTCFullYear(),first.getUTCMonth()+1,0)).getUTCDate();
 const dates=Array.from({length:count},(_,i)=>shift(begin,i));
 const events=[...x.sessions.map(s=>[s.date,s.name,complete(s)?"Treino concluído":"Treino parcial"]),...x.assess.map(a=>[a.date,"Avaliação física",kgText(a.weight)]),...[...x.checks].map(d=>[d,"Presença","Check-in"])].filter(e=>e[0].slice(0,7)===begin.slice(0,7)).sort((a,b)=>b[0].localeCompare(a[0]));
 return <div className="jr-grid"><section><div className="jr-line"><button aria-label="Mês anterior" onClick={()=>move(offset-1)}>‹</button><b>{first.toLocaleDateString("pt-BR",{month:"long",year:"numeric"})}</b><button aria-label="Próximo mês" disabled={!offset} onClick={()=>move(offset+1)}>›</button></div>
  <div className="jr-calendar">{"STQQSSD".split("").map((x,i)=><b key={i}>{x}</b>)}{dates.map((date,i)=><span key={date} style={{gridColumn:i===0?skip+1:undefined}} className={x.checks.has(date)?"jr-yes":""} aria-label={prettyDate(date)+(x.checks.has(date)?" com presença":"")}>{i+1}</span>)}</div>
  <small>{dates.filter(d=>x.checks.has(d)).length} dias com presença no mês</small></section>
  <section><h3>Linha do tempo</h3><div className="jr-scroll">{events.map(([when,name,detail],i)=><div key={i}><b>{name}</b><small>{prettyDate(when)} · {detail}</small></div>)}{!events.length&&<p>Sem registros neste mês.</p>}</div></section></div>
}
export function Profile360({quick,reload,club,student,teachers,data,day,admin,go,link,assess,book,edit,createPlan}:Common&{
 quick:(p:Page)=>void;reload:()=>Promise<boolean>;club:(tab:string)=>void;student:Student;go:(page:Page)=>void;link:()=>void;assess:()=>void;book:()=>void;edit:()=>void;createPlan:()=>void
}){
 const {snapshot,failed,retry}=useJourney(day,student.id);
 const [tab,open]=useState("Cadastro"),[note,write]=useState(""),[saving,save]=useState(false),[error,warn]=useState(""),[msg,show]=useState("");
 const request=useRef("");
 const marker=snapshot?.students[0];
 const x=journey(student,byStudent(data,day),teachers,marker,admin,day);
 const done=x.steps.length-x.remaining.length,percent=Math.round(100*done/x.steps.length);
 async function record(kind:"note"|"guided"){
  if(saving)return;
  if(kind==="guided"&&!confirm("Confirmar que você acompanhou pessoalmente um treino de "+student.name+"?"))return;
  save(true);warn("");show("");
  try{
   if(kind==="note"&&!request.current)request.current=crypto.randomUUID();
   const res=await fetch("/api/journey",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({kind,student:student.id,...(kind==="note"?{body:note.trim(),id:request.current}:{})})});
   if(!res.ok)throw Error();
   if(kind==="note"){write("");request.current=""}
   show(kind==="note"?"Observação salva.":"Acompanhamento confirmado.");retry();
  }catch{warn("Não foi possível confirmar o registro. Tente novamente.")}
  finally{save(false)}
 }
 function action(k:string){
  if(k==="register")return admin?edit():go("Avaliações");
  if(k==="plan")return edit();
  if(k==="link")return link();
  if(k==="portal")return club("Acessos");
  if(k==="assessment")return x.latest?go("Avaliações"):assess();
  if(k==="training")return x.plans.length?go("Treinos"):createPlan();
  if(k==="guided"&&!marker?.guided)return book();
  open("Histórico");
 }
 const labels:Record<string,string>={register:admin?"Editar":"Ver avaliações",plan:"Editar",link:"Vincular",portal:"Configurar",assessment:"Avaliar",training:"Criar ficha",guided:"Agendar"};
 return <section className="jr jr-profile">
  <header><div className="jr-line"><div><small>FICHA 360° · {student.unit||"TRIBO DO CORPO"}</small><h2>{student.name}</h2><p>{student.goal||"Objetivo a definir"}</p></div><span className="jr-avatar">{initials(student.name)}</span></div>
   <div className="jr-meta"><span><Users size={16}/> {x.coaches.map(t=>t.name).join(", ")||"Sem vínculo ativo"}</span><span><CalendarDays size={16}/> {x.finished.length} treinos concluídos</span></div>
  </header>
  <div className="jr-tabs">{["Cadastro","Tribo Start","Evolução","Histórico","Fotos","Observações",...(admin?["Plano"]:[])].map(t=><button key={t} aria-pressed={tab===t} onClick={()=>{open(t);show("");warn("")}}>{t}</button>)}</div>
  {tab==="Cadastro"&&<><div className="sc sc-actions sc-fast">
   <button onClick={assess}>Avaliar</button><button onClick={()=>quick("Treinos")}>Treinos</button>
   {admin&&<><button onClick={()=>quick("Relacionamento")}>WhatsApp</button><button onClick={()=>quick("Tribo Pay")}>Tribo Pay</button>
   <button onClick={()=>quick("Financeiro")}>Financeiro</button><button onClick={()=>quick("Recepção")}>Recepção</button></>}
  </div><RegistrationPanel changed={()=>void reload()} student={student} coaches={x.coaches.map(t=>t.name)} day={day} view={admin?"admin":"teacher"} edit={edit} link={link} account={()=>club("Acessos")} plan={()=>open("Plano")}/></>}
  {tab==="Tribo Start"&&(!marker?<Load failed={failed} retry={retry}/>:<>
   <div className="jr-line"><h3>Primeiros passos</h3><b>{done}/{x.steps.length} · {percent}%</b></div>
   <progress max="100" value={percent} aria-label="Etapas concluídas"/>
   <p>{x.remaining.length?"Próxima etapa · "+x.remaining[0].title:"Todas as etapas foram concluídas."}</p>
   <div className="jr-steps">{x.steps.map(s=><button disabled={saving||!admin&&["link","portal"].includes(s.key)} key={s.key} onClick={()=>action(s.key)}>
    <span className={s.ok?"jr-yes":""}>{s.ok?<Check size={16}/>:x.steps.indexOf(s)+1}</span>
    <span>{s.title}<small>{s.key==="portal"?(marker.visit?"Acesso registrado em "+localDate(marker.visit):marker.account?"Aguardando entrada":"Sem conta ativa"):s.key==="guided"&&marker.guided?localDate(marker.guided):s.ok?"Concluído":!admin&&["link","portal"].includes(s.key)?"Solicitar à administração":labels[s.key]}</small></span>
    <ChevronRight size={15}/></button>)}</div>
   {!marker.guided&&<div className="jr-line"><button onClick={book}>Agendar orientação</button><button className="jr-primary" disabled={saving} onClick={()=>void record("guided")}><ClipboardCheck size={17}/>Confirmar treino acompanhado</button></div>}
  </>)}
  {tab==="Evolução"&&<Evolution x={x} day={day}/>}
  {tab==="Histórico"&&<ActivityList x={x} day={day}/>}
  {tab==="Fotos"&&<PhotoComparison studentId={student.id}/>}
  {tab==="Observações"&&<><p><LockKeyhole size={15}/> Visíveis apenas para a equipe da academia.</p>
   <textarea aria-label="Observação interna" placeholder="O que a equipe precisa saber no próximo atendimento?" maxLength={800} value={note} disabled={saving} onChange={e=>{write(e.target.value);request.current="";show("")}}/>
   <div className="jr-line"><small>{note.length}/800</small><button className="jr-primary" disabled={note.trim().length<2||saving} onClick={()=>void record("note")}>{saving?"Salvando…":"Salvar observação"}</button></div>
   {!snapshot?<Load failed={failed} retry={retry}/>:<div className="jr-scroll"><small>Últimas 30 observações</small>{snapshot.notes.map(n=><div key={n.id}><b>{n.author} · {localDate(n.at)}</b><p>{n.body}</p></div>)}</div>}</>}
  {admin&&tab==="Plano"&&<><h3>{marker?.subscription?"Assinatura do Clube VIP":student.membership?.plan||"Plano não informado"}</h3>
    <p>{x.sub?.status}{x.sub?.due?" · Vencimento em "+prettyDate(x.sub.due)+(x.sub.due<day?" (vencido)":""):""}</p>
    <div className="jr-line"><button onClick={edit}>Editar cadastro</button><button onClick={()=>club("Planos VIP")}>Clube VIP</button><button onClick={()=>go("Financeiro")}>Financeiro <ArrowRight size={15}/></button></div></>}
  {error&&<p role="alert">{error}</p>}{msg&&<p role="status">{msg}</p>}
 </section>
}
