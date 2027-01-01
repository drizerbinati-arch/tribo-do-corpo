"use client";
import {Apparatus} from "@/components/apparatus";
import {LiveTools} from "./tribo-live";
import {TriboArt,Medal} from "./tribo-art";
import {useEffect,useState} from "react";
import {ArrowRight,ChevronDown,Check,Flame,MapPin,PlayCircle,ShieldCheck,Trophy,Tv,Wallet,Route} from "lucide-react";
import type {Session} from "@/lib/gym";
import {shift} from "@/lib/gym";
import {previousItem,kgText,volume,type Exercise} from "@/lib/training";
import type {Snapshot,Station} from "@/lib/floor-plan";
import {dateText,type Missions} from "@/lib/studio";
import {motionFor} from "@/lib/movement-catalog";
import {IsoMap} from "./iso-map";
import {StudioMap} from "./studio-map";

export function TrainingGuide({first,next,waiting,stations,busy,showMotion,jump,sessions,day,session,own,disabled,preview}:{first?:Exercise;next?:Exercise;waiting:boolean;stations:Station[];busy:string[];showMotion:()=>void;jump:()=>void;sessions:Session[];day:string;session?:Session;own?:string;disabled:boolean;preview?:Snapshot}){
 const [iso,view]=useState(true);
 const [map,setMap]=useState(preview),[open,show]=useState(false);
 useEffect(()=>{
  if(preview||!next?.machineId)return;
  let current=true;
  async function refresh(){if(document.hidden)return;try{const r=await fetch("/api/floor",{cache:"no-store"});const m:Snapshot=r.ok?await r.json():null;if(current)setMap(m?.plan?.shared?m:undefined)}catch{if(current)setMap(undefined)}}
  void refresh();const t=setInterval(refresh,20000);
  return()=>{current=false;clearInterval(t)};
 },[preview,next?.machineId]);
 if(!next){
  if(!session)return null;
  const completed=session.items.filter(i=>i.done),sets=completed.reduce((sum,i)=>sum+i.sets,0);
  const loads=completed.map(volume),known=loads.filter((v):v is number=>v!==null);
  return <section className="st st-summary lv-win"><div className="lv-burst" aria-hidden="true">{Array.from({length:18},(_,i)=><i key={i} style={{left:(i*5.8)+"%",animationDelay:(i%6)*.1+"s"}}/>)}</div><div className="st-row"><span className="st-badge"><Trophy/></span><div><small>TRIBO SMART</small><h3>Treino concluído</h3></div></div>
  <div className="st-numbers"><div><b>{completed.length}</b>Exercícios</div><div><b>{sets}</b>Séries</div><div><b>{known.length?kgText(known.reduce((a,b)=>a+b,0)):"—"}</b>Volume {known.length<loads.length?"parcial":""}</div></div>
  {known.length<loads.length&&<p>O volume soma apenas séries com carga e repetições numéricas.</p>}</section>
 }
 const machine=stations.find(m=>m.id===next.machineId),room=map?.plan?.rooms.find(r=>r.items.some(p=>p.machine===next.machineId));
 const last=previousItem(sessions,next,day),alt=first&&next.id!==first.id,locked=waiting&&!alt;
 const motion=motionFor(next.name,machine?.name,next.movementId);
 const state=machine?(machine.id===own?"Em uso por você":machine.status!=="Disponível"?machine.status:busy.includes(machine.id)?"Em uso":"Livre"):next.machineId?"Sem cadastro":"Peso livre";
 return <section className="st st-guide">
  <div className="st-row">{machine?<Apparatus m={machine}/>:<span className="st-badge"><Route/></span>}<div className="st-grow"><small>TRIBO SMART · {alt?"ALTERNATIVA":"PRÓXIMO EXERCÍCIO"}</small><h3>{next.name}</h3></div><span className={"st-pill "+(locked?"amber":"green")}>{state}</span></div>
  {waiting&&<p className="st-explain">{alt?<>Você pode adiantar este exercício com autorização do professor. <b>{first.name}</b> continua pendente.</>:"Aguarde a liberação do aparelho ou converse com o professor."}</p>}
  {waiting&&first?.machineId&&busy.includes(first.machineId)&&own!==first.machineId&&<LiveTools key={first.machineId} machine={first.machineId} busy/>}
  <div className="st-guide-data"><b>{next.sets} × {next.reps}</b><span>{kgText(next.kg)} previstos</span><span>Descanso de {next.rest}s</span></div>
  {last&&<p>Última carga registrada em {dateText(last.date)} · <b>{kgText(last.item.kg)}</b></p>}
  {!motion&&next.guide&&<p>{next.guide}</p>}
  {(motion||room)&&<div className="st-actions">{motion&&<button onClick={showMotion}><PlayCircle/>Ver movimento</button>}{room&&<button aria-expanded={open} onClick={()=>show(!open)}><MapPin/>{open?"Ocultar mapa":"Ver no mapa"}<ChevronDown/></button>}</div>}
  {room&&open&&<div className="st-guide-map"><div className="lv lv-row lv-views"><button type="button" aria-pressed={iso} onClick={()=>view(true)}>Caminho 3D</button><button type="button" aria-pressed={!iso} onClick={()=>view(false)}>Planta</button></div>{iso?<IsoMap fixed room={room} stations={stations} busy={busy} selected={next.machineId}/>:<StudioMap room={room} stations={stations} busy={busy} selected={next.machineId}/>}<div className="st-row"><b>{machine?.name}</b><span>{room.name}</span></div></div>}
  {(alt||open)&&!locked&&<button className="st-action" disabled={disabled} onClick={jump}>{alt?"Adiantar exercício":"Abrir exercício"}<ArrowRight/></button>}
 </section>
}

export function MissionPanel({data:m,openWallet,consent}:{data:Missions;openWallet:()=>void;consent:(enabled:boolean,alias:string)=>Promise<void>}){
 const [alias,rename]=useState(m.alias),[pending,wait]=useState(false),[message,notify]=useState("");
 async function save(enabled:boolean){if(pending)return;wait(true);notify("");try{await consent(enabled,alias);notify(enabled?"Apelido autorizado para o ranking da TV.":"Autorização retirada.");if(!enabled)rename("")}catch(e){notify((e as Error).message)}finally{wait(false)}}
 const medals=[{label:"Primeiro treino",done:m.days>=1},{label:"Semana em dia",done:m.weekly>=3},{label:"30 dias de treino",done:m.days>=30}];
 return <section className="st st-missions">
  <div className="st-title"><TriboArt scene="mission"/><div><small>MEU PROGRESSO</small><h2>Missões da semana</h2><p>De {dateText(m.week).slice(0,5)} a {dateText(shift(m.week,6)).slice(0,5)}</p></div><button onClick={openWallet}><Wallet/>{m.balance.toLocaleString("pt-BR")} pts<ArrowRight/></button></div>
  <div className="st-mission-grid">
  <div className="st-card"><div className="st-row"><span className="st-badge"><Flame/></span><div><h3>{m.series} {m.series===1?"dia":"dias"} em sequência</h3><p>{m.days} {m.days===1?"dia":"dias"} com treino verificado</p></div></div>
  <div className="st-week">{"STQQSSD".split("").map((letter,i)=>{const d=shift(m.week,i);return <div key={i} className={(m.dates.includes(d)?"won ":"")+(m.day===d?"current":"")} aria-label={dateText(d)+(m.dates.includes(d)?" concluído":"")}><small>{letter}</small><span>{m.dates.includes(d)?<Check/>:Number(d.slice(-2))}</span></div>})}</div>
  {[[m.attended,"Presença confirmada",m.attendancePoints],[m.verified,"Completar a ficha de hoje",m.workoutPoints],[m.weekly>=3,"Treinar em 3 dias da semana",0]].map(([ok,title,pts],i)=><div className="st-goal" key={i}><span className={ok?"won":""}>{ok&&<Check/>}</span><b>{title}</b><small>{i===2?Math.min(3,m.weekly)+" / 3":m.eligible&&pts?String(pts)+" pts":ok?"Feito":"Pendente"}</small></div>)}
  <p>Valem fichas completas com presença confirmada. Siga os dias de descanso da sua ficha.</p>
  <p>{m.eligible?m.earnedToday+(m.earnedToday===1?" ponto creditado":" pontos creditados")+" hoje. A meta semanal rende medalha.":"O programa de pontos está pausado ou ainda não começou."}</p></div>
  <div className="st-card"><h3>Minhas medalhas</h3><div className="st-medals">{medals.map(({done,label},index)=><div key={label} className={done?"earned":""}><Medal index={index} earned={done}/><b>{label}</b><small>{done?"Conquistada":"A conquistar"}</small></div>)}</div>
   <h3>Dias de treino verificados</h3>{[["Mês atual",m.current],["Mês anterior",m.prev]].map(([title,v])=><div className="st-compare" key={title}><span>{title}</span><i><i style={{width:100*Number(v)/Math.max(1,m.current,m.prev)+"%"}}/></i><b>{v}</b></div>)}
   <p>Comparação do mês em andamento com o último mês completo.</p>
  </div></div>
  <div className="st-card"><h3>Recordes pessoais</h3><p>Maior carga registrada em exercícios concluídos, por movimento e aparelho.</p>
   {m.records.length?m.records.map((r,i)=><div key={i} className="st-goal"><Trophy/><div className="st-grow"><b>{r.name}</b><p>{dateText(r.day)}{r.previous>0?" · Anterior "+kgText(r.previous):""}</p></div><b>{kgText(r.kg)}</b></div>):<p>Os recordes aparecerão após seu primeiro treino com carga registrada.</p>}
  </div>
  <div className="st-card"><div className="st-row"><Tv/><h3>Meu apelido na Tribo TV</h3></div>
   <p>Ao autorizar, seu apelido e seus pontos do ranking mensal poderão aparecer nas telas da academia. Você pode retirar a autorização aqui a qualquer momento.</p>
   <div className="st-actions"><input aria-label="Apelido na TV" maxLength={22} placeholder="Escolha um apelido" value={alias} onChange={e=>rename(e.target.value)}/><button disabled={pending||alias.trim().length<2} className="st-action" onClick={()=>save(true)}><ShieldCheck/>{m.consent?"Atualizar apelido":"Autorizar exibição"}</button>{m.consent&&<button disabled={pending} onClick={()=>save(false)}>Retirar autorização</button>}</div><p role="status">{message||(m.consent?"Autorizado · "+m.alias:"Exibição desativada")}</p>
  </div>
 </section>
}
export function StudentMissions({openWallet,refreshRewards}:{openWallet:()=>void;refreshRewards:()=>Promise<void>}){
 const [data,update]=useState<Missions>(),[error,warn]=useState("");
 async function read(){try{const r=await fetch("/api/studio",{cache:"no-store"});if(!r.ok)throw Error();const d=await r.json();if(!d.day||!Array.isArray(d.records))throw Error();update(d);warn("")}catch{warn("Não foi possível consultar suas missões.")}}
 useEffect(()=>{let alive=true;void refreshRewards().finally(()=>{if(alive)void read()});return()=>{alive=false}},[]);
 if(error)return <div className="st st-card">{error} <button onClick={read}>Atualizar</button></div>;
 if(!data)return <div className="st st-card" role="status">Carregando missões…</div>;
 return <MissionPanel data={data} openWallet={openWallet} consent={async(enabled,alias)=>{
  const r=await fetch("/api/studio",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action:"consent",alias:alias.trim(),enabled})});
  if(!r.ok)throw Error((await r.json()).error||"Falha ao salvar.");await read();
 }}/>;
}
