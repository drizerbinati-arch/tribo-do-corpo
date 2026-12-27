"use client";
import {useState} from "react";
import {CalendarDays, Check, Clock3, Dumbbell, Users, Wallet, TrendingUp} from "lucide-react";
import {type Entry,type Student,type Assessment,type Session,type Checkin,prettyDate,fmt,shift,today} from "@/lib/gym";

export function TrainingProgress({sessions}:{sessions:Session[]}) {
  const done=sessions.flatMap(s=>s.items.filter(e=>e.done).map(e=>({...e,date:s.date})));
  const names=[...new Set(done.map(e=>e.name))].sort((a,b)=>a.localeCompare(b,"pt-BR"));
  const [chosen,setChosen]=useState("");
  const name=names.includes(chosen)?chosen:names[0]??"";
  const history=done.filter(e=>e.name===name).sort((a,b)=>b.date.localeCompare(a.date));
  const max=history.length?Math.max(...history.map(e=>e.kg)):0;
  const currency=(n:number)=>fmt(n,1)+" kg";
  return <section className="card load-card"><div className="cardhead"><h2>Histórico de cargas</h2><TrendingUp size={19}/></div>{names.length?<><label className="chart-indicator">Exercício<select value={name} onChange={e=>setChosen(e.target.value)} aria-label="Exercício do histórico">{names.map(n=><option key={n}>{n}</option>)}</select></label><div className="insight-kpis"><div><small>Maior carga registrada</small><strong>{currency(max)}</strong></div><div><small>Última carga</small><strong>{currency(history[0].kg)}</strong></div><div><small>Registros</small><strong>{history.length}</strong></div></div><div className="load-history">{history.slice(0,12).map((e,i)=><div key={e.date+"-"+i}><span>{prettyDate(e.date)}</span><div className="track"><i style={{width:(max?100*e.kg/max:0)+"%"}}/></div><strong>{currency(e.kg)}</strong><small>{e.sets} × {e.reps}</small></div>)}</div></>:<p className="helper">Conclua e salve uma sessão para acompanhar as cargas por exercício.</p>}</section>
}
export function Management({data,students,openStudent}:{data:Entry[];students:Student[];openStudent:(id:string,mode:"agenda"|"membership"|"presence")=>void}) {
  const date=today();
  const [unit,setUnit]=useState(""),[search,setSearch]=useState("");
  const units=[...new Set(students.map(s=>s.unit).filter(Boolean))] as string[];
  const visible=students.filter(s=>(!unit||s.unit===unit)&&s.name.toLowerCase().includes(search.toLowerCase()));
  const assessments=data.filter((e):e is Assessment=>e.kind==="assessment");
  const checkins=data.filter((e):e is Checkin=>e.kind==="checkin");
  const latest=(s:Student)=>assessments.filter(a=>a.studentId===s.id).sort((a,b)=>b.date.localeCompare(a.date))[0];
  const pending=visible.filter(s=>s.membership?.status==="Pendente"||(s.membership?.status==="Ativo"&&s.membership.due&&s.membership.due<date));
  const agenda=visible.map(s=>({s,a:latest(s)})).filter(x=>x.a?.nextDate).sort((a,b)=>a.a!.nextDate!.localeCompare(b.a!.nextDate!));
  const amount=visible.reduce((n,s)=>n+(s.membership?.status==="Ativo"?s.membership.fee:0),0);
  return <div className="management"><div className="card management-filters"><label>Unidade<select value={unit} onChange={e=>setUnit(e.target.value)}><option value="">Todas as unidades</option>{units.map(u=><option key={u}>{u}</option>)}</select></label><label>Buscar aluno<input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Nome"/></label></div>
    <div className="management-kpis"><div className="card"><Users size={20}/><small>Alunos cadastrados</small><strong>{visible.length}</strong></div><div className="card"><Check size={20}/><small>Check-ins hoje</small><strong>{checkins.filter(c=>c.date===date&&visible.some(s=>s.id===c.studentId)).length}</strong></div><div className="card"><CalendarDays size={20}/><small>Reavaliações em atraso</small><strong>{agenda.filter(x=>x.a!.nextDate!<date).length}</strong></div><div className="card"><Wallet size={20}/><small>Mensalidades ativas previstas</small><strong>{amount.toLocaleString("pt-BR",{style:"currency",currency:"BRL"})}</strong></div></div>
    <div className="dashgrid"><div className="stack"><section className="card"><div className="cardhead"><h2>Agenda de reavaliações</h2><CalendarDays size={18}/></div>{agenda.length?agenda.map(({s,a})=><button key={s.id} className="listrow" onClick={()=>openStudent(s.id,"agenda")}><div><strong>{s.name}</strong><small>{prettyDate(a!.nextDate!,true)} · {s.instructor||"Professor a definir"}</small></div><span className={"pill "+(a!.nextDate!<date?"orange":"neutral")}>{a!.nextDate!<date?"Em atraso":a!.nextDate===date?"Hoje":"Agendada"}</span></button>):<p className="helper">Defina a próxima avaliação na ficha de cada aluno.</p>}</section>
    <section className="card"><div className="cardhead"><h2>Mensalidades e planos</h2><Wallet size={18}/></div><p className="helper">Controle manual de situação e vencimento. Não realiza cobranças.</p>{visible.map(s=><button key={s.id} className="listrow" onClick={()=>openStudent(s.id,"membership")}><div><strong>{s.name}</strong><small>{s.membership?.plan||"Plano não informado"} · {s.membership?.due?prettyDate(s.membership.due,true):"Sem vencimento"}</small></div><span className={"pill "+(pending.includes(s)?"orange":"neutral")}>{pending.includes(s)?"Pendente":s.membership?.status||"Não definido"}</span></button>)}</section></div>
    <section className="card"><div className="cardhead"><h2>Frequência · últimos 30 dias</h2><Clock3 size={18}/></div>{visible.map(s=>{const n=checkins.filter(c=>c.studentId===s.id&&c.date>=shift(date,-29)&&c.date<=date).length;return <button key={s.id} className="listrow" onClick={()=>openStudent(s.id,"presence")}><div><strong>{s.name}</strong><small>{s.unit||"Unidade a definir"}</small></div><b>{n} {n===1?"dia":"dias"}</b></button>})}</section></div></div>
}
