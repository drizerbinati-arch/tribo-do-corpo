"use client";
import {useState,useEffect,useRef,type ReactNode} from "react";
import {createPortal} from "react-dom";
import {Camera,ImagePlus,ArrowLeft,Trash2} from "lucide-react";

export const imagePath=(rev?:string)=>rev?"/api/catalog?id="+encodeURIComponent(rev):"";
export function Illustration({rev,alt,children}:{rev?:string;alt:string;children:ReactNode}){
 const [bad,error]=useState("");
 return rev&&rev!==bad?<img className="sc-thumb" alt={alt} loading="lazy" src={imagePath(rev)} onError={()=>error(rev)}/>:children;
}
export function ImageInput({value,change,profile=false,label="Foto",pending}:{value:string;change:(x:string)=>void;profile?:boolean;label?:string;pending?:(busy:boolean)=>void}){
 const [error,warn]=useState(""),[loading,set]=useState(false);
 const source=useRef<HTMLInputElement>(null),camera=useRef<HTMLInputElement>(null);
 async function read(file?:File){
  if(!file||loading)return;
  const url=URL.createObjectURL(file);
  try{
   set(true);pending?.(true);warn("");
   if(!["image/jpeg","image/png","image/webp"].includes(file.type)||file.size>12*1024*1024)throw Error();
   const img=new Image();img.src=url;await img.decode();
   const canvas=document.createElement("canvas");canvas.width=canvas.height=448;
   const ctx=canvas.getContext("2d")!;ctx.fillStyle="#f4f6f9";ctx.fillRect(0,0,448,448);
   const scale=448/(profile?Math.min(img.width,img.height):Math.max(img.width,img.height));
   const w=img.width*scale,h=img.height*scale;
   ctx.drawImage(img,(448-w)/2,(448-h)/2,w,h);
   change(canvas.toDataURL("image/jpeg",.8));
  }catch{warn("Use uma imagem JPG, PNG ou WebP de até 12 MB.")}
  finally{URL.revokeObjectURL(url);set(false);pending?.(false)}
 }
 const input=(capture:boolean)=><input hidden type="file" accept="image/jpeg,image/png,image/webp" capture={capture?profile?"user":"environment":undefined} ref={capture?camera:source} onChange={e=>{void read(e.target.files?.[0]);e.target.value=""}}/>;
 return <div className="sc-photo wide">
  {value?<img src={value} alt="Prévia da imagem" className={profile?"sc-round":""}/>:<span><Camera/></span>}
  <div><strong>{loading?"Preparando imagem…":label}</strong>
   <div className="sc-actions">{input(false)}{input(true)}
    <button type="button" disabled={loading} onClick={()=>source.current?.click()}><ImagePlus/>{value?"Trocar":"Enviar imagem"}</button>
    <button type="button" disabled={loading} onClick={()=>camera.current?.click()}><Camera/>Câmera</button>
    {value&&<button type="button" data-remove disabled={loading} onClick={()=>{change("");warn("")}}><Trash2/>Remover</button>}
   </div><small>JPG, PNG ou WebP · até 12 MB</small>{error&&<p role="alert">{error}</p>}</div>
 </div>;
}
export async function smart<T>(body?:unknown,path=""):Promise<T>{
 const r=await fetch("/api/smart"+path,{cache:"no-store",...(body?{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)}:{})});
 const json=await r.json();if(!r.ok)throw Error(json.error||"Não foi possível concluir.");return json;
}
export const message=(e:unknown)=>e instanceof TypeError?"Confira a conexão e tente novamente.":(e as Error).message;
type PageState={session:string;page:string;student:string};
export function usePageHistory(current:string,enabled:boolean,restore:(page:string,id:string)=>boolean|void,student=""){
 const callback=useRef(restore),prior=useRef(current),key=useRef(""),active=useRef({page:current,student});
 callback.current=restore;active.current={page:current,student};
 useEffect(()=>{
  if(!enabled)return;
  const session=crypto.randomUUID();key.current=session;prior.current=current;
  history.replaceState({...history.state,tribo:{session,page:current,student}},"");
  const pop=(e:PopStateEvent)=>{
   const target=e.state?.tribo as PageState|undefined;
   if(target?.session!==session)return;
   // Never reopen a stale form when going forward in the browser.
   if(e.state.editor)history.replaceState({...e.state,editor:null},"");
   if(target.page===active.current.page)return;
   if(callback.current(target.page,target.student)===false){
    history.pushState({...history.state,editor:null,tribo:{session,...active.current}},"");return;
   }
   prior.current=target.page;
  };
  window.addEventListener("popstate",pop);return()=>window.removeEventListener("popstate",pop);
 },[enabled]);
 useEffect(()=>{
  if(!enabled)return;
  const value={...history.state,tribo:{session:key.current,page:current,student}};
  if(prior.current!==current){
   if(value.editor&&!document.querySelector(".sc-screen,dialog[open]"))history.replaceState({...value,editor:null},"");
   else if(!value.editor)history.pushState(value,"");
   else {
    history.replaceState({...value,editor:null},"");
    history.pushState(value,"");
   }
  }else history.replaceState(value,"");
  prior.current=current;
 },[current,enabled,student]);
}
// An open editor/menu consumes exactly one Back, including Android's system gesture.
export function useOverlayBack(open:boolean,close:()=>boolean|void){
 const callback=useRef(close);callback.current=close;
 useEffect(()=>{
  if(!open)return;
  const id=crypto.randomUUID();
  const state={...history.state,editor:id};
  if(history.state?.editor)history.replaceState(state,"");else history.pushState(state,"");
  const pop=(e:PopStateEvent)=>{
   e.stopImmediatePropagation();
   if(callback.current()===false)history.pushState({...history.state,editor:id},"");
  };
  window.addEventListener("popstate",pop,true);
  return()=>{
   window.removeEventListener("popstate",pop,true);
   // A save may switch modules or replace the editor with the assessment report.
   requestAnimationFrame(()=>{if(history.state?.editor===id)history.back()});
  };
 },[open]);
}
export function EditorScreen({title,subtitle,onClose,children,guard=true,busy=false}:{title:string;subtitle?:string;onClose:()=>boolean|void;children:ReactNode;guard?:boolean;busy?:boolean}){
 const guarded=useRef(guard);guarded.current=guard;
 const dirty=useRef(false),close=useRef(onClose),top=useRef<HTMLElement>(null),[ready,show]=useState(false),waiting=useRef(false);
 close.current=onClose;waiting.current=busy;
 function exit(){
  if(waiting.current)return false;
  if(guarded.current&&dirty.current&&!confirm("Descartar as alterações desta tela?"))return false;
  return close.current()!==false;
 }
 useOverlayBack(true,exit);
 useEffect(()=>{
  const focus=document.activeElement as HTMLElement,scroll=window.scrollY,page=history.state?.tribo?.page;
  show(true);
  const before=(e:BeforeUnloadEvent)=>{if(guarded.current&&dirty.current){e.preventDefault();e.returnValue=""}};
  window.addEventListener("beforeunload",before);
  return()=>{
   window.removeEventListener("beforeunload",before);
   requestAnimationFrame(()=>{if(page===history.state?.tribo?.page&&!document.querySelector(".sc-screen")){focus?.focus({preventScroll:true});window.scrollTo(0,scroll)}});
  };
 },[]);
 useEffect(()=>{
  if(!ready)return;
  const hidden=[...document.body.children].filter((e):e is HTMLElement=>e instanceof HTMLElement&&e!==top.current&&!e.matches("script,style,link")&&!e.inert);
  hidden.forEach(e=>e.inert=true);
  top.current?.focus({preventScroll:true});
  return()=>hidden.forEach(e=>e.inert=false);
 },[ready]);
 return ready?createPortal(<section tabIndex={-1} ref={top} aria-label={title} className="sc-screen" onClickCapture={e=>{if((e.target as HTMLElement).closest(".sc-photo [data-remove]"))dirty.current=true}} onChangeCapture={()=>dirty.current=true} onKeyDown={e=>{if(e.key==="Escape"&&!document.querySelector("dialog[open]")){e.preventDefault();exit()}}}>
 <div className="sc-bar"><button type="button" disabled={busy} onClick={()=>exit()}><ArrowLeft/>Voltar</button><div><h2>{title}</h2>{subtitle&&<small>{subtitle}</small>}</div></div>
 <div className="sc-content">{children}</div>
 </section>,document.body):null;
}
