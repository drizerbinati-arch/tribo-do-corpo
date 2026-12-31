"use client";
import {useEffect,useRef,useState} from "react";
import {ArrowLeft,Maximize2,Minimize2,Menu,Expand} from "lucide-react";
import type {Plan,Session} from "@/lib/gym";

export function useImmersive(){
 const [focused,set]=useState(true),ownsScreen=useRef(false);
 useEffect(()=>{
  const changed=()=>{if(!document.fullscreenElement)ownsScreen.current=false};
  document.addEventListener("fullscreenchange",changed);
  return ()=>{
   document.removeEventListener("fullscreenchange",changed);
   if(ownsScreen.current&&document.fullscreenElement===document.documentElement)void document.exitFullscreen().catch(()=>{});
  }
 },[]);
 function enter(){
  set(true);
  if(document.fullscreenEnabled&&!document.fullscreenElement&&document.documentElement.requestFullscreen){
   void document.documentElement.requestFullscreen().then(()=>{ownsScreen.current=true}).catch(()=>{});
  }
 }
 function exit(){
  set(false);
  if(ownsScreen.current&&document.fullscreenElement===document.documentElement)void document.exitFullscreen().catch(()=>{});
 }
 return {focused,enter,exit};
}
export function WorkoutBar({plan,session,device,enter,exit,back}:{plan?:Plan;session?:Session;device?:string;enter:()=>void;exit:()=>void;back?:()=>void}){
 const [native,mark]=useState(false);
 useEffect(()=>{
  const sync=()=>mark(!!document.fullscreenElement);
  sync();document.addEventListener("fullscreenchange",sync);return()=>document.removeEventListener("fullscreenchange",sync);
 },[]);
 const total=plan?.exercises.length||0;
 const done=plan?.exercises.filter(e=>session?.items.some(x=>x.id===e.id&&x.done)).length||0;
 return <header className="jr-workbar">
  {back&&<button onClick={back} aria-label="Voltar à ficha de treino"><ArrowLeft size={19}/></button>}
  <div><strong>{device||plan?.name||"Meu treino"}</strong>
   {total>0&&<span>{done} de {total} exercícios</span>}</div>
  {document.fullscreenEnabled&&!native&&<button aria-label="Expandir no navegador" title="Expandir no navegador" onClick={enter}><Expand size={18}/></button>}
  <button onClick={exit}>{native?<Minimize2 size={17}/>:<Menu size={17}/>} Portal</button>
  {total>0&&<progress max={total} value={done} aria-label="Progresso no treino"/>}
 </header>
}
export function BackToWorkout({enter}:{enter:()=>void}){
 return <button className="btn outline jr-resume" onClick={()=>{enter();window.scrollTo(0,0)}}><Maximize2 size={16}/>Voltar à tela cheia</button>
}
