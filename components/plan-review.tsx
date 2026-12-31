"use client";
import {useMemo,useState} from "react";
import {ChevronDown,ChevronRight,Search,TriangleAlert} from "lucide-react";
import {auditPlans,counts} from "@/lib/plan-review";
import type {Entry,Plan,Specs} from "@/lib/gym";
import {matchesSearch} from "@/lib/workspace";

export function Impact({data,id,specs}:{data:Entry[];id:string;specs?:Specs}){
 const rows=auditPlans(data,{id,specs});
 if(!rows.length)return null;
 const added=rows.filter(r=>r.added);
 return <aside role="status" className="wide rv-impact">
  <b><TriangleAlert size={17}/>Após salvar · {counts(rows)} para revisar</b>
  <p>{added.length?added.length+(added.length===1?" novo exercício incompatível. ":" novos exercícios incompatíveis. "):""}As fichas serão preservadas. Confira a lista em Aparelhos ou Treinos.</p>
 </aside>;
}

export function PlanReview({data,open}:{data:Entry[];open:(plan:Plan,exercise:string)=>void}){
 const rows=useMemo(()=>auditPlans(data),[data]);
 const [expanded,toggle]=useState(false),[term,query]=useState(""),[limit,more]=useState(8);
 const filtered=rows.filter(({student,plan,ex,machine,issues})=>matchesSearch([student.name,plan.name,ex.name,machine?.name,...issues].join(" "),term));
 if(!rows.length)return null;
 return <section className="rv" aria-label="Revisão das fichas">
  <button className="rv-head" type="button" aria-expanded={expanded} onClick={()=>toggle(!expanded)}>
   <TriangleAlert/><span><b>Fichas para revisar</b><small>{counts(rows)} · {rows.length} {rows.length===1?"exercício":"exercícios"}</small></span><ChevronDown/>
  </button>
  {expanded&&<div className="rv-body">
   <label><Search size={17}/><input type="search" value={term} placeholder="Aluno, aparelho ou exercício" aria-label="Filtrar fichas para revisar" onChange={e=>{query(e.target.value);more(8)}}/></label>
   <p role="status">{filtered.length?counts(filtered):"Nenhuma pendência encontrada para esta busca."}</p>
   {filtered.slice(0,limit).map(({student,plan,ex,machine,issues})=><article key={JSON.stringify([plan.id,ex.id])}>
    <div><strong>{student.name} · {plan.name}</strong><p>{ex.name}{machine&&ex.name!==machine.name?" · "+machine.name:""}</p>
     {issues.map(message=><small key={message}>{message}</small>)}</div>
    <button type="button" onClick={()=>open(plan,ex.id)} aria-label={"Revisar "+ex.name+" de "+student.name}>Revisar<ChevronRight size={16}/></button>
   </article>)}
   {limit<filtered.length&&<button type="button" onClick={()=>more(limit+8)}>Mostrar mais</button>}
  </div>}
 </section>;
}
