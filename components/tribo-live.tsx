"use client";
import {rangeLabel,settingText,validSetting,type Specs} from "@/lib/gym";
import {createContext,useCallback,useContext,useEffect,useRef,useState,type ReactNode} from "react";
import {ListOrdered,ArrowRight,BellRing,Check,Hand,Headphones,RefreshCw,Settings2,Users,X} from "lucide-react";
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
  update();const t=setInterval(update,12000);document.addEventListener("visibilitychange",update);window.addEventListener("online",update);
  return()=>{mounted.current=false;clearInterval(t);document.removeEventListener("visibilitychange",update);window.removeEventListener("online",update)}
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
// O relógio mostra o intervalo restante calculado no servidor, sem gravar
// nada no dispositivo. Ao trocar de aba o feed consulta novamente a API.
function CallTime({seconds}:{seconds:number}){
 const [elapsed,setElapsed]=useState(0);
 useEffect(()=>{
  const started=Date.now();
  const id=setInterval(()=>setElapsed(Math.floor((Date.now()-started)/1000)),1000);
  return()=>clearInterval(id);
 },[]);
 const left=Math.max(0,seconds-elapsed);
 return <span aria-live="off" className="line-time">{left?Math.floor(left/60)+":"+String(left%60).padStart(2,"0"):"Conferindo…"}</span>
}
function MyLine({feed,open,compact=false}:{feed:Feed;open?:(machine:string)=>void;compact?:boolean}){
 const line=feed.data.lines?.find(x=>x.mine),mine=line?.mine;
 if(!line||!mine||compact&&!mine.called)return null;
 const calling=mine.called;
 const description=calling?"Sua vez":mine.position===1?"Você é o próximo":mine.position+"º na fila";
 return <div className={"line-card"+(calling?" line-called":"")+(compact?" line-compact":"")}>
  <div className="line-sign" aria-hidden="true">{calling?<BellRing size={23}/>:mine.position+"º"}</div>
  <div className="line-info">
   <strong role="status">{description} · {line.name}</strong>
   {calling?<p>Chamada por <CallTime seconds={mine.seconds} key={mine.seconds}/>. {open?"Confirme a disponibilidade no local.":compact?"Conclua a série com segurança.":"Finalize o uso atual antes de trocar."}</p>:
    <p>{line.total===1?"Só você na fila":line.total+" pessoas na fila"} · Até {Math.max(1,Math.ceil(mine.seconds/60))} min restantes.</p>}
   {!compact&&<small>Chamada pelo portal aberto. Sem reserva do aparelho.</small>}
  </div>
  {!compact&&<div className="line-actions">
   {calling&&open&&<button type="button" className="lv-accent" onClick={()=>open(line.machine)}>Ver aparelho <ArrowRight size={16}/></button>}
   <button type="button" disabled={feed.sending} onClick={()=>void feed.write({action:"leave",ticket:mine.ticket})}>Sair da fila</button>
  </div>}
 </div>
}
export function LineDuringSet(){
 const feed=useContext(Context);
 return feed?.data.lines?.some(l=>l.mine?.called)?<div className="lv" aria-live="polite"><MyLine feed={feed} compact/></div>:null;
}
function JoinLine({feed,machine}:{feed:Feed;machine:string}){
 if(!feed.data.lines||feed.error)return null;
 const line=feed.data.lines.find(x=>x.machine===machine);
 const other=feed.data.lines.find(x=>x.mine);
 if(other)return other.machine===machine?null:<small>Você está na fila de {other.name}. É possível aguardar em uma fila por vez.</small>;
 const amount=line?.total??0;
 return <div className="line-join">
  <div><strong><ListOrdered size={18}/>{amount===0?"Fila livre":amount===1?"1 pessoa na fila":amount+" pessoas na fila"}</strong>
  <small>Até 30 min na fila e 2 min por chamada. Sem reserva.</small></div>
  <button type="button" className="lv-accent" disabled={feed.sending} onClick={()=>void feed.write({action:"join",machine})}>Entrar na fila</button>
 </div>
}
function LineReport({feed}:{feed:Feed}){
 const lines=feed.data.lines;
 if(!lines?.length)return null;
 return <section className="line-report">
  <strong><ListOrdered size={18}/> Filas de aparelhos</strong>
  <div>{lines.map(line=><div key={line.machine}>
   <div className="line-sign">{line.total}</div>
   <div><b>{line.name}</b><small>{line.total===1?"1 pessoa":line.total+" pessoas"} · {line.minutes?"Maior espera de "+line.minutes+" min":"Espera inferior a 1 min"}</small></div>
  </div>)}</div>
 </section>
}
export function LiveNotices({open}:{open?:(id:string)=>void}){
 const f=useContext(Context);
 if(!f||(!f.error&&!f.data.requests.length&&!f.data.lines?.some(l=>l.mine)))return null;
 return <section className="lv lv-feed" aria-live="polite"><Fault feed={f}/><MyLine feed={f} open={open}/>{f.data.requests.map(t=><Notice key={t.id} t={t} open={open} feed={f}/>)}</section>
}
export function LiveTools({machine,spec,active=false,busy=false,focus=false}:{spec?:Specs;machine?:string;active?:boolean;busy?:boolean;focus?:boolean}){
 const f=useContext(Context),[editing,edit]=useState(false),[saved,show]=useState(false);
 if(!machine||!f)return null;
 const fit=f.data.fits.find(x=>x.machine===machine);
 const positions=fit?.positions??[];
 const available=spec?.adjust??[];
 const old=!!(fit?.seat||fit?.backrest||fit?.height);
 const obsolete=positions.some(x=>!validSetting(x,spec));
 const t=f.data.requests.find(x=>!x.incoming&&x.machine===machine);
 const {write,sending}=f;
 const waiting=busy&&!active;
 const line=f.data.lines?.find(x=>x.machine===machine);
 return <div className="lv lv-tools">
  {!focus&&f.error&&<Fault feed={f}/>}{focus&&<><Fault feed={f}/>{f.data.requests.filter(x=>x.machine===machine).map(x=><Notice key={x.id} t={x} feed={f}/>)}</>}
  {!focus&&active&&t?.kind==="help"&&<small role="status">{status(t)}</small>}
  {active&&line&&<small role="status">{line.total===1?"Uma pessoa aguarda":line.total+" pessoas aguardam"} este aparelho. Libere ao concluir.</small>}
  {waiting&&<JoinLine feed={f} machine={machine}/>}
  {!focus&&waiting&&t&&<small role="status">{status(t)}</small>}
  <div className="lv-row">
   {active&&(!t||t.kind!=="help"||t.state==="done")&&<button type="button" className="lv-call" disabled={sending} onClick={()=>void write({action:"help",machine})}><Hand size={17}/>Chamar professor</button>}
   {waiting&&!t&&!line?.mine&&<button type="button" disabled={sending} onClick={()=>void write({action:"watch",machine})}><BellRing size={16}/>Avisar quando livre</button>}
   {waiting&&(!t||t.kind==="watch")&&<button type="button" disabled={sending} onClick={()=>void write({action:"share",machine})}><Users size={16}/>Pedir revezamento</button>}
   {!waiting&&<button type="button" aria-expanded={editing} onClick={()=>{edit(!editing);show(false)}}><Settings2 size={17}/>{editing?"Fechar ajustes":"Minha regulagem"}</button>}
  </div>
  {waiting&&!line?.mine&&<small>Avisos por 30 min com o portal aberto. Sem reserva de lugar.</small>}
  {!editing&&obsolete&&<small role="alert">A escala mudou. Revise sua regulagem pessoal.</small>}
  {!editing&&!!positions.length&&!obsolete&&<small>Minha regulagem · {positions.map(settingText).join(" · ")}</small>}
  {!editing&&fit&&old&&<small>Minhas anotações · {[fit.seat&&"Banco "+fit.seat,fit.backrest&&"Encosto "+fit.backrest,fit.height&&"Altura "+fit.height].filter(Boolean).join("  ·  ")}</small>}
  {saved&&<small role="status">Regulagem atualizada.</small>}
  {editing&&!waiting&&<form key={machine} onSubmit={async e=>{
    e.preventDefault();const form=new FormData(e.currentTarget),v=(k:string)=>String(form.get(k)||"");
    const positions=available.flatMap((a,i)=>v("pos"+i)===""?[]:[{part:a.part,unit:a.unit,value:Number(v("pos"+i))}]);
    if(await write({action:"fit",machine,settings:{positions,seat:v("seat"),backrest:v("backrest"),height:v("height")}})){edit(false);show(true)}
   }}>
   {!!available.length&&<div className="mc mc-plan"><div className="mc-grid mc-two">{available.map((a,i)=>
     <label key={a.part}>{a.part} · {a.unit}<input type="number" name={"pos"+i} inputMode="decimal" step={a.step??(a.unit==="posição"?1:.01)} min={a.min} max={a.max} placeholder="—" defaultValue={positions.find(x=>x.part===a.part&&validSetting(x,spec))?.value??""}/><small>{rangeLabel(a,a.unit)}</small></label>)}</div></div>}
   {obsolete&&<small>Ao salvar, os ajustes incompatíveis serão removidos.</small>}
   {old&&<small>Anotações anteriores</small>}
   {(!available.length||old)&&<div className="lv-inputs">{([["seat","Banco"],["backrest","Encosto"],["height","Altura"]] as const).map(([key,label])=><label key={key}>{label}<input name={key} defaultValue={fit?.[key]||""} maxLength={32} placeholder="Posição"/></label>)}</div>}
   <small>Uso pessoal. A ficha do professor permanece igual. Deixe os campos vazios e salve para limpar.</small>
   <button type="submit" disabled={sending} className="lv-accent"><Check size={17}/>Salvar regulagem</button>
  </form>}
 </div>
}
export function StaffLive({admin,home}:{admin:boolean;home:boolean}){
 const feed=useFeed();
 return <StaffFeed feed={feed} admin={admin} home={home}/>
}
function Locate({machine,snapshot}:{machine:string;snapshot?:Snapshot}){
 const [loaded,receive]=useState<Snapshot>(),[failed,fail]=useState(false);
 const data=snapshot??loaded;
 useEffect(()=>{
  if(snapshot)return;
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
 if(!requests.length&&!home&&!feed.error&&!feed.data.lines?.length)return null;
 return <aside className="lv lv-staff" aria-label="Atendimento no salão">
  <div className="lv-row"><Headphones size={18}/><b>Tribo Live</b><span role="status">{requests.length?(requests.length===1?"1 chamado no salão":requests.length+" chamados no salão"):feed.error?"Conexão indisponível":"Nenhum chamado no salão"}</span><button type="button" aria-label="Atualizar chamados" onClick={feed.retry}><RefreshCw size={15}/></button></div>
  <Fault feed={feed}/>
  {home?<LineReport feed={feed}/>:!!feed.data.lines?.length&&<details><summary>Filas de aparelhos ({feed.data.lines.length})</summary><LineReport feed={feed}/></details>}
  {requests.map(t=><div key={t.id}><div className="lv-ticket">
   <MachineMark shape={preset({id:t.machine,name:t.name,area:t.area,status:"Disponível"})[0]}/>
   <div><strong>{t.student} · {t.name}</strong><p>{t.area} · {new Date(t.created).toLocaleTimeString("pt-BR",{hour:"2-digit",minute:"2-digit"})} · {t.state==="pending"?"Aguardando":t.mine?"Com você":"Com a equipe"}</p><button className="lv-locate" type="button" aria-expanded={target===t.id} onClick={()=>locate(target===t.id?"":t.id)}>{target===t.id?"Ocultar planta":"Localizar no mapa"}</button></div>
   {(t.state==="pending"||t.mine||admin)&&<button type="button" disabled={sending} className="lv-accent" onClick={()=>void write({action:t.state==="pending"?"take":"done",id:t.id})}>{t.state==="pending"?"Atender":"Concluir"}</button>}
  </div>{target===t.id&&<Locate snapshot={snapshot} machine={t.machine}/>}</div>)}
 </aside>
}
