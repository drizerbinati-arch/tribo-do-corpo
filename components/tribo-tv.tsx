"use client";
import {useEffect,useState} from "react";
import {CalendarClock,Flame,Maximize,MonitorPlay,Radio,Trophy,X} from "lucide-react";
import QRCode from "qrcode";
import {dateText,timeText,type Broadcast} from "@/lib/studio";
import {StudioMap} from "./studio-map";
export function TVBoard({data:d,preview=false}:{data:Broadcast;preview?:boolean}){
 const [time,tick]=useState(d.stamp),[qr,code]=useState("");
 useEffect(()=>{const start=Date.now();tick(d.stamp);const t=setInterval(()=>tick(d.stamp+Date.now()-start),1000);return()=>clearInterval(t)},[d.stamp]);
 useEffect(()=>{let alive=true;code("");if(d.portal)void QRCode.toDataURL(d.portal,{width:230,margin:3,errorCorrectionLevel:"M"}).then(x=>{if(alive)code(x)}).catch(()=>{});return()=>{alive=false}},[d.portal]);
 const turn=Math.floor(time/15000);
 const rooms=d.plan?.rooms||[],room=rooms[turn%rooms.length],available=d.stations.filter(m=>m.status==="Disponível"&&!d.busy.includes(m.id));
 const pages=Math.max(1,Math.ceil(d.stations.length/12)),slice=turn%pages*12,challenge=d.challenges[turn%d.challenges.length];
 return <div className="st-tv">
 <div className="tv-brand"><div className="tv-logo"><MonitorPlay/><span>TRIBO <em>TV</em></span></div><span className="tv-date">{dateText(d.day)}</span><span className="tv-on"><Radio/>{preview?"PRÉVIA":"AO VIVO"}</span><strong>{new Date(time).toLocaleTimeString("pt-BR",{timeZone:"America/Sao_Paulo",hour:"2-digit",minute:"2-digit"})}</strong></div>
 <div className="tv-deck">
 <div className="tv-floor">
  <div className="tv-line"><div><small>APARELHOS</small><h2>{room?.name||"Na academia"}</h2></div><span className="tv-total"><b>{available.length}</b> de {d.stations.length} livres na academia</span></div>
  {room?<StudioMap room={room} busy={d.busy} stations={d.stations}/>:<div className="tv-devices">{d.stations.slice(slice,slice+12).map(m=><div key={m.id}><i className={m.status!=="Disponível"?"off":d.busy.includes(m.id)?"in":""}/>{m.name}</div>)}{!d.stations.length&&<span>Sem aparelhos cadastrados.</span>}</div>}
  <div className="tv-key"><span><i/>Livre</span><span><i className="in"/>Em uso</span><span><i className="off"/>Indisponível</span>{rooms.length>1&&<span>{turn%rooms.length+1} / {rooms.length}</span>}</div>
 </div>
 <div className="tv-stack">
  <div className="tv-block"><h3><CalendarClock/>Próximas aulas</h3>{d.classes.slice(0,3).map((a,i)=><div key={i}><span>{a.name}</span><b>{a.day===d.day?"":dateText(a.day).slice(0,5)+" · "}{timeText(a.start)}</b></div>)}{!d.classes.length&&<p>Consulte a agenda no portal.</p>}</div>
  <div className="tv-block"><h3><Trophy/>Ranking do mês</h3>{d.leaders.slice(0,3).map((m,i)=><div key={i}><em>{i+1}º</em><span>{m.alias}</span><b>{m.points} pts</b></div>)}{!d.leaders.length&&<p>Para participar, autorize seu apelido em Missões.</p>}</div>
  <div className="tv-block tv-promo"><h3><Flame/>{challenge?"Desafio da semana":"Tribo do Corpo"}</h3>{challenge?<><strong>{challenge.title}</strong><p>{challenge.target} dias de {challenge.metric.toLowerCase()} até {dateText(challenge.end).slice(0,5)}</p></>:<p>{d.promo||"Confira suas missões no portal do aluno."}</p>}</div>
 </div>
 </div>
 <div className="tv-footer"><div><small>NA TRIBO</small><strong>{(turn%2&&d.promo?d.promo:d.notice)||d.promo||"Bom treino!"}</strong></div>{qr&&<div className="tv-code"><span>Portal do aluno<br/>Aponte a câmera</span><img src={qr} alt="QR de acesso ao portal do aluno"/></div>}</div>
 </div>
}
export function TVScreen(){
 const [token,setToken]=useState(""),[data,receive]=useState<Broadcast>(),[message,warn]=useState("Preparando a tela…");
 function disconnect(){try{localStorage.removeItem("tribo.screen")}catch{}setToken("");receive(undefined);warn("Solicite à administração um novo link de pareamento.")}
 useEffect(()=>{
  const fragment=location.hash.slice(1);let key=fragment;
  if(fragment)history.replaceState(null,"",location.pathname);
  try{if(!fragment)key=localStorage.getItem("tribo.screen")||""}catch{}
  if(!/^[a-f0-9]{64}$/.test(key)){warn("Abra o link de pareamento gerado pela administração.");return}
  setToken(key);
 },[]);
 useEffect(()=>{
  if(!token)return;let active=true,inFlight=false,last=Date.now();
  let ctrl:AbortController|undefined;
  async function read(){
   if(inFlight)return;inFlight=true;
   ctrl=new AbortController();const timeout=setTimeout(()=>ctrl?.abort(),12000);
   try{
    const res=await fetch("/api/tv",{cache:"no-store",credentials:"omit",headers:{Authorization:"Bearer "+token},signal:ctrl.signal});
    if(!active)return;
    if([401,403].includes(res.status)){disconnect();return}
    if(!res.ok)throw Error();
    const d:Broadcast=await res.json();
    if(active){receive(d);last=Date.now();warn("");try{localStorage.setItem("tribo.screen",token)}catch{}}
   }catch{if(active)warn("Sem atualização. Reconectando…")}finally{clearTimeout(timeout);inFlight=false}
  }
  void read();const t=setInterval(()=>{if(Date.now()-last>=45000){receive(undefined);warn("Conexão interrompida. Tentando novamente…")}void read()},15000);
  return()=>{active=false;clearInterval(t);ctrl?.abort()};
 },[token]);
 return <div className="tv-screen">{data?<TVBoard data={data}/>:<div className="tv-wait"><MonitorPlay/><h1>Tribo TV</h1><p>{message}</p></div>}
 {data&&message&&<div role="alert" className="tv-error">{message}</div>}
 {token&&<div className="tv-controls"><button title="Tela cheia" onClick={()=>{if(document.fullscreenElement)void document.exitFullscreen();else void document.documentElement.requestFullscreen?.().catch(()=>warn("Tela cheia indisponível."))}}><Maximize/></button><button title="Desconectar esta tela" onClick={()=>{if(confirm("Remover o pareamento deste dispositivo?"))disconnect()}}><X/></button></div>}</div>
}
