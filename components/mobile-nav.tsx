"use client";
import {useEffect,useRef,useState} from "react";
import {Ellipsis,X,ChevronRight,type LucideIcon} from "lucide-react";

export type NavigationItem<T extends string>={key:T;label:string;icon:LucideIcon;description?:string};
type Action={label:string;icon:LucideIcon;description?:string;onClick:()=>void};
export function MobileNav<T extends string>({items,primary,current,onSelect,actions=[]}:{items:readonly NavigationItem<T>[];primary:readonly T[];current:T;onSelect:(key:T)=>void;actions?:Action[]}){
 const [open,setOpen]=useState(false),dialog=useRef<HTMLDialogElement>(null);
 const visible=primary.flatMap(k=>items.filter(i=>i.key===k)),extra=items.filter(i=>!primary.includes(i.key)),isExtra=extra.some(i=>i.key===current);
 useEffect(()=>{if(open)dialog.current?.showModal();else dialog.current?.close()},[open]);
 useEffect(()=>{const mq=window.matchMedia("(min-width: 901px)");const check=()=>{if(mq.matches)setOpen(false)};mq.addEventListener("change",check);return()=>mq.removeEventListener("change",check)},[]);
 function choose(key:T){setOpen(false);onSelect(key)}
 return <>
  <nav className="mobile-dock" aria-label="Menu principal para celular">
   {visible.map(item=><button key={item.key} className={current===item.key?"dock-active":""} aria-current={current===item.key?"page":undefined} onClick={()=>choose(item.key)}><item.icon size={23} strokeWidth={current===item.key?2.5:1.8}/><span>{item.label}</span></button>)}
   <button className={isExtra?"dock-active":""} aria-haspopup="dialog" aria-expanded={open} onClick={()=>setOpen(true)}><Ellipsis size={24}/><span>Mais</span></button>
  </nav>
  <dialog className="mobile-menu-sheet" ref={dialog} aria-label="Mais opções" onCancel={e=>{e.preventDefault();setOpen(false)}} onClick={e=>{if(e.target===e.currentTarget){const r=e.currentTarget.getBoundingClientRect();if(e.clientY<r.top||e.clientY>r.bottom||e.clientX<r.left||e.clientX>r.right)setOpen(false)}}}>
   <div className="mobile-sheet-handle"/>
   <header><h2>Mais opções</h2><button className="iconbtn" aria-label="Fechar menu" onClick={()=>setOpen(false)}><X size={21}/></button></header>
   <div className="mobile-sheet-list">{extra.map(item=><button key={item.key} className={current===item.key?"selected":""} aria-current={current===item.key?"page":undefined} onClick={()=>choose(item.key)}><span className="sheet-icon"><item.icon size={22}/></span><span><strong>{item.label}</strong>{item.description&&<small>{item.description}</small>}</span><ChevronRight size={18}/></button>)}
    {actions.map(a=><button key={a.label} onClick={()=>{setOpen(false);a.onClick()}}><span className="sheet-icon"><a.icon size={22}/></span><span><strong>{a.label}</strong>{a.description&&<small>{a.description}</small>}</span><ChevronRight size={18}/></button>)}
   </div>
  </dialog>
 </>
}
