"use client";
import {useEffect,useRef,useState} from "react";
import {useOverlayBack} from "./smart-ui";
import {matchesSearch} from "@/lib/workspace";
import {Ellipsis,X,ChevronRight,Search,LayoutGrid,type LucideIcon} from "lucide-react";

export type NavigationItem<T extends string>={key:T;label:string;icon:LucideIcon;description?:string;group?:string};
type Action={label:string;icon:LucideIcon;description?:string;onClick:()=>void};
type MenuProps<T extends string>={items:readonly NavigationItem<T>[];primary:readonly T[];current:T;onSelect:(key:T)=>void;actions?:Action[];desktop?:boolean;desktopPrimary?:readonly T[]};
export function MobileNav<T extends string>({items,primary,current,onSelect,actions=[],desktop=false,desktopPrimary}:MenuProps<T>){
 const [open,setOpen]=useState(false),[filter,setFilter]=useState(""),[fromDesktop,setFromDesktop]=useState(false),dialog=useRef<HTMLDialogElement>(null);
 useOverlayBack(open,()=>setOpen(false));
 const visible=primary.flatMap(k=>items.filter(i=>i.key===k)),extra=items.filter(i=>!primary.includes(i.key)),isExtra=extra.some(i=>i.key===current);
 const desktopKeys=desktopPrimary||primary,desktopItems=desktopKeys.flatMap(k=>items.filter(i=>i.key===k)),desktopExtra=items.filter(i=>!desktopKeys.includes(i.key));
 const secondary=fromDesktop?desktopExtra:extra,searchable=items.length>6;
 const candidates=searchable&&filter.trim()?items:secondary;
 const found=candidates.filter(i=>!searchable||matchesSearch(i.label+" "+(i.description||"")+" "+(i.group||""),filter));
 const shortcuts=actions.filter(a=>!searchable||matchesSearch(a.label+" "+(a.description||""),filter));
 const groups=Array.from(new Set(found.map(x=>x.group||"Menu")));
 useEffect(()=>{if(open){dialog.current?.showModal();dialog.current?.querySelector(".mobile-sheet-list")?.scrollTo(0,0)}else dialog.current?.close()},[open]);
 useEffect(()=>{const mq=window.matchMedia("(min-width: 901px)");const check=()=>setOpen(false);mq.addEventListener("change",check);return()=>mq.removeEventListener("change",check)},[]);
 function choose(key:T){setOpen(false);onSelect(key)}
 function launch(onDesktop:boolean){setFromDesktop(onDesktop);setFilter("");setOpen(true)}
 return <>
  {desktop&&<nav className="portal-desktop-menu" aria-label="Menu do aluno">{desktopItems.map(item=><button key={item.key} data-area={item.group} className={current===item.key?"selected":""} aria-current={current===item.key?"page":undefined} onClick={()=>choose(item.key)}><item.icon size={19}/>{item.label}</button>)}<button className={desktopExtra.some(i=>i.key===current)?"selected":""} aria-haspopup="dialog" aria-expanded={open&&fromDesktop} onClick={()=>launch(true)}><LayoutGrid size={18}/> Mais serviços</button></nav>}
  <nav className="mobile-dock" aria-label="Menu principal para celular">
   {visible.map(item=><button key={item.key} data-area={item.group} className={current===item.key?"dock-active":""} aria-current={current===item.key?"page":undefined} onClick={()=>choose(item.key)}><item.icon size={23} strokeWidth={current===item.key?2.5:1.8}/><span>{item.label}</span></button>)}
   <button className={isExtra?"dock-active":""} aria-haspopup="dialog" aria-expanded={open&&!fromDesktop} onClick={()=>launch(false)}><Ellipsis size={24}/><span>Mais</span></button>
  </nav>
  <dialog className={"mobile-menu-sheet "+(fromDesktop?"desktop-more-sheet":"")} ref={dialog} aria-label="Mais opções" onCancel={e=>{e.preventDefault();setOpen(false)}} onClick={e=>{if(e.target===e.currentTarget){const r=e.currentTarget.getBoundingClientRect();if(e.clientY<r.top||e.clientY>r.bottom||e.clientX<r.left||e.clientX>r.right)setOpen(false)}}}>
   <div className="mobile-sheet-handle"/>
   <header><h2>{fromDesktop?"Serviços da academia":"Mais opções"}</h2><button className="iconbtn" aria-label="Fechar menu" onClick={()=>setOpen(false)}><X size={21}/></button></header>
   {searchable&&<label className="sheet-filter"><Search size={18}/><input aria-label="Filtrar opções" type="search" placeholder="Buscar no menu" value={filter} onChange={e=>setFilter(e.target.value)}/></label>}
   {!found.length&&!shortcuts.length&&<p role="status" className="empty">Nenhuma opção encontrada.</p>}
   <div className="mobile-sheet-list">
    {groups.map(group=><section key={group} className="menu-group">{group!=="Menu"&&<h3>{group}</h3>}{found.filter(i=>(i.group||"Menu")===group).map(item=><button key={item.key} data-area={item.group} className={current===item.key?"selected":""} aria-current={current===item.key?"page":undefined} onClick={()=>choose(item.key)}><span className="sheet-icon"><item.icon size={22}/></span><span><strong>{item.label}</strong>{item.description&&<small>{item.description}</small>}</span><ChevronRight size={18}/></button>)}</section>)}
    {!!shortcuts.length&&<section className="menu-group"><h3>Ações rápidas</h3>{shortcuts.map(a=><button key={a.label} onClick={()=>{setOpen(false);a.onClick()}}><span className="sheet-icon"><a.icon size={22}/></span><span><strong>{a.label}</strong>{a.description&&<small>{a.description}</small>}</span><ChevronRight size={18}/></button>)}</section>}
   </div>
  </dialog>
 </>
}
