"use client";
import {Apparatus} from "@/components/apparatus";
import {useSyncExternalStore,useEffect,useMemo,useRef,useState,type ReactNode} from "react";
import {Sun,Moon,Monitor,ArrowLeft,ArrowRight,CalendarDays,Check,CircleUserRound,Clock3,Dumbbell,Flame,Maximize,Medal,Megaphone,Minimize,MonitorPlay,Pause,Play,Radio,RefreshCw,ScanLine,Trophy,Unplug,Users,WifiOff,Wrench} from "lucide-react";
import QRCode from "qrcode";
import {dateText,timeText,type Broadcast,type TVTheme} from "@/lib/studio";
import {preset,type Station} from "@/lib/floor-plan";
import {chunks,messages,pagesFor,refreshMs,staleMs,status} from "@/lib/tv";
import {MachineMark} from "./tribo-art";
import {TVMap} from "./tv-map";

const clock=new Intl.DateTimeFormat("pt-BR",{timeZone:"America/Sao_Paulo",hour:"2-digit",minute:"2-digit",hourCycle:"h23"});
const calendar=new Intl.DateTimeFormat("pt-BR",{timeZone:"America/Sao_Paulo",weekday:"long",day:"2-digit",month:"long"});
const colors={free:Check,busy:Users,off:Wrench};
function Status({machine,occupied}:{machine:Station&{waiting?:number};occupied:Set<string>}) {
  const current=status(machine,occupied),Icon=colors[current];
  return <span className={"air-condition "+current}><Icon/>{current==="free"?"Livre":current==="busy"?"Em uso":machine.status}{!!machine.waiting&&<span className="air-queue">{machine.waiting} na fila</span>}</span>
}
function Wordmark(){
 return <div className="air-word"><img src="/tribo-do-corpo.webp" alt="Tribo do Corpo Academia" width="60" height="60"/><span>TRIBO <em>TV</em></span></div>
}
function PortalCode({url}:{url:string}){
 const [qr,code]=useState("");
 useEffect(()=>{
  let alive=true;

  if(url)void QRCode.toDataURL(url,{width:420,margin:4,errorCorrectionLevel:"M"}).then(x=>{if(alive)code(x)}).catch(()=>{});
  return()=>{alive=false};
 },[url]);
 return url&&qr?<div className="air-code"><div><b><ScanLine/>Portal do aluno</b><span>Aponte a câmera</span></div><img src={qr} alt="QR Code do portal do aluno"/></div>:null;
}
function Equipment({d,turn,pages}:{d:Broadcast;turn:number;pages:ReturnType<typeof pagesFor>}){
 const {occupied,free,busy,off}=useMemo(()=>{
  const occupied=new Set(d.busy);
  const counts={free:0,busy:0,off:0};
  for(const m of d.stations) counts[status(m,occupied)]++;
  return {occupied,...counts};
 },[d]);
 const page=turn%pages.length;
 const {room,rows,offset}=pages[page];
 return <section className="air-equipment">
   <div className="air-title">
    <h2><Dumbbell/><span>{room?.name||"Aparelhos"}</span></h2>
    <div><span>{d.stations.length} na academia</span>{pages.length>1&&<span className="air-count">{page+1} / {pages.length}</span>}</div>
   </div>
   <div className="air-numbers" role="group" aria-label="Todos os aparelhos da academia">
    <div className="free"><b>{free}</b><span><Check/>{free===1?"Livre":"Livres"}</span></div>
    <div className="busy"><b>{busy}</b><span><Users/>Em uso</span></div>
    <div className="off"><b>{off}</b><span><Wrench/>{off===1?"Indisponível":"Indisponíveis"}</span></div>
    <div className="air-meter">{d.stations.length>0&&<><i className="free" style={{flex:free}}/><i className="busy" style={{flex:busy}}/><i className="off" style={{flex:off}}/></>}</div>
   </div>
   {rows.length?<div className={"air-zone"+(room?" mapped":"")}>
    {room&&<TVMap room={room} rows={rows} occupied={occupied} offset={offset}/>}
    <div className="air-list" data-count={rows.length}>
    {rows.map((m,i)=><div key={m.id} className="air-device">
     {room?<span className={"air-index "+status(m,occupied)}>{i+offset+1}</span>:<Apparatus m={m}/>}
     <div><b title={m.name}>{m.name}</b><Status machine={m} occupied={occupied}/></div>
    </div>)}
    </div>
   </div>:<div className="air-blank"><Dumbbell/><b>Bom treino!</b><span>Os aparelhos aparecerão aqui assim que forem cadastrados.</span></div>}
 </section>
}
const scheme="(prefers-color-scheme: dark)";
function subscribe(notify:()=>void){
 const watch=window.matchMedia?.(scheme);
 watch?.addEventListener?.("change",notify);
 return ()=>watch?.removeEventListener?.("change",notify);
}
const prefersNight=()=>window.matchMedia?.(scheme)?.matches??true;
function useTVTheme(theme:TVTheme="dark"){
 const dark=useSyncExternalStore(subscribe,prefersNight,()=>true);
 return theme==="auto"?(dark?"dark":"light"):theme;
}
type Display=TVTheme|"academy";
const displayKey="tribo.screen.display";
export function TVBoard({data:d,preview=false,offline=false,actions}:{data:Broadcast;preview?:boolean;offline?:boolean;actions?:ReactNode}){
 const [reading,tick]=useState({stamp:d.stamp,now:d.stamp}),[turn,next]=useState(0),[paused,pause]=useState(false);
 useEffect(()=>{
  const start=Date.now();

  const timer=setInterval(()=>tick({stamp:d.stamp,now:d.stamp+Date.now()-start}),1000);
  return()=>clearInterval(timer);
 },[d.stamp]);
 useEffect(()=>{
  if(paused||offline)return;
  const interval=setInterval(()=>next(n=>n+1),refreshMs);
  return()=>clearInterval(interval);
 },[paused,offline]);
 const time=reading.stamp===d.stamp?reading.now:d.stamp;
 const pages=useMemo(()=>pagesFor(d),[d]);
 const notices=messages(d);
 const classes=chunks(d.classes,d.classes.length===4?2:3),leaders=chunks(d.leaders,d.leaders.length===4?2:3);
 const length=Math.max(1,d.challenges.length);
 const challenge=d.challenges[turn%length],notice=notices[turn%notices.length];
 const hasSlides=Math.max(length,classes.length,leaders.length,notices.length,pages.length)>1;
 function step(dir:number){
  pause(true);
  next(t=>Math.max(0,t+dir));
 }
 const resolved=useTVTheme(d.theme);
 return <div className="air-frame" data-air={resolved}><div className="air">
  <div className="air-head">
   <Wordmark/>
   <span role="status" className={"air-live"+(offline?" late":"")}>{offline?<WifiOff/>:<Radio/>}{preview?"Prévia":offline?"Sem sinal":"Ao vivo"}</span>
   <span className="air-date">{calendar.format(time)}</span><time>{clock.format(time)}</time>
   <div className="air-buttons">
    {hasSlides&&<>
     <button aria-label="Página anterior" title="Página anterior" disabled={!turn} onClick={()=>step(-1)}><ArrowLeft/></button>
     <button aria-label={paused?"Retomar rotação":"Pausar rotação"} title={paused?"Retomar rotação":"Pausar rotação"} onClick={()=>pause(p=>!p)}>{paused?<Play/>:<Pause/>}</button>
     <button aria-label="Próxima página" title="Próxima página" onClick={()=>step(1)}><ArrowRight/></button>
    </>}
    {actions}
   </div>
  </div>
  <div className="air-stage">
   <Equipment d={d} turn={turn} pages={pages}/>
   <div className="air-rail">
    <section className="air-agenda">
     <h2><CalendarDays/>Próximas aulas</h2>
     {classes.length?classes[turn%classes.length].map((a,i)=><div className="air-row" key={i}>
      <b>{timeText(a.start)}</b><span>{a.name}</span><small>{a.day===d.day?"Hoje":dateText(a.day).slice(0,5)}</small>
     </div>):<div className="air-empty"><Clock3/>Consulte os horários no portal.</div>}
    </section>
    <section className="air-rank">
     <h2><Trophy/>Ranking do mês</h2>
     {leaders.length?leaders[turn%leaders.length].map((m,i)=>{
       const rank=turn%leaders.length*leaders[0].length+i+1;
       return <div className="air-row" key={rank}><b data-podium={rank}>{rank<=3&&<Medal/>}{rank}º</b><span>{m.alias}</span><strong>{m.points.toLocaleString("pt-BR")} pts</strong></div>
     }):<div className="air-empty"><CircleUserRound/>Para participar, autorize seu apelido em Missões.</div>}
    </section>
    <section className="air-goal">
     <Flame aria-hidden="true"/>
     <div>{challenge?"Desafio da Tribo":"Tribo do Corpo"}</div>
     <strong>{challenge?.title||"Seu treino, seu ritmo"}</strong>
     <span>{challenge?(challenge.target+" "+(challenge.target===1?"dia":"dias")+" de "+challenge.metric.toLowerCase()+" até "+dateText(challenge.end).slice(0,5)):"Confira suas missões no portal do aluno."}</span>
    </section>
   </div>
  </div>
  <div className="air-foot">
   <div className="air-notice"><Megaphone/><div><span>{offline?"Última atualização às "+clock.format(d.stamp):notice.label}</span><strong>{offline?"Reconectando à academia…":notice.text}</strong></div></div>
   <PortalCode key={d.portal} url={d.portal}/>
  </div>
 </div></div>
}

export function TVScreen(){
 const [token,setToken]=useState(""),[data,receive]=useState<Broadcast>(),[message,warn]=useState("Preparando a tela…");
 const [full,expand]=useState(false),[hint,instruct]=useState(""),retry=useRef(()=>{}),first=useRef(true);
 const session=useRef("");
 const [display,select]=useState<Display>("academy");
 const choice=display==="academy"?data?.theme??"dark":display;
 const resolved=useTVTheme(choice);
 function choose(v:Display){
  select(v);
  try{if(v==="academy")localStorage.removeItem(displayKey);else localStorage.setItem(displayKey,v)}catch{}
 }
 const picker=<label className="air-switch" title="Tema desta TV">
   {choice==="auto"?<Monitor/>:choice==="light"?<Sun/>:<Moon/>}<span>Tema</span>
   <select aria-label="Tema desta TV" value={display} onChange={e=>choose(e.target.value as Display)}>
    <option value="academy">Padrão da academia</option><option value="light">Claro</option>
    <option value="dark">Escuro</option><option value="auto">Automático</option>
   </select></label>;
 function disconnect(){
  session.current="";choose("academy");
  try{localStorage.removeItem("tribo.screen")}catch{}
  setToken("");receive(undefined);warn("Abra um novo link de pareamento da administração.");
 }
 useEffect(()=>{
  if(!first.current)return;
  first.current=false;
  const fragment=location.hash.slice(1);let key=fragment;
  if(fragment)history.replaceState(null,"",location.pathname);
  try{if(!fragment)key=localStorage.getItem("tribo.screen")||""}catch{}
  if(!/^[a-f0-9]{64}$/.test(key)){warn("Na administração, abra Operação → Tribo TV e gere um link. Abra o link privado neste dispositivo.");return}
  try{
   const saved=localStorage.getItem(displayKey);
   if(fragment&&key!==localStorage.getItem("tribo.screen"))choose("academy");
   else if(saved==="light"||saved==="dark"||saved==="auto")select(saved);
  }catch{}
  session.current=key;setToken(key);
 },[]);
 useEffect(()=>{
  const update=()=>expand(!!document.fullscreenElement);
  document.addEventListener("fullscreenchange",update);update();
  return()=>document.removeEventListener("fullscreenchange",update);
 },[]);
 useEffect(()=>{
  if(!token)return;
  let active=true,inFlight=false,last=Date.now(),expire:ReturnType<typeof setTimeout>|undefined;
  const current=()=>active&&session.current===token;
  let ctrl:AbortController|undefined;
  function clearOld(){
   if(!current()||Date.now()-last<staleMs)return;
   receive(undefined);warn("Conexão interrompida. Tentando novamente…");
  }
  async function read(){
   clearOld();
   if(!current()||inFlight)return;
   inFlight=true;
   const request=new AbortController();ctrl=request;
   const timeout=setTimeout(()=>request.abort(),12000);
   try{
    const res=await fetch("/api/tv",{cache:"no-store",credentials:"omit",headers:{Authorization:"Bearer "+token},signal:request.signal});
    if(!current())return;
    if([401,403].includes(res.status)){disconnect();return}
    if(!res.ok)throw Error();
    const d:Broadcast=await res.json();
    if(!Number.isFinite(d.stamp)||![d.stations,d.busy,d.classes,d.challenges,d.leaders].every(Array.isArray))throw Error();
    if(current()){
     receive(d);last=Date.now();warn("");clearTimeout(expire);expire=setTimeout(clearOld,staleMs);
     try{localStorage.setItem("tribo.screen",token)}catch{}
    }
   }catch{if(current())warn("Sem atualização. Reconectando…")}finally{clearTimeout(timeout);inFlight=false}
  }
  const resume=()=>{if(!document.hidden)void read()};
  const lost=()=>{if(current())warn("Sem rede. Verifique a conexão desta tela.")};
  retry.current=read;
  void read();
  const t=setInterval(read,refreshMs);
  window.addEventListener("online",resume);window.addEventListener("offline",lost);
  document.addEventListener("visibilitychange",resume);
  return()=>{
   active=false;clearInterval(t);clearTimeout(expire);ctrl?.abort();
   window.removeEventListener("online",resume);window.removeEventListener("offline",lost);
   document.removeEventListener("visibilitychange",resume);
  };
 },[token]);
 async function fullscreen(){
  try{
   if(document.fullscreenElement)await document.exitFullscreen();
   else await document.documentElement.requestFullscreen();
   instruct("");
  }catch{instruct("Tela cheia indisponível neste navegador.")}
 }
 const actions=token&&<>{picker}
  <button aria-label={full?"Sair da tela cheia":"Tela cheia"} title={full?"Sair da tela cheia":"Tela cheia"} onClick={fullscreen}>{full?<Minimize/>:<Maximize/>}</button>
  <button aria-label="Desconectar esta TV" title="Desconectar esta TV" onClick={()=>{if(confirm("Remover o pareamento deste dispositivo?"))disconnect()}}><Unplug/></button>
 </>;
 return <main className="air-screen" data-air={resolved}>
  {data?<TVBoard data={{...data,theme:choice}} offline={!!message} actions={actions}/>:<div className="air-wait">
   <Wordmark/><div className="air-pair"><MonitorPlay/><h1>{token?"Conectando à academia":"Conecte esta TV"}</h1>
   <p role="status">{message}</p>{!token&&<div className="air-buttons">{picker}</div>}
   {token&&<div className="air-buttons"><button onClick={()=>retry.current()}><RefreshCw/>Tentar novamente</button>{actions}</div>}
   </div></div>}
  {hint&&<button className="air-hint" onClick={()=>instruct("")}>{hint} Fechar</button>}
 </main>
}
