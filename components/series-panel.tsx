"use client";
import {StudentSettings,LoadSteps} from "./machine-settings";
import type {Specs} from "../lib/gym";
import {useEffect,useRef,useState,type FormEvent} from "react";
import {LiveTools,LineDuringSet} from "./tribo-live";
import {Maximize2,Minimize2,ArrowRight,Check,ChevronRight,Clock3,History,MessageSquareText,Pencil,Play,ShieldCheck,Volume2,VolumeX,X} from "lucide-react";
import {onScale,levels,prettyDate,type Feedback,type IllustrationProfile,type Plan,type Session,type Round} from "../lib/gym";
import {describe,kgText,previousItem,type Exercise,type SaveSeries,type SeriesChange} from "../lib/training";
import {ExerciseThumbnail,MotionDialog,motionFor} from "./workout-motion";
import type {RestTimer} from "./student-workout";

export type Sounds={enabled:boolean;toggle:()=>void};
export function useRestSignal(rest:RestTimer|null,clock:number):Sounds{
 const [enabled,set]=useState(false);
 const audio=useRef<AudioContext|null>(null),played=useRef<number>(0);
 useEffect(()=>()=>{void audio.current?.close().catch(()=>{})},[]);
 function toggle(){
   if(!enabled){
     try{
       audio.current??=new AudioContext();
       void audio.current.resume().catch(()=>{});
     }catch{ /* A contagem visual continua sem Web Audio. */ }
     played.current=rest&&rest.end<=clock?rest.end:0;
   }
   set(!enabled);
 }
 useEffect(()=>{
   if(!rest||!enabled||clock<rest.end||played.current===rest.end)return;
   played.current=rest.end;
   if(clock-rest.end>4000||document.hidden)return;
   try{navigator.vibrate?.([120,60,120])}catch{}
   const ctx=audio.current;
   if(!ctx||ctx.state!=="running")return;
   const o=ctx.createOscillator(),gain=ctx.createGain(),t=ctx.currentTime;
   o.frequency.value=740;
   gain.gain.setValueAtTime(.001,t);gain.gain.exponentialRampToValueAtTime(.13,t+.02);
   gain.gain.exponentialRampToValueAtTime(.001,t+.32);
   o.connect(gain);gain.connect(ctx.destination);o.start(t);o.stop(t+.33);
 },[clock,enabled,rest]);
 return {enabled,toggle};
}
export type PanelControls={
 saveSeries:SaveSeries;busy:boolean;rest:RestTimer|null;clock:number;startRest:(label:string,seconds:number)=>void;
 stopRest:()=>void;sounds:Sounds;error?:string;syncMessage?:string;
};
type Props=PanelControls&{
 plan:Plan;exercise:Exercise;sessions:Session[];day:string;profile:IllustrationProfile;station?:string;spec?:Specs;
 usageId?:string;remaining?:number;onFinished?:()=>void;onClose?:()=>void;
};

function EntryForm({index,initial,editing,busy,commit,cancel,scale}:{scale?:Specs["load"];index:number;initial:Round;editing:boolean;busy:boolean;commit:(entry:Round)=>void;cancel:()=>void}){
 const [kg,setKg]=useState(String(initial.kg).replace(".",",")),[reps,setReps]=useState(initial.reps),[warning,setWarning]=useState("");
 function submit(ev:FormEvent){
   ev.preventDefault();
   const n=Number(kg.replace(",","."));
   if(!/^\d{1,4}([.,]\d{1,2})?$/.test(kg.trim())||!Number.isFinite(n)||n<0||n>2000){setWarning("Use uma carga entre 0 e 2.000 kg.");return}
   if(!reps.trim()||/^(?:0+|[-−].*)$/.test(reps.trim())){setWarning("Informe as repetições ou o tempo realizado.");return}
   setWarning("");commit({kg:n,reps:reps.trim()});
 }
 return <form className="td-entry" onSubmit={submit}>
   <div><label>Carga (kg)<input inputMode="decimal" required maxLength={7} value={kg} onFocus={e=>e.target.select()} onChange={e=>setKg(e.target.value)}/></label>
   <label>Repetições ou tempo<input required inputMode={/^\d*$/.test(initial.reps)?"numeric":"text"} maxLength={90} value={reps} onFocus={e=>e.target.select()} onChange={e=>setReps(e.target.value)}/></label></div>
   {scale&&<LoadSteps scale={scale} x={kg} change={v=>{setKg(v);setWarning("")}}/>}
   {warning&&<p role="alert" className="td-warn">{warning}</p>}
   <button type="submit" disabled={busy} className="td-primary"><Check size={19}/>{busy?"Salvando…":editing?"Salvar correção":"Concluir série "+(index+1)}</button>
   {editing&&<button type="button" className="td-text" onClick={cancel}>Cancelar edição</button>}
 </form>;
}
export function SeriesPanel(props:Props){
 const {plan,exercise:e,sessions,day,station,profile,usageId,remaining=0,busy,clock,rest,startRest,stopRest,sounds,saveSeries,onClose}=props;
 const item=sessions.find(s=>s.planId===plan.id&&s.date===day)?.items.find(i=>i.id===e.id);
 const log=item?.rounds??[],count=log.length,done=!!item?.done,full=count>=e.sets;
 const prev=previousItem(sessions,e,day);
 const [showMotion,animate]=useState(false),[edit,choose]=useState<number|null>(null);
 const [rating,rate]=useState<Feedback["level"]|undefined>(item?.feedback?.level),[note,write]=useState(item?.feedback?.note||"");
 const [review,expand]=useState(false),[issue,warn]=useState(false),[saved,receipt]=useState("");
 const hasFeedback=item?.feedback;
 const pendingPain=hasFeedback?.level===levels[5]&&!hasFeedback.readAt;
 const changed=!pendingPain&&!!rating&&(rating!==hasFeedback?.level||note.trim()!==hasFeedback?.note);
 const report=rating?{level:rating,note:note.trim()}:undefined;
 const feedbackVisible=done||full||review||pendingPain;
 const ownRest=rest?.label===e.name?rest:null;
 const left=ownRest?Math.min(ownRest.seconds,Math.max(0,Math.ceil((ownRest.end-clock)/1000))):0;
 const pos=edit??count,previous=prev?.item.rounds?.[pos];
 const prior=previous??(prev&&!prev.item.rounds?{kg:prev.item.kg,reps:/^\d+$/.test(prev.item.reps)?prev.item.reps:e.reps}:undefined);
 const previousLoad=prior??log.at(-1);
 const initial=log[pos]??(previousLoad&&(!props.spec?.load||onScale(previousLoad.kg,props.spec.load))?previousLoad:{kg:e.kg,reps:e.reps});
 async function send(change:SeriesChange){
   if(busy)return;
   warn(false);receipt("");
   const ok=await saveSeries(plan,e,change,usageId);
   if(!ok){warn(true);return}
   if(change.op==="set"){
     if(edit===null&&pos+1<e.sets&&e.rest>0)startRest(e.name,e.rest);
     else if(edit===null&&ownRest)stopRest();
     choose(null);receipt("Série "+(pos+1)+" salva.");
   }
   if(change.op==="finish"){
     if(ownRest)stopRest();receipt("Exercício concluído.");(props.onFinished??onClose)?.();
   }
   if(change.op==="feedback"){if(change.feedback.level===levels[5]&&ownRest)stopRest();receipt("Relato disponível para a equipe.");expand(false)}
   if(change.op==="reopen"){choose(null);expand(false);receipt("Exercício reaberto.")}
 }
 const demo=motionFor(e.name,station,e.movementId);
 const [focus,zoom]=useState(true),shell=useRef<HTMLDialogElement>(null);
 useEffect(()=>{
   const el=shell.current;
   if(!el)return;
   if(focus){el.close();el.showModal();el.scrollTop=0}
   else if(!el.open||el.matches(":modal")){el.close();el.show()}
   return()=>{el.close()}
 },[focus]);
 useEffect(()=>{
  if(!focus)return;
  const old=document.body.style.overflow;document.body.style.overflow="hidden";
  return()=>{document.body.style.overflow=old}
 },[focus]);
 const panel=<section onKeyDown={event=>{if(focus&&event.key==="Escape"&&onClose&&!event.defaultPrevented&&!(event.target as HTMLElement).closest(".kin-dialog")){event.preventDefault();zoom(false)}}} className={"td-series"+(focus?" lv-focus":"")}>
   <div className="lv-mode"><span><i/>TRIBO LIVE</span><button type="button" onClick={()=>zoom(!focus)} aria-pressed={focus}>{focus?<Minimize2 size={15}/>:<Maximize2 size={15}/>}{focus?"Sair do foco":"Tela cheia"}</button></div>
   {props.syncMessage&&<p className="pwa-sync" role="status">{props.syncMessage}</p>}
   <header className="td-cover">
     <div className="td-copy">
       <small>{station||plan.name}</small><h2>{e.name}</h2>
       <p>{e.sets} × {e.reps} · {kgText(e.kg)} · {e.rest}s</p>
       {demo&&<button className="td-text" type="button" onClick={()=>animate(true)}><Play size={13} fill="currentColor"/> Ver movimento</button>}
     </div>
     {demo&&<ExerciseThumbnail name={e.name} movementId={e.movementId} station={station} profile={profile} onClick={()=>animate(true)}/>}
     {onClose&&<button className="td-dismiss" type="button" aria-label="Fechar séries" onClick={onClose}><X size={19}/></button>}
   </header>
   {(focus||onClose)&&<LineDuringSet/>}
   {e.machineId&&<LiveTools spec={props.spec} key={e.machineId} machine={e.machineId} active={!!usageId} focus={focus||!!onClose}/>}
   <StudentSettings spec={props.spec} settings={e.settings} kg={e.kg}/>
   {e.guide&&<p className="td-guide">{e.guide}</p>}
   {demo&&showMotion&&<MotionDialog name={e.name} movementId={e.movementId} station={station} profile={profile} guide={e.guide} onClose={()=>animate(false)}/>}
   <div className="td-space">
     <div className="td-between"><strong>{done?"Exercício concluído":full?"Séries registradas":"Série "+(pos+1)+" de "+e.sets}</strong>
       <button className="td-sound" type="button" aria-pressed={sounds.enabled} onClick={sounds.toggle} title="Som e vibração no fim do descanso, em dispositivos compatíveis">{sounds.enabled?<Volume2 size={16}/>:<VolumeX size={16}/>} Aviso {sounds.enabled?"ativo":"desligado"}</button>
     </div>
     {prev&&count>0&&typeof log[count-1]?.kg==="number"&&<div className="jr-compare"><span>Última série · {kgText(log[count-1].kg)}</span>{(()=>{const prior=prev.item.rounds?.[count-1]?.kg??(!prev.item.rounds&&prev.item.sets>=count?prev.item.kg:undefined);if(prior==null)return null;const delta=log[count-1].kg-prior;return <b>{delta===0?"Mesma carga":(delta>0?"+":"")+kgText(delta)} vs. série {count} anterior</b>})()}</div>}
   <div className="td-bars" aria-label={count+" séries salvas"}>{Array.from({length:e.sets},(_,i)=><i key={i} className={i<count?"stored":i===pos?"now":""}/>)}</div>
     {ownRest&&!done&&<div className="td-rest"><div className="lv-ring"><svg viewBox="0 0 70 70" aria-hidden="true"><circle cx="35" cy="35" r="30"/><circle cx="35" cy="35" r="30" pathLength="100" strokeDasharray="100" strokeDashoffset={100-100*left/Math.max(1,ownRest.seconds)}/></svg>{left?<Clock3 size={20}/>:<Check size={21}/>}</div><span>{left?"Descanso":"Descanso concluído"}</span><strong>{Math.floor(left/60)}:{String(left%60).padStart(2,"0")}</strong><button type="button" onClick={stopRest}>{left?"Pular":"Fechar"}</button></div>}
     {prev&&<div className="td-prev"><History size={15}/>Última sessão · {prettyDate(prev.date)} {prior&&!full&&<b>{kgText(prior.kg)} × {prior.reps}</b>}</div>}
     {count>0&&<div className="td-log">
      {log.map((r,i)=><button type="button" key={i} disabled={done||busy} onClick={()=>choose(i)} aria-label={"Série "+(i+1)+" · "+kgText(r.kg)+" · "+r.reps+(done?"":" · editar")}>
         <span><Check size={15}/> Série {i+1}</span><b>{kgText(r.kg)}</b><span>{r.reps}</span>{!done&&<Pencil size={14}/>}
      </button>)}</div>}
     {done&&!count&&item&&<p>{describe(item)}</p>}
     {!done&&(!full||edit!==null)&&<EntryForm scale={props.spec?.load} key={pos+"-"+(edit!==null)} index={pos} initial={initial} busy={busy} editing={edit!==null} cancel={()=>choose(null)} commit={entry=>void send({op:"set",index:pos,entry})}/>}
     {saved&&<span role="status" className="td-success"><ShieldCheck size={15}/>{saved}</span>}
     {hasFeedback&&<div className="td-prev"><MessageSquareText size={16}/>{hasFeedback.level} · {hasFeedback.readAt?"Visto pela equipe":"Relato enviado"}</div>}
     {!feedbackVisible&&<button type="button" className="td-text td-report" onClick={()=>expand(true)}><MessageSquareText size={16}/>{count?"Dar feedback ou encerrar antes":"Relatar desconforto"} <ChevronRight size={15}/></button>}
     {feedbackVisible&&edit===null&&<>
       {pendingPain?<p className="td-warn">Seu relato de desconforto aguarda leitura. Interrompa o exercício e procure o professor.</p>:<div className="td-feedback">
         <strong>{count||done?"Como foi o exercício?":"Sentiu desconforto?"}</strong>
         <div>{levels.filter(x=>count||done||x===levels[5]).map(x=><button type="button" key={x} aria-pressed={rating===x} onClick={()=>rate(x===rating?undefined:x)}>{x}</button>)}</div>
         {rating===levels[5]&&<p className="td-warn">Interrompa o exercício e procure o professor. A equipe verá o relato no painel quando você o enviar.</p>}
         {rating&&<textarea maxLength={300} value={note} rows={2} onChange={ev=>write(ev.target.value)} aria-label="Observação para o professor" placeholder="Observação opcional para a equipe"/>}
         {changed&&<button type="button" className="td-text" disabled={busy} onClick={()=>void send({op:"feedback",feedback:report!})}>Enviar relato ao professor</button>}
       </div>}
       {!!count&&!done&&<button className="td-primary" type="button" disabled={busy||remaining>0} onClick={()=>{
        if(!full&&!confirm("Encerrar com "+count+" de "+e.sets+" séries? Apenas as realizadas serão registradas."))return;
        void send({op:"finish",feedback:changed?report:undefined});
       }}>{remaining?"Finalizar em "+remaining+"s":usageId?"Finalizar exercício e liberar aparelho":full?"Concluir exercício":"Encerrar com "+count+" de "+e.sets+" séries"}<ArrowRight size={17}/></button>}
       {done&&!!count&&!usageId&&<button className="td-text" type="button" disabled={busy} onClick={()=>void send({op:"reopen"})}>Reabrir para corrigir séries</button>}
       {done&&onClose&&<button type="button" className="td-primary" onClick={onClose}>Voltar ao treino</button>}
     </>}
     {issue&&<p className="td-warn" role="alert">{props.error||"O registro não foi confirmado. Confira sua conexão e atualize a ficha."}</p>}
   </div>
 </section>;
 return onClose?panel:<dialog ref={shell} className={"lv-shell"+(focus?" lv-full":"")} aria-label={"Séries de "+e.name} onCancel={ev=>{ev.preventDefault();zoom(false)}}>{panel}</dialog>
}
export function SeriesDialog(props:Props&{onClose:()=>void}){
 const ref=useRef<HTMLDialogElement>(null);
 useEffect(()=>{const el=ref.current;el?.showModal();return()=>el?.close()},[]);
 return <dialog ref={ref} aria-label={"Séries de "+props.exercise.name} className="td-dialog" onCancel={e=>{e.preventDefault();props.onClose()}}>
  <SeriesPanel {...props}/>
 </dialog>;
}
