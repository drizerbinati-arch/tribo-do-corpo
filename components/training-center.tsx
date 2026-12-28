"use client";
import {useMemo,useState} from "react";
import {AlertTriangle,ArrowRight,CalendarClock,Check,ClipboardCheck,Clock3,MessageSquareText,RefreshCw,Search,TrendingUp,Trophy} from "lucide-react";
import {prettyDate,type Entry,type Session} from "../lib/gym";
import {matchesSearch} from "../lib/workspace";
import {trainingSignals,groups,describe,type Group,type Signal} from "../lib/training";
const icons={pain:AlertTriangle,feedback:MessageSquareText,review:CalendarClock,away:Clock3,record:Trophy,seen:Check,flat:TrendingUp,assessment:ClipboardCheck};
export function TrainingCenter({data,day,busy,open,reload,read}:{data:Entry[];day:string;busy:boolean;open:(alert:Signal)=>void;reload:()=>Promise<boolean>;read:(s:Session)=>Promise<boolean>}){
 const events=useMemo(()=>trainingSignals(data,day),[data,day]);
 const [choice,select]=useState<Group|"pending">("pending"),[search,set]=useState(""),[updating,refresh]=useState(false),[limit,show]=useState(20);
 const rows=events.filter(x=>(choice==="pending"?["pain","feedback"].includes(x.group):x.group===choice)&&matchesSearch(x.student+" "+x.title,search))
   .sort((a,b)=>Number(b.group==="pain")-Number(a.group==="pain"));
 const countStudents=new Set(rows.map(x=>x.studentId)).size;
 const total=(group:Group)=>events.filter(x=>x.group===group).length;
 async function mark(row:Signal){
   if(!row.session||!row.item)return;
   const s=row.session,readAt=new Date().toISOString();
   await read({...s,items:s.items.map(i=>i.id===row.item?.id&&i.feedback?{...i,feedback:{...i.feedback,readAt}}:i)});
 }
 return <section className="td-center">
   <header className="td-between">
    <div><h2>Painel da equipe</h2><p>Alunos da academia · {prettyDate(day,true)}</p></div>
    <button className="btn outline compact" disabled={updating||busy} onClick={async()=>{refresh(true);try{await reload()}finally{refresh(false)}}}><RefreshCw size={16}/> {updating?"Atualizando…":"Atualizar"}</button>
   </header>
   <div className="td-groups">
     {groups.map(([g,label])=>{const Icon=icons[g];return <button type="button" key={g} data-group={g} aria-pressed={choice===g} onClick={()=>{select(g);set("");show(20)}}>
       <span><Icon size={17}/>{label}</span><strong>{total(g)}</strong><ArrowRight size={16}/>
     </button>})}
   </div>
   <div className="td-inbox card">
    <div className="td-between">
     <div><h2>{choice==="pending"?"Relatos pendentes":groups.find(g=>g[0]===choice)?.[1]}</h2><p>{rows.length} {rows.length===1?"registro":"registros"} · {countStudents} {countStudents===1?"aluno":"alunos"}</p></div>
     <label><Search size={16}/><input type="search" placeholder="Aluno ou exercício" aria-label="Pesquisar aluno ou exercício" value={search} onChange={ev=>{set(ev.target.value);show(20)}}/></label>
    </div>
    {choice!=="pending"&&<button type="button" className="td-text" onClick={()=>{select("pending");set("");show(20)}}>Todos os relatos pendentes ({total("pain")+total("feedback")})</button>}
    {choice==="flat"&&<p className="td-muted">Compara execuções recentes com a última carga registrada de 30 a 90 dias atrás. Cada alteração de carga continua sob decisão do professor.</p>}
    {choice==="record"&&<p className="td-muted">Novos máximos dos últimos sete dias, um por exercício e aluno.</p>}
    {!rows.length&&<div className="td-none"><ClipboardCheck size={27}/>{search?"Nenhum resultado para esta busca.":"Nenhum registro neste filtro."}</div>}
    {rows.slice(0,limit).map((row,i)=>{
      const Icon=icons[row.group];
      return <article key={i} className="td-event" data-group={row.group}>
        <div className="td-badge"><Icon size={19}/></div>
        <div className="td-copy"><strong>{row.student}</strong><span>{row.title}</span>
          <p>{row.detail}</p>
          {row.item&&(row.item.rounds||row.item.done)&&<small>{describe(row.item)}</small>}
          <small>{prettyDate(row.date,true)} {row.group==="seen"&&"· Visto pela equipe"}</small>
        </div>
        <div className="td-actions">
          <button type="button" className="td-text" onClick={()=>open(row)}>{row.group==="assessment"?"Avaliações":"Abrir ficha"}<ArrowRight size={15}/></button>
          {row.session&&row.group!=="seen"&&<button type="button" disabled={busy} onClick={()=>void mark(row)}><Check size={15}/> Marcar como lido</button>}
        </div>
      </article>;
    })}
    {rows.length>limit&&<button type="button" onClick={()=>show(n=>n+20)}>Mostrar mais ({rows.length-limit} restantes)</button>}
   </div>
 </section>;
}
