"use client";
import {useEffect,useRef,useState} from "react";
import {matchesSearch} from "@/lib/workspace";
import {Ellipsis,X,ChevronRight,Search,type LucideIcon} from "lucide-react";

export type NavigationItem<T extends string>={key:T;label:string;icon:LucideIcon;description?:string};
type Action={label:string;icon:LucideIcon;description?:string;onClick:()=>void};
export function MobileNav<T extends string>({items,primary,current,onSelect,actions=[]}:{items:readonly NavigationItem<T>[];primary:readonly T[];current:T;onSelect:(key:T)=>void;actions?:Action[]}){
 const [open,setOpen]=useState(false),[filter,setFilter]=useState(""),dialog=useRef<HTMLDialogElement>(null);
 const visible=primary.flatMap(k=>items.filter(i=>i.key===k)),extra=items.filter(i=>!primary.includes(i.key)),isExtra=extra.some(i=>i.key===current);
 const searchable=extra.length>6;
 const found=extra.filter(i=>!searchable||matchesSearch(i.label+" "+(i.description||""),filter));
 const shortcuts=actions.filter(a=>!searchable||matchesSearch(a.label+" "+(a.description||""),filter));
 useEffect(()=>{if(open){dialog.current?.showModal();dialog.current?.scrollTo(0,0)}else dialog.current?.close()},[open]);
 useEffect(()=>{const mq=window.matchMedia("(min-width: 901px)");const check=()=>{if(mq.matches)setOpen(false)};mq.addEventListener("change",check);return()=>mq.removeEventListener("change",check)},[]);
 function choose(key:T){setOpen(false);onSelect(key)}
 return <>
  <nav className="mobile-dock" aria-label="Menu principal para celular">
   {visible.map(item=><button key={item.key} className={current===item.key?"dock-active":""} aria-current={current===item.key?"page":undefined} onClick={()=>choose(item.key)}><item.icon size={23} strokeWidth={current===item.key?2.5:1.8}/><span>{item.label}</span></button>)}
   <button className={isExtra?"dock-active":""} aria-haspopup="dialog" aria-expanded={open} onClick={()=>{setFilter("");setOpen(true)}}><Ellipsis size={24}/><span>Mais</span></button>
  </nav>
  <dialog className="mobile-menu-sheet" ref={dialog} aria-label="Mais opções" onCancel={e=>{e.preventDefault();setOpen(false)}} onClick={e=>{if(e.target===e.currentTarget){const r=e.currentTarget.getBoundingClientRect();if(e.clientY<r.top||e.clientY>r.bottom||e.clientX<r.left||e.clientX>r.right)setOpen(false)}}}>
   <div className="mobile-sheet-handle"/>
   <header><h2>Mais opções</h2><button className="iconbtn" aria-label="Fechar menu" onClick={()=>setOpen(false)}><X size={21}/></button></header>
   {searchable&&<label className="sheet-filter"><Search size={18}/><input aria-label="Filtrar opções" type="search" placeholder="Buscar no menu" value={filter} onChange={e=>setFilter(e.target.value)}/></label>}
   {!found.length&&!shortcuts.length&&<p role="status" className="empty">Nenhuma opção encontrada.</p>}
   <div className="mobile-sheet-list">{found.map(item=><button key={item.key} className={current===item.key?"selected":""} aria-current={current===item.key?"page":undefined} onClick={()=>choose(item.key)}><span className="sheet-icon"><item.icon size={22}/></span><span><strong>{item.label}</strong>{item.description&&<small>{item.description}</small>}</span><ChevronRight size={18}/></button>)}
    {shortcuts.map(a=><button key={a.label} onClick={()=>{setOpen(false);a.onClick()}}><span className="sheet-icon"><a.icon size={22}/></span><span><strong>{a.label}</strong>{a.description&&<small>{a.description}</small>}</span><ChevronRight size={18}/></button>)}
   </div>
  </dialog>
 </>
}
