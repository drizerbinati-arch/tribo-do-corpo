"use client";
import {createPortal} from "react-dom";
import {useEffect,useRef,useState} from "react";
import {Check,Contrast,Moon,Palette,Sun,Type,X} from "lucide-react";
type Theme="light"|"dark"|"auto";
const storage="tribo:appearance:1";
export function VisualOptions({items=[],jump,scope="",home=false}:{items?:string[];jump?:(key:string)=>void;scope?:string;home?:boolean}){
 const [look,set]=useState<{theme:Theme;large:boolean;contrast:boolean}>({theme:"light",large:false,contrast:false});
 const dialog=useRef<HTMLDialogElement>(null),[quick,choose]=useState<string[]>([]);
 const [ready,enable]=useState(false);
 useEffect(()=>{
  try{
   const p=JSON.parse(localStorage.getItem(storage)||"{}");
   set({theme:["dark","auto"].includes(p.theme)?p.theme:"light",large:!!p.large,contrast:!!p.contrast});
   const a=JSON.parse(localStorage.getItem(storage+scope)||"[]");
   if(Array.isArray(a))choose(a.filter(i=>items.includes(i)).slice(0,3));
  }catch{}enable(true);
 },[scope]);
 useEffect(()=>{
  if(!ready)return;
  const root=document.documentElement,m=window.matchMedia("(prefers-color-scheme:dark)");
  const apply=()=>{
   root.dataset.tribo=look.theme==="auto"?(m.matches?"dark":"light"):look.theme;
   root.classList.toggle("lv-large",look.large);root.classList.toggle("lv-contrast",look.contrast);
  };
  apply();m.addEventListener("change",apply);
  try{localStorage.setItem(storage,JSON.stringify(look));if(scope)localStorage.setItem(storage+scope,JSON.stringify(quick))}catch{}
  return()=>{m.removeEventListener("change",apply);delete root.dataset.tribo;root.classList.remove("lv-large","lv-contrast")}
 },[look,quick,ready,scope]);
 return <>
  <button type="button" aria-label="Personalizar aparência" title="Aparência e atalhos" className="lv-settings" onClick={()=>dialog.current?.showModal()}><Palette size={19}/></button>
  <dialog className="lv lv-options" ref={dialog} aria-label="Personalizar aparência">
   <div className="lv-row"><h2>Aparência</h2><button type="button" aria-label="Fechar" onClick={()=>dialog.current?.close()}><X size={18}/></button></div>
   <p>Estas preferências ficam neste navegador.</p>
   <div className="lv-row">{(["light","dark","auto"] as const).map((key,i)=>{const Icon=[Sun,Moon,Contrast][i];return <button key={key} type="button" aria-pressed={look.theme===key} onClick={()=>set({...look,theme:key})}><Icon size={17}/>{["Claro","Escuro","Sistema"][i]}</button>})}</div>
   <button type="button" aria-pressed={look.large} onClick={()=>set({...look,large:!look.large})}><Type size={18}/>Texto maior {look.large&&<Check size={16}/>}</button>
   <button type="button" aria-pressed={look.contrast} onClick={()=>set({...look,contrast:!look.contrast})}><Contrast size={18}/>Alto contraste {look.contrast&&<Check size={16}/>}</button>
   {!!items.length&&<><b>Atalhos do início · {quick.length}/3</b><div className="lv-row">{items.map(k=><button type="button" key={k} aria-pressed={quick.includes(k)} disabled={quick.length>=3&&!quick.includes(k)} onClick={()=>choose(quick.includes(k)?quick.filter(n=>n!==k):[...quick,k])}>{k}</button>)}</div></>}
   <button type="button" className="lv-accent" onClick={()=>dialog.current?.close()}>Concluir</button>
  </dialog>
  {home&&!!quick.length&&document.getElementById("lv-quick-host")&&createPortal(<div className="lv lv-row lv-quick" aria-label="Atalhos">{quick.map(k=><button key={k} type="button" onClick={()=>jump?.(k)}>{k}</button>)}</div>,document.getElementById("lv-quick-host")!)}
 </>
}
