"use client";
import {createContext,useCallback,useContext,useEffect,useRef,useState,type ReactNode} from "react";
import {ArrowRight,BellRing,Check,Hand,Headphones,RefreshCw,Settings2,Users,X} from "lucide-react";
import {blank,type Action,type LiveData,type Ticket} from "@/lib/live";
import {IsoMap} from "./iso-map";
import type {Snapshot} from "@/lib/floor-plan";
import {MachineMark} from "./tribo-art";
import {preset} from "@/lib/floor-plan";

export type Feed={data:LiveData;sending:boolean;error:string;write:(action:Action)=>Promise<boolean>;retry:()=>void};
const Context=createContext<Feed|null>(null);
function useFeed(){
 const [data,set]=useState(blank),[error,warn]=useState(""),[sending,send]=useState(false);
 const lock=useRef(false),number=useRef(0),mounted=useRef(false);
 const pull=useCallback(async()=>{
  const n=++number.current;
  try{
   const r=await fetch("/api/live",{cache:"no-store",signal:AbortSignal.timeout(10000)});
   if(!r.ok)throw Error();
   const body=await r.json();
   if(!Array.isArray(body.requests)||!Array.isArray(body.fits))throw Error();
   if(n===number.current&&mounted.current){set(body);warn("")}
  }catch{
   if(n===number.current&&mounted.current){set(blank);warn("Sem atualização do Tribo Live. Confira sua conexão.")}
  }
 },[]);
 useEffect(()=>{
  mounted.current=true;
  const update=()=>{if(!document.hidden&&!lock.current)void pull()};
  update();const t=setInterval(update,12000);document.addEventListener("visibilitychange",update);
  return()=>{mounted.current=false;clearInterval(t);document.removeEventListener("visibilitychange",update);number.current++}
 },[pull]);
 async function write(action:Action){
  if(lock.current)return false;
  lock.current=true;send(true);number.current++;warn("");
  try{
   const res=await fetch("/api/live",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(action),signal:AbortSignal.timeout(12000)});
   const b=await res.json();
   await pull();
   if(!res.ok||!b.ok){warn(b.error||"Pedido não confirmado. Atualize para verificar.");return false}
   return true;
  }catch{warn("Pedido não confirmado. Atualize antes de repetir.");return false}
  finally{send(false);lock.current=false}
 }
 return {data,error,sending,write,retry:pull};
}
export function LiveProvider({children,enabled}:{children:ReactNode;enabled:boolean}){
 return enabled?<Online>{children}</Online>:children;
}
function Online({children}:{children:ReactNode}){const value=useFeed();return <Context.Provider value={value}>{children}</Context.Provider>}
export const SimulatedLive=Context.Provider;
function Fault({feed}:{feed:Feed}){
 return feed.error?<div className="lv-fault" role="alert">{feed.error}<button onClick={feed.retry} aria-label="Atualizar Tribo Live" type="button"><RefreshCw size={16}/></button></div>:null
}
function status(t:Ticket){
 if(t.state==="free")return "Aparelho liberado. Confira antes de iniciar.";
 if(t.state==="ended")return "O uso terminou e outra pessoa já iniciou.";
 if(t.state==="blocked")return "Indisponível para treino.";
 if(t.kind==="help")return t.state==="taken"?"A equipe assumiu seu chamado.":t.state==="done"?"Chamado encerrado.":"Professor chamado. Aguardando a equipe.";
 if(t.incoming)return t.state==="accepted"?"Revezamento combinado. Finalize seu uso antes da troca.":"Um aluno quer revezar com você.";
 if(t.state==="accepted")return "Revezamento aceito. Aguarde a liberação.";
 if(t.state==="declined")return "Sem revezamento. Vamos avisar quando liberar.";
 return t.kind==="share"?"Revezamento solicitado. Aguardando resposta.":"Aviso ativo. Aguarde a liberação.";
}
function Notice({t,feed,open}:{t:Ticket;feed:Feed;open?:(machine:string)=>void}){
 const {sending,write}=feed;
 return <div className={"lv-ticket "+(t.state==="free"?"lv-free":"")}>
  {t.kind==="help"?<Hand/>:t.kind==="share"?<Users/>:<BellRing/>}
  <div><b>{t.name}</b><p>{status(t)}</p>
   {t.incoming&&t.state==="pending"&&<div className="lv-row">
    <button type="button" disabled={sending} onClick={()=>void write({action:"decline",id:t.id})}>Agora não</button>
    <button type="button" className="lv-accent" disabled={sending} onClick={()=>void write({action:"accept",id:t.id})}>Aceitar</button>
   </div>}
   {open&&t.state==="free"&&<button type="button" onClick={()=>open(t.machine)}>Ver aparelho <ArrowRight size={14}/></button>}
  </div>
  {!t.incoming&&<button type="button" aria-label={"Encerrar aviso de "+t.name} title="Encerrar aviso" disabled={sending} onClick={()=>void write({action:"dismiss",id:t.id})}><X size={17}/></button>}
 </div>
}
export function LiveNotices({open}:{open?:(id:string)=>void}){
 const f=useContext(Context);
 if(!f||(!f.error&&!f.data.requests.length))return null;
 return <section className="lv lv-feed" aria-live="polite"><Fault feed={f}/>{f.data.requests.map(t=><Notice key={t.id} t={t} open={open} feed={f}/>)}</section>
}
export function LiveTools({machine,active=false,busy=false,focus=false}:{machine?:string;active?:boolean;busy?:boolean;focus?:boolean}){
 const f=useContext(Context),[editing,edit]=useState(false),[saved,show]=useState(false);
 if(!machine||!f)return null;
 const fit=f.data.fits.find(x=>x.machine===machine);
 const t=f.data.requests.find(x=>!x.incoming&&x.machine===machine);
 const {write,sending}=f;
 const waiting=busy&&!active;
 return <div className="lv lv-tools">
  {!focus&&f.error&&<Fault feed={f}/>}{focus&&<><Fault feed={f}/>{f.data.requests.filter(x=>x.machine===machine).map(x=><Notice key={x.id} t={x} feed={f}/>)}</>}
  {!focus&&active&&t?.kind==="help"&&<small role="status">{status(t)}</small>}
  {!focus&&waiting&&t&&<small role="status">{status(t)}</small>}
  <div className="lv-row">
   {active&&(!t||t.kind!=="help"||t.state==="done")&&<button type="button" className="lv-call" disabled={sending} onClick={()=>void write({action:"help",machine})}><Hand size={17}/>Chamar professor</button>}
   {waiting&&!t&&<button type="button" disabled={sending} onClick={()=>void write({action:"watch",machine})}><BellRing size={16}/>Avisar quando livre</button>}
   {waiting&&(!t||t.kind==="watch")&&<button type="button" disabled={sending} onClick={()=>void write({action:"share",machine})}><Users size={16}/>Pedir revezamento</button>}
   {!waiting&&<button type="button" aria-expanded={editing} onClick={()=>{edit(!editing);show(false)}}><Settings2 size={17}/>{editing?"Fechar ajustes":"Minha regulagem"}</button>}
  </div>
  {waiting&&<small>Avisos por 30 min com o portal aberto. Sem reserva de lugar.</small>}
  {!editing&&fit&&<small>{[fit.seat&&"Banco "+fit.seat,fit.backrest&&"Encosto "+fit.backrest,fit.height&&"Altura "+fit.height].filter(Boolean).join("  ·  ")}</small>}
  {saved&&<small role="status">Regulagem atualizada.</small>}
  {editing&&!waiting&&<form key={machine} onSubmit={async e=>{
    e.preventDefault();const form=new FormData(e.currentTarget),v=(k:string)=>String(form.get(k)||"");
    if(await write({action:"fit",machine,settings:{seat:v("seat"),backrest:v("backrest"),height:v("height")}})){edit(false);show(true)}
   }}>
   <div className="lv-inputs">{([["seat","Banco"],["backrest","Encosto"],["height","Altura"]] as const).map(([key,label])=><label key={key}>{label}<input name={key} defaultValue={fit?.[key]||""} maxLength={32} placeholder="Posição"/></label>)}</div>
   <small>Guarde suas posições neste aparelho. Apague os três campos e salve para limpar.</small>
   <button type="submit" disabled={sending} className="lv-accent"><Check size={17}/>Salvar regulagem</button>
  </form>}
 </div>
}
export function StaffLive({admin,home}:{admin:boolean;home:boolean}){
 const feed=useFeed();
 return <StaffFeed feed={feed} admin={admin} home={home}/>
}
function Locate({machine,snapshot}:{machine:string;snapshot?:Snapshot}){
 const [data,receive]=useState(snapshot),[failed,fail]=useState(false);
 useEffect(()=>{
  if(snapshot){receive(snapshot);return}
  const control=new AbortController();
  fetch("/api/floor",{cache:"no-store",signal:control.signal}).then(r=>{if(!r.ok)throw Error();return r.json()}).then(receive).catch(()=>{if(!control.signal.aborted)fail(true)});
  return()=>control.abort();
 },[snapshot]);
 const room=data?.plan?.rooms.find(r=>r.items.some(p=>p.machine===machine));
 if(!data||!room)return <small role="status">{failed?"Confira a localização no salão.":data?"O aparelho ainda não está na planta.":"Buscando na planta…"}</small>;
 return <div className="lv-locator"><b>{room.name}</b><IsoMap fixed room={room} stations={data.stations??[]} busy={data.occupied} selected={machine}/></div>
}
export function StaffFeed({feed,admin,home,snapshot}:{feed:Feed;admin:boolean;home:boolean;snapshot?:Snapshot}){
 const [target,locate]=useState("");
 const {data:{requests},sending,write}=feed;
 if(!requests.length&&!home&&!feed.error)return null;
 return <aside className="lv lv-staff" aria-label="Atendimento no salão">
  <div className="lv-row"><Headphones size={18}/><b>Tribo Live</b><span role="status">{requests.length?(requests.length===1?"1 chamado no salão":requests.length+" chamados no salão"):feed.error?"Conexão indisponível":"Nenhum chamado no salão"}</span><button type="button" aria-label="Atualizar chamados" onClick={feed.retry}><RefreshCw size={15}/></button></div>
  <Fault feed={feed}/>
  {requests.map(t=><div key={t.id}><div className="lv-ticket">
   <MachineMark shape={preset({id:t.machine,name:t.name,area:t.area,status:"Disponível"})[0]}/>
   <div><strong>{t.student} · {t.name}</strong><p>{t.area} · {new Date(t.created).toLocaleTimeString("pt-BR",{hour:"2-digit",minute:"2-digit"})} · {t.state==="pending"?"Aguardando":t.mine?"Com você":"Com a equipe"}</p><button className="lv-locate" type="button" aria-expanded={target===t.id} onClick={()=>locate(target===t.id?"":t.id)}>{target===t.id?"Ocultar planta":"Localizar no mapa"}</button></div>
   {(t.state==="pending"||t.mine||admin)&&<button type="button" disabled={sending} className="lv-accent" onClick={()=>void write({action:t.state==="pending"?"take":"done",id:t.id})}>{t.state==="pending"?"Atender":"Concluir"}</button>}
  </div>{target===t.id&&<Locate snapshot={snapshot} machine={t.machine}/>}</div>)}
 </aside>
}
