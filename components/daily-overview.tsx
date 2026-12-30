"use client";
import {TriboArt} from "./tribo-art";
import {useEffect,useMemo,useState} from "react";
import {Activity,DoorOpen,Wallet,LayoutGrid,ScanLine,FileCheck,BarChart3,ArrowRight,CalendarCheck,CalendarPlus,ChevronRight,ClipboardCheck,ClipboardList,Clock3,Dumbbell,Plus,RefreshCw,Users} from "lucide-react";
import {prettyDate,weekdays,type Entry,type Student} from "@/lib/gym";
import {academyClock,clockLabel,kindLabels,type Appointment,type DueAssessment} from "@/lib/appointments";
import {dailySummary,initials,liveAgenda,type Page} from "@/lib/workspace";
import type {User} from "@/lib/portable-auth";
import {RelationshipShortcut} from "./gym-relationships";
import type {AgendaSeed} from "./gym-agenda";

type Schedule={appointments:Appointment[];due:DueAssessment[];dueMore:boolean};
type Props={
  data:Entry[];profile:User;day:string;student?:Student;go:(p:Page)=>void;add:()=>void;
  open:(id:string,page:Page)=>void;schedule:(seed:AgendaSeed)=>void;reload:()=>Promise<boolean>;
};
const days=["Dom","Seg","Ter","Qua","Qui","Sex","Sáb"];

export function DailyOverview({data,day,profile,student,go,add,open,schedule,reload}:Props){
  const [agenda,setAgenda]=useState<Schedule|null>(null),[failed,setFailed]=useState(false),[retry,setRetry]=useState(0);
  const [minute,setMinute]=useState(()=>academyClock().minute),[i,setIndex]=useState(6);
  const [panel,setPanel]=useState<"present"|"trained"|"planned"|null>(null);
  const unread=useMemo(()=>{
    const ids=new Set(data.filter(e=>e.kind==="student"&&!e.demo).map(e=>e.id));
    return data.flatMap(e=>e.kind==="session"&&ids.has(e.studentId)?e.items.filter(i=>i.feedback&&!i.feedback.readAt):[]);
  },[data]);
  const pains=unread.filter(i=>i.feedback?.level==="Dor ou desconforto").length;
  const admin=profile.role==="admin";
  const stats=useMemo(()=>dailySummary(data,day),[data,day]);
  useEffect(()=>{
    const abort=new AbortController();
    async function load(){
      try{
        const res=await fetch("/api/agenda?from="+day+"&to="+day,{signal:abort.signal,cache:"no-store"});
        if(!res.ok)throw Error();
        const a=await res.json() as Schedule;
        if(!abort.signal.aborted){setAgenda(a);setFailed(false)}
      }catch{if(!abort.signal.aborted){setAgenda(null);setFailed(true)}}
    }
    void load();
    const timer=setInterval(()=>{setMinute(academyClock().minute);if(document.visibilityState==="visible")void load()},60000);
    return()=>{abort.abort();clearInterval(timer)};
  },[day,retry,data]);
  const pending=liveAgenda(agenda?.appointments||[],day,minute,admin?undefined:profile.id);
  const due=agenda?.due||[],active=stats.series[i],max=Math.max(1,...stats.series.map(d=>d.count));
  const name=profile.name.trim().split(/\s+/)[0];
  const cards=[
    {label:"Alunos",icon:Users,value:stats.members.size,note:"Ver cadastros",action:()=>go("Alunos"),tone:"coral"},
    {label:"Presenças",icon:ClipboardCheck,value:stats.present.size,note:"Alunos hoje",action:()=>setPanel("present"),tone:"mint"},
    {label:"Treino previsto",icon:Dumbbell,value:stats.planned.size,note:"Com ficha hoje",action:()=>setPanel("planned"),tone:"indigo"},
    {label:"Treino concluído",icon:ClipboardList,value:stats.trained.size,note:"Alunos que finalizaram",action:()=>setPanel("trained"),tone:"gold"},
  ];
  const selected=panel?[...stats.members.values()].filter(s=>stats[panel].has(s.id)).sort((a,b)=>a.name.localeCompare(b.name,"pt-BR")):[];
  return <div className="daily">
    <div className="daily-heading"><TriboArt scene="strength"/>
      <div><p>{new Date(day+"T12:00:00Z").toLocaleDateString("pt-BR",{weekday:"long",day:"numeric",month:"long",timeZone:"America/Sao_Paulo"})}</p><h1>Olá{name?", "+name:""}!</h1></div>
      <div><button className="btn outline" onClick={()=>schedule({day})} disabled={!stats.members.size}><CalendarPlus size={18}/>Agendar</button>
        {admin?<button className="btn lime" onClick={add}><Plus size={18}/>Novo aluno</button>:<button className="btn lime" onClick={()=>go("Frequência")}><ClipboardCheck size={18}/>Presença</button>}
      </div>
    </div>
    {!stats.members.size&&<section className="card daily-welcome"><h2>{admin?"Cadastre o primeiro aluno":"Aguardando os primeiros cadastros"}</h2>
      <p>Os indicadores usam apenas os registros reais da academia.</p>
      {student?.demo&&<button className="textbtn" onClick={()=>open(student.id,"Painel")}>Explorar ficha de demonstração <ArrowRight size={16}/></button>}
    </section>}
    <div className="daily-stats" aria-label="Resumo de hoje">
      {cards.map(({label,icon:Icon,value,note,action,tone})=><button className={"card daily-stat "+tone} key={label} onClick={action}>
        <span><span className="daily-icon"><Icon size={19}/></span>{label}</span>
        <strong>{value}</strong><small>{note}<ChevronRight size={15}/></small>
      </button>)}
    </div>
    <section className="card daily-workbench"><div className="daily-head"><h2>Operação da academia</h2></div><div className="daily-workbench-grid">{(admin?[
      {page:"Tribo Access" as Page,label:"Recepção",sub:"Entrada e saída",icon:DoorOpen},
      {page:"Tribo Connect" as Page,label:"Matrículas",sub:"Funil comercial",icon:Users},
      {page:"Tribo Pay" as Page,label:"Cobranças",sub:"Mensalidades e Pix",icon:Wallet},
      {page:"Tribo Insights" as Page,label:"Indicadores",sub:"Resultados da academia",icon:BarChart3}
    ]:[
      {page:"Monitor" as Page,label:"Relatos",sub:"Acompanhar sessões",icon:Activity},
      {page:"Treinos" as Page,label:"Fichas",sub:"Rotina dos alunos",icon:Dumbbell},
      {page:"Avaliações" as Page,label:"Avaliações",sub:"Medidas e evolução",icon:ClipboardList},
      {page:"Tribo Classes" as Page,label:"Aulas",sub:"Minhas aulas coletivas",icon:CalendarCheck}
    ]).map(({page,label,sub,icon:Icon})=><button key={page} onClick={()=>go(page)}><span className="workbench-icon"><Icon size={22}/></span><span><strong>{label}</strong><small>{sub}</small></span><ChevronRight size={16}/></button>)}</div></section>
    {unread.length>0&&<button className="td-summary card" onClick={()=>go("Monitor")}>
      <ClipboardList size={21}/><span><strong>Relatos de treino · {unread.length} pendente(s)</strong>
      <small>{pains?pains+" com dor ou desconforto":"Conferir o retorno dos alunos"}</small></span><ArrowRight size={18}/>
    </button>}
    {panel&&<section className="card daily-list">
      <div className="daily-head"><h2>{panel==="present"?"Presenças de hoje":panel==="planned"?"Com treino previsto hoje":"Com treino concluído hoje"}</h2>
        <button className="textbtn" onClick={()=>setPanel(null)}>Fechar lista</button></div>
      <div className="daily-people">
        {selected.map(s=><button key={s.id} onClick={()=>open(s.id,panel==="present"?"Painel":"Treinos")}><span className="avatar">{initials(s.name)}</span>{s.name}<ChevronRight size={16}/></button>)}
        {!selected.length&&<p className="helper">Nenhum aluno nesta lista hoje.</p>}
      </div>
      <button className="textbtn" onClick={()=>go(panel==="present"?"Frequência":"Alunos")}>{panel==="present"?"Registrar presença":"Consultar alunos"} <ArrowRight size={16}/></button>
    </section>}
    {failed&&<div className="card daily-alert" role="alert">Não foi possível atualizar a agenda. <button className="btn outline" onClick={()=>setRetry(r=>r+1)}><RefreshCw size={15}/>Tentar de novo</button></div>}
    <div className="daily-grid">
      <section className="card daily-appointments">
        <div className="daily-head"><h2>{admin?"Agenda de hoje":"Minha agenda de hoje"}</h2>
          <button className="textbtn" onClick={()=>go("Agenda")}>Ver agenda <ArrowRight size={16}/></button>
        </div>
        {agenda?pending.length?<div className="daily-times">{pending.slice(0,4).map(a=>
          <button key={a.id} onClick={()=>schedule({day,appointmentId:a.id})} aria-label={"Abrir atendimento de "+a.studentName+" às "+clockLabel(a.start)}>
            <time>{clockLabel(a.start)}</time><span><strong>{a.studentName}</strong><small>{kindLabels[a.kind]}{admin?" · "+a.professionalName:""}</small></span>
            <span className={"daily-status "+(a.end<=minute?"past":a.start<=minute?"now":a.status)}>
              {a.end<=minute?"Revisar":a.start<=minute?"Agora":a.status==="confirmed"?"Confirmado":"Agendado"}</span><ChevronRight size={16}/>
          </button>)}</div>:
          <div className="daily-empty"><CalendarCheck/><strong>Sem atendimentos pendentes</strong><p>Os horários agendados para hoje aparecem aqui.</p>
            {!!stats.members.size&&<button className="textbtn" onClick={()=>schedule({day})}>Agendar atendimento <Plus size={15}/></button>}</div>:
          <p role="status" className="helper">{failed?"Agenda indisponível":"Carregando horários…"}</p>}
        {pending.length>4&&<button className="textbtn" onClick={()=>go("Agenda")}>Ver todos os {pending.length} horários <ArrowRight size={16}/></button>}
      </section>
      <section className="card daily-chart">
        <div className="daily-head"><h2>Frequência</h2><button className="textbtn" onClick={()=>go("Frequência")}>Registrar <Plus size={16}/></button></div>
        <p><strong>{stats.total}</strong> {stats.total===1?"presença":"presenças"} em 7 dias</p>
        <div className="daily-bars" role="group" aria-label="Presenças por dia">
          {stats.series.map((d,n)=><button key={d.date} aria-pressed={i===n} aria-label={prettyDate(d.date)+", "+d.count+" presenças"} onClick={()=>setIndex(n)}>
            <span><i style={{height:Math.max(2,d.count/max*100)+"%"}}/></span>
            {n===6?"Hoje":days[weekdays(d.date)]}
          </button>)}
        </div>
        <div className="daily-date" aria-live="polite"><span>{prettyDate(active.date)} · {active.count} {active.count===1?"aluno":"alunos"}</span>
          <button className="iconbtn" aria-label="Atualizar resumo" onClick={()=>void reload()}><RefreshCw size={15}/></button>
        </div>
      </section>
      <section className="card daily-due">
        <div className="daily-head"><h2>Reavaliações a agendar</h2><button className="textbtn" onClick={()=>go("Agenda")}>Agenda <ArrowRight size={16}/></button></div>
        {agenda?due.length?<>{due.slice(0,3).map(d=><div className="daily-return" key={d.studentId}>
          <span className="avatar">{initials(d.studentName)}</span>
          <button onClick={()=>open(d.studentId,"Avaliações")}><strong>{d.studentName}</strong>
            <small className={d.nextDate<day?"late":""}>{d.nextDate===day?"Para hoje":(d.nextDate<day?"Em atraso · ":"Prevista para ")+prettyDate(d.nextDate,true)}</small>
          </button>
          <button className="btn outline compact" onClick={()=>schedule({studentId:d.studentId,day:d.nextDate<day?day:d.nextDate,kind:"reassessment"})}><CalendarPlus size={16}/>Agendar</button>
        </div>)}{due.length>3&&<button className="textbtn" onClick={()=>go("Agenda")}>Ver lista completa ({due.length}{agenda.dueMore?"+":""})</button>}</>:
          <p className="helper">Nenhuma reavaliação em atraso ou sem horário nos próximos 14 dias.</p>:
          <p className="helper">{failed?"Reavaliações indisponíveis":"Consultando retornos…"}</p>}
      </section>
      <section className="card daily-shortcuts">
        <div className="daily-head"><h2>Acesso rápido</h2></div>
        <button onClick={()=>go("Frequência")}><ClipboardCheck size={19}/>Registrar presença<ChevronRight size={16}/></button>
        <button onClick={()=>go("Alunos")}><Users size={19}/>Alunos e professores<ChevronRight size={16}/></button>
        {student&&<button onClick={()=>go("Painel")}><Clock3 size={19}/><span>{student.demo?"Ficha de demonstração":"Ficha de "+student.name}</span><ChevronRight size={16}/></button>}
      </section>
    </div>
    {admin&&<RelationshipShortcut onOpen={()=>go("Relacionamento")}/>}
  </div>;
}
