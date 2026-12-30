"use client";
import {useId,useMemo,useState} from "react";
import {Activity,ArrowDownRight,ArrowUpRight,ChevronLeft,ChevronRight,Dumbbell,Trophy} from "lucide-react";
import {fmt,prettyDate,type Session} from "../lib/gym";
import {describe,kgText,periodStart,seriesHistory} from "../lib/training";

const periods=[["7","7 dias"],["30","30 dias"],["90","90 dias"],["6m","6 meses"],["12m","1 ano"],["all","Tudo"]];
export function TrainingChart({sessions,day}:{sessions:Session[];day:string}){
 const uid=useId().replace(/[^a-z0-9]/gi,"");
 const series=useMemo(()=>seriesHistory(sessions,day),[sessions,day]);
 const [chosen,pick]=useState(""),[range,period]=useState("90"),[metric,mode]=useState<"peak"|"volume">("peak"),[pointer,move]=useState<number|null>(null);
 const names=[...series.entries()].sort((a,b)=>b[1].at(-1)!.date.localeCompare(a[1].at(-1)!.date));
 const key=series.has(chosen)?chosen:names[0]?.[0]??"";
 const all=series.get(key)??[],visible=all.filter(r=>r.date>=periodStart(day,range));
 const eligible=visible.filter(row=>metric==="peak"||row.volume!==null);
 const monthly=sessions.filter(s=>s.date<=day&&s.date.startsWith(day.slice(0,7))&&s.items.length>0&&s.items.every(i=>i.done)).length;
 const best=all.reduce((n,r)=>Math.max(n,r.peak),0);
 const first=eligible[0]?.[metric],latest=eligible.at(-1)?.[metric];
 const change=first&&latest!=null&&eligible.length>1?(latest-first)/first*100:null;
 const n=eligible.length,index=pointer===null?n-1:Math.min(n-1,pointer);
 const values=eligible.map(x=>x[metric]!);
 const high=Math.max(...values,1),low=Math.min(...values,high);
 const floor=Math.max(0,low-(high-low)*.33-high*.05),ceil=high+(high-floor)*.16;
 const xs=values.map((_,i)=>n===1?200:12+i*376/(n-1));
 const ys=values.map(v=>127-(v-floor)*117/(ceil-floor));
 const coords=xs.map((x,i)=>x+","+ys[i]).join(" ");
 const current=eligible[index];
 return <section className="td-chart card">
   <header className="td-between"><h2><Activity size={20}/> Evolução no treino</h2><small>{monthly} {monthly===1?"treino completo":"treinos completos"} no mês</small></header>
   {!names.length?<p className="td-muted">Conclua um exercício para começar o histórico de cargas e repetições.</p>:<>
    <div className="td-filters">
     <label>Exercício<select value={key} onChange={ev=>{pick(ev.target.value);move(null)}}>
       {names.map(([k,points])=>{const e=points.at(-1)!.item;return <option key={k} value={k}>{e.name}{e.machineId&&e.machineName&&e.machineName.toLocaleLowerCase("pt-BR")!==e.name.toLocaleLowerCase("pt-BR")?" · "+e.machineName:""}</option>})}
     </select></label>
     <label>Período<select value={range} onChange={ev=>{period(ev.target.value);move(null)}}>{periods.map(([v,t])=><option value={v} key={v}>{t}</option>)}</select></label>
    </div>
    <div className="td-statrow">
     <div><small>Recorde de carga</small><strong><Trophy size={16}/>{best?kgText(best):"—"}</strong></div>
     <div><small>Volume mais recente</small><strong>{visible.at(-1)?.volume!=null?kgText(visible.at(-1)!.volume!):"—"}</strong></div>
     <div><small>Execuções</small><strong>{visible.length}</strong></div>
    </div>
    <div className="td-between td-chart-mode">
     <div className="td-tabs">{(["peak","volume"] as const).map(m=><button type="button" key={m} aria-pressed={metric===m} onClick={()=>{mode(m);move(null)}}>{m==="peak"?"Carga máxima":"Volume"}</button>)}</div>
     {change!==null&&<b className={change<0?"down":""}>{change!==0&&(change>0?<ArrowUpRight size={16}/>:<ArrowDownRight size={16}/>)}{change>0?"+":""}{fmt(change,1)}% no período</b>}
    </div>
    {current?<div className="td-plot">
     <div className="td-between"><div><small>{prettyDate(current.date,true)} · {current.name}</small><strong>{kgText(values[index])}</strong></div>
     <div className="td-arrows">
       <button type="button" disabled={!index} onClick={()=>move(index-1)} aria-label="Execução anterior"><ChevronLeft size={18}/></button>
       <button type="button" disabled={index>=n-1} onClick={()=>move(index+1)} aria-label="Execução seguinte"><ChevronRight size={18}/></button>
     </div></div>
     <svg viewBox="0 0 400 140" role="img" aria-label={(metric==="peak"?"Carga":"Volume")+" em kg por execução, em ordem cronológica"} onClick={event=>{
       const r=event.currentTarget.getBoundingClientRect();
       move(Math.max(0,Math.min(n-1,Math.round(((event.clientX-r.left)*400/r.width-12)*(n-1)/376))));
     }}>
      <defs><linearGradient id={"td"+uid} x1="0" x2="0" y1="0" y2="1"><stop stopColor="#fc5b62" stopOpacity=".35"/><stop offset="1" stopColor="#fc5b62" stopOpacity="0"/></linearGradient></defs>
      {[14,52,90,128].map(y=><line key={y} x1={0} x2={400} y1={y} y2={y} stroke="#3b4657" strokeDasharray="4 5"/>)}
      {n>1&&<><polygon points={"12,136 "+coords+" 388,136"} fill={"url(#td"+uid+")"}/><polyline points={coords} fill="none" stroke="#ff7784" strokeWidth="3" strokeLinejoin="round" strokeLinecap="round"/></>}
      <line x1={xs[index]} y1={ys[index]} x2={xs[index]} y2={134} stroke="#fff" strokeDasharray="3 4"/>
      {n<43&&values.map((value,i)=><circle key={i} cx={xs[i]} cy={ys[i]} r={3} fill="#ff9598"><title>{prettyDate(eligible[i].date)} · {kgText(value)}</title></circle>)}
      <circle cx={xs[index]} cy={ys[index]} r="11" fill="#ff58695e"/><circle cx={xs[index]} cy={ys[index]} r="5.6" stroke="#fff" strokeWidth="3" fill="#e02739"/>
     </svg>
     <div className="td-between"><small>{prettyDate(eligible[0].date)} · {kgText(values[0])}</small><small>{index+1} de {n}</small>{n>1&&<small>{prettyDate(eligible[n-1].date)} · {kgText(values[n-1])}</small>}</div>
     <p><Dumbbell size={16}/>{describe(current.item)}</p>
    </div>:<p className="td-muted">{!visible.length?"Sem execuções neste período. Experimente outro intervalo.":"Não há volume calculável neste período."}</p>}
    <p className="td-muted">Recorde de todo o histórico. O volume soma carga × repetições das séries do exercício. Registros sem carga, com tempo ou repetições indefinidas ficam fora do cálculo.</p>
    {visible.length>0&&<details><summary>Ver registros do período ({visible.length})</summary>
      {visible.slice().reverse().map((r,i)=><div className="td-history" key={i}><strong>{prettyDate(r.date,true)}{r.record?" · Recorde":""}</strong><span>{describe(r.item)}</span><small>{r.volume!==null?"Volume de "+kgText(r.volume):"Volume indisponível"}{r.item.feedback?" · "+r.item.feedback.level:""}</small></div>)}
    </details>}
   </>}
 </section>;
}
