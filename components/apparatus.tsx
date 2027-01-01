"use client";
import {useState} from "react";
import {Check,ChevronDown,Search,Download} from "lucide-react";
import {apparatus,findIcon,glyphUrl,type Equipment} from "@/lib/apparatus";
import {matchesSearch} from "@/lib/workspace";
export function Apparatus({m,inline=false}:{m:Equipment;inline?:boolean}){
 const art=findIcon(m);
 const paths=art.parts.map((p,i)=><path d={p.d} stroke={p.stroke} strokeWidth={p.width} fill={p.fill} key={i}/>);
 return inline?<g transform="scale(.75)" strokeLinecap="round" strokeLinejoin="round">{paths}</g>:
 <svg aria-hidden="true" className="tribo-mark ap-glyph" width="64" height="64" viewBox="0 0 64 64" strokeLinecap="round" strokeLinejoin="round">{paths}</svg>;
}
const types=["Todos",...new Set(apparatus.map(p=>p.group))];
export function ChooseApparatus({m,choose,photo}:{m:Equipment;choose:(value:string)=>void;photo:boolean}){
 const [query,search]=useState(""),[group,filter]=useState("Todos");
 const shown=apparatus.filter(x=>(group==="Todos"||group===x.group)&&matchesSearch(x.name+" "+x.group,query));
 const current=findIcon(m),auto=findIcon({name:m.name});
 return <section className="wide ap-box">
  <details>
   <summary><Apparatus m={m}/><span><strong>Ícone do aparelho</strong><small aria-live="polite">{m.icon?"Selecionado":"Automático"} · {current.name}</small></span><ChevronDown size={19}/></summary>
   <p>{photo?"A foto tem prioridade no catálogo. O ícone identifica a etiqueta, a TV e as listas compactas.":"Escolha um desenho ou deixe o sistema identificar o aparelho pelo nome."}</p>
   <label className="ap-auto"><input type="radio" name="icon" checked={!m.icon} value="" onChange={()=>choose("")}/>Automático · {auto.name}</label>
   <div className="ap-search"><Search size={18}/><input type="search" autoComplete="off" placeholder="Buscar entre os 37 ícones" aria-label="Buscar ícone" value={query} onChange={e=>search(e.target.value)} onKeyDown={e=>{if(e.key==="Enter")e.preventDefault()}}/></div>
   <div className="ap-filters">{types.map(t=><button type="button" key={t} aria-pressed={t===group} onClick={()=>filter(t)}>{t}</button>)}</div>
   <div className="ap-grid">{shown.map(x=><label key={x.id} className="ap-option">
    <input type="radio" name="icon" value={x.id} checked={m.icon===x.id} onChange={()=>choose(x.id)}/>
    <Apparatus m={{name:x.name,icon:x.id}}/><span>{x.name}</span>{x.id===m.icon&&<Check size={17}/>}</label>)}</div>
   {!shown.length&&<button type="button" onClick={()=>{filter("Todos");search("")}}>Nenhum ícone encontrado · limpar busca</button>}
   <a className="ap-download" download={current.id+".svg"} href={glyphUrl(m)}><Download size={16}/>Baixar ícone em SVG</a>
  </details>
 </section>
}
