"use client";
import {smartNext} from "@/lib/studio";
import {TrainingGuide} from "./smart-workout";
import {SeriesDialog,type PanelControls} from "./series-panel";
import {previousItem,describe,kgText} from "../lib/training";
import {useRef,useState,type FormEvent,type ReactNode} from "react";
import {CalendarDays,Check,CheckCircle2,ChevronDown,ChevronRight,Clock3,Dumbbell,Flag,Play,QrCode,Timer,X,History,ArrowRight,Activity,Printer} from "lucide-react";
import {StudentSettings} from "./machine-settings";
import type {Plan,Session,Machine,IllustrationProfile} from "@/lib/gym";
import {fmt,prettyDate,week,weekdays,workoutProfile} from "@/lib/gym";
import {ExerciseThumbnail,MotionDialog,motionFor,MotionDrawing} from "./workout-motion";

type Exercise=Plan["exercises"][number];
type Station=Pick<Machine,"id"|"name"|"area"|"status"|"specs">;
export type RestTimer={label:string;seconds:number;end:number};
type Props={
 focusWorkout?:()=>void;allowEquipment?:boolean;controls?:PanelControls;scanner?:ReactNode;
 studentProfile?:IllustrationProfile;onPrint?:()=>void;
 date:string;plans:Plan[];plan?:Plan;sessions:Session[];machines:Station[];
 occupied:string[];activeMachine?:string;busy:boolean;checked:boolean;clock:number;rest:RestTimer|null;
 choose:(id:string)=>void;checkIn:()=>void;openMachine:(machineId:string,planId:string,exerciseId:string)=>void;
 record:(planId:string,exerciseId:string,kg:number,sets:number,reps:string,done:boolean)=>Promise<boolean>;
 startRest:(label:string,seconds:number)=>void;stopRest:()=>void
};
export function StudentWorkout({focusWorkout,allowEquipment=true,controls,scanner,studentProfile,onPrint,date,plans,plan,sessions,machines,occupied,activeMachine,busy,checked,clock,rest,choose,checkIn,openMachine,record,startRest,stopRest}:Props){
 const [filter,setFilter]=useState<"all"|"pending"|"done">("all"),[editing,setEditing]=useState("");
 const [logging,log]=useState("");
 const [motion,setMotion]=useState<Exercise|null>(null);
 const [history,setHistory]=useState("");
 const [formError,setFormError]=useState("");
 const weekly=useRef<HTMLDetailsElement>(null);
 const refs=useRef<Record<string,HTMLElement|null>>({});
 const visualProfile=workoutProfile(studentProfile,plan?.illustrationProfile);
 const session=sessions.find(s=>s.planId===plan?.id&&s.date===date);
 // A sessão existente é um retrato do que foi executado; não altera a prescrição nem apaga o histórico.
 const done=(e:Exercise)=>!!session?.items.find(i=>i.id===e.id)?.done;
 const exercises=plan?.exercises||[],finished=exercises.filter(done).length,total=exercises.length;
 const progress=total?Math.round(100*finished/total):0,todayIndex=weekdays(date);
 const {first,next,waiting}=smartNext(plan,session,machines,occupied,activeMachine);
 const shown=exercises.filter(e=>filter==="all"||(filter==="done"?done(e):!done(e)));
 const otherSessions=sessions.filter(s=>s.date<=date&&s.planId===plan?.id).sort((a,b)=>b.date.localeCompare(a.date));
 const scheduled=plans.filter(p=>p.days.includes(todayIndex));
 const timeLeft=rest?Math.min(rest.seconds,Math.max(0,Math.ceil((rest.end-clock)/1000))):0;
 const restText=Math.floor(timeLeft/60)+":"+String(timeLeft%60).padStart(2,"0");
 const selected=exercises.find(e=>e.id===logging);
 function selectPlan(id:string){log("");if(weekly.current)weekly.current.open=false;choose(id);window.scrollTo(0,0);setFilter("all");setEditing("");setFormError("")}
 function jumpNext(){
  if(!next||!plan||busy)return;
  focusWorkout?.();setFilter("all");
  if(activeMachine){openMachine(activeMachine,plan.id,next.id);return}
  if(allowEquipment&&next.machineId&&!occupied.includes(next.machineId)&&machines.some(x=>x.id===next.machineId&&x.status==="Disponível")){
    openMachine(next.machineId,plan.id,next.id);return;
  }
  if(controls&&(!next.machineId||!allowEquipment)){setEditing("");log(next.id);return}
  requestAnimationFrame(()=>{const item=refs.current[next.id];item?.focus({preventScroll:true});item?.scrollIntoView({behavior:window.matchMedia("(prefers-reduced-motion: reduce)").matches?"instant":"smooth",block:"center"})})}
 async function submit(ev:FormEvent<HTMLFormElement>,e:Exercise,complete:boolean){
  ev.preventDefault();if(!plan||busy)return;
  const f=new FormData(ev.currentTarget),kg=Number(f.get("kg")),sets=Number(f.get("sets")),reps=String(f.get("reps")||"").trim();
  if(!Number.isFinite(kg)||kg<0||kg>2000||!Number.isInteger(sets)||sets<1||sets>50||!reps||reps.length>90){setFormError("Confira as séries, as repetições e a carga.");return}
  setFormError("");
  const wasDone=done(e);
  if(await record(plan.id,e.id,kg,sets,reps,complete)){setEditing("");if(complete&&!wasDone){if(e.rest>0)startRest(e.name,e.rest);else stopRest()}}
 }
 return <section className="student-workout" aria-label="Fichas de treino">
  <div className="workout-heading"><div><small>{prettyDate(date,true)}</small><h2>Meu treino</h2></div><button className={"btn "+(checked?"outline checked":"dark")} disabled={busy||checked} onClick={checkIn}><Check size={18}/>{checked?"Presença registrada":"Fazer check-in"}</button></div>
  {plan?<>
   {session&&finished===total&&total>0&&<div className="jr-win" role="status"><CheckCircle2/><div><strong>Treino concluído</strong><p>{total} exercícios · {session.items.filter(i=>i.done).reduce((sum,x)=>sum+(x.rounds?.length??x.sets),0)} séries registradas</p></div></div>}
   <section className="workout-dashboard"><div className="workout-hero-model" aria-hidden="true"><MotionDrawing motion={motionFor("Elevação lateral")!} profile={visualProfile} progress={.85} decorative/></div>
    <div className="workout-dashboard-main"><span className="workout-overline">{scheduled.includes(plan)?"Programado para hoje":"Ficha selecionada"}</span><h2>{plan.name}</h2><p>{plan.focus}</p><div className="workout-hero-stats"><span><Clock3 size={18}/><b>{plan.minutes}</b> min previstos</span><span><Dumbbell size={18}/><b>{total}</b> exercícios</span></div>
     {next&&<div className="workout-next-line"><Flag size={15}/><span>Próximo: <strong>{next.name}</strong></span></div>}{next?<button className="workout-primary" disabled={busy} onClick={jumpNext}><Play size={17} fill="currentColor"/> {waiting?"Ver próximo exercício":finished?"Continuar treino":"Começar treino"} <ArrowRight size={17}/></button>:<div className="workout-all-done"><CheckCircle2 size={22}/> Todos os exercícios concluídos</div>}
    </div>
    <div className="workout-progress-block"><div className="workout-ring" style={{background:`conic-gradient(#e8555a ${progress}%, rgba(255,255,255,.18) 0)`}} role="img" aria-label={progress+" por cento concluído"}><div><strong>{progress}%</strong><small>concluído</small></div></div><b>{finished} de {total} feitos</b><small>{next?total-finished+" restantes":"Ficha completa"}</small></div>
   </section>
   <TrainingGuide first={first} next={next} waiting={waiting} stations={machines} busy={occupied} showMotion={()=>next&&setMotion(next)} jump={jumpNext} day={date} sessions={sessions} session={session} own={activeMachine} disabled={busy}/>
   {scanner}
   <details ref={weekly} className="card workout-week workout-week-details">
    <summary><CalendarDays size={19}/><span>Minha semana<small>{scheduled.length===1?"1 ficha para hoje":scheduled.length?scheduled.length+" fichas para hoje":"Sem treino agendado hoje"}</small></span>
      <b>{plans.length>1?"Trocar ficha":"Ver dias"}</b><ChevronDown size={17}/></summary>
   <div className="workout-days">{[1,2,3,4,5,6,0].map(d=>{const matches=plans.filter(p=>p.days.includes(d)),isToday=d===todayIndex;return <div key={d} className={"workout-day "+(isToday?"today ":"")+(matches.length?"scheduled":"")} aria-label={week[d]+(isToday?", hoje":"")+(matches.length?", "+matches.map(p=>p.name).join(", "):", sem treino programado")}><small>{week[d]}</small><b>{matches.length?<Dumbbell size={18}/>:<span>—</span>}</b>{isToday&&<span className="workout-today">Hoje</span>}</div>})}</div>
   {!!plans.length&&<div className="workout-plan-picker" aria-label="Selecionar ficha">{[...plans].sort((a,b)=>Number(scheduled.includes(b))-Number(scheduled.includes(a))||a.name.localeCompare(b.name)).map(p=>{
    const s=sessions.find(s=>s.planId===p.id&&s.date===date),finished=p.exercises.filter(e=>s?.items.some(i=>i.id===e.id&&i.done)).length;
    return <button type="button" key={p.id} aria-pressed={p.id===plan?.id} onClick={()=>selectPlan(p.id)}>
     <div><strong>{p.name}</strong><small>{p.focus} · {p.exercises.length} exercícios</small></div><span>{scheduled.includes(p)?"Hoje":finished===p.exercises.length?"Concluído":week.filter((_,i)=>p.days.includes(i)).join(" / ")||"Livre"} <ChevronRight size={16}/></span>
    </button>})}</div>}
   </details>
   {!!plan.notes&&<div className="card workout-note"><Activity size={19}/><div><strong>Orientações do professor</strong><p>{plan.notes}</p></div></div>}
   {rest&&<section className={"workout-rest "+(timeLeft===0?"ready":"")} aria-label="Cronômetro de descanso"><div className="workout-rest-top"><div className="rest-icon"><Timer size={25}/></div><div><small>{timeLeft?"Descanso":"Descanso concluído"}</small><strong role="timer" aria-label="Tempo restante">{restText}</strong><small>{rest.label}</small></div><button type="button" className="iconbtn" aria-label="Encerrar cronômetro" onClick={stopRest}><X size={20}/></button></div><progress aria-label="Tempo de descanso restante" value={timeLeft} max={Math.max(1,rest.seconds)}/><button className="btn outline compact" onClick={()=>{stopRest();if(!timeLeft)jumpNext()}}>{timeLeft?"Encerrar descanso":next?"Próximo exercício":"Fechar cronômetro"}</button></section>}
   <div className="workout-section-title"><div><h3>Exercícios da ficha</h3><small>Toque na ilustração para ver o movimento.</small></div><div className="workout-section-actions">{onPrint&&<button type="button" className="btn outline compact" onClick={onPrint}><Printer size={16}/> Ficha PDF</button>}<b>{finished}/{total}</b></div></div>
   <div role="group" className="workout-filter" aria-label="Filtrar exercícios">{([["all","Todos",total],["pending","Pendentes",total-finished],["done","Concluídos",finished]] as const).map(([k,t,n])=><button key={k} type="button" aria-pressed={filter===k} onClick={()=>setFilter(k)}>{t} <span>{n}</span></button>)}</div>
   <div className="workout-exercises">{shown.map(e=>{
    const m=machines.find(m=>m.id===e.machineId),x=session?.items.find(i=>i.id===e.id),completed=!!x?.done,using=!!m&&activeMachine===m.id,machineStatus=m?(using?"Em uso por você":occupied.includes(m.id)?"Ocupado":m.status):"",animation=motionFor(e.name,m?.name,e.movementId);
    const previous=previousItem(sessions,e,date);
    return <article tabIndex={-1} data-workout-item={e.id} ref={node=>{refs.current[e.id]=node}} key={e.id} className={"card workout-exercise "+(completed?"is-complete ":"")+(next?.id===e.id?"is-next":"")}>
     <div className="exercise-main"><ExerciseThumbnail movementId={e.movementId} station={m?.name} name={e.name} profile={visualProfile} onClick={()=>setMotion(e)}/><div className="exercise-content"><div className="exercise-state"><span>{completed?<><CheckCircle2 size={14}/> Concluído</>:next?.id===e.id?<><Flag size={13}/> Próximo</>:"Exercício "+(exercises.indexOf(e)+1)}</span>{animation&&<small>{animation.area}</small>}</div><h3>{e.name}</h3><p>{m?m.name:e.machineId?"Aparelho não encontrado":"Sem aparelho vinculado"}</p>{m&&<span className={"exercise-machine-state "+(machineStatus==="Disponível"?"free":using?"using":"unavailable")}>{machineStatus}</span>}</div></div>
     <div className="exercise-metrics"><div><small>Séries</small><strong>{e.sets}</strong></div><div><small>Repetições</small><strong>{e.reps}</strong></div><div><small>Carga</small><strong>{fmt(e.kg,Number.isInteger(e.kg)?0:1)}<span> kg</span></strong></div><div><small>Descanso</small><strong>{e.rest}<span> s</span></strong></div></div>
     {completed&&x&&<div className="exercise-actual"><Check size={15}/><span>{describe(x)}</span></div>}
     {!completed&&x?.rounds&&<p className="td-started">{x.rounds.length} de {e.sets} séries salvas</p>}
     {x?.feedback&&<p className="td-prev">{x.feedback.level} · {x.feedback.readAt?"Visto pela equipe":"Relato enviado"}</p>}
     {previous?.item&&<p className="exercise-previous"><History size={14}/> Última sessão · {kgText(previous.item.kg)} · {prettyDate(previous.date)}</p>}
     <StudentSettings compact spec={m?.specs} settings={e.settings} kg={e.kg}/>
     {e.guide&&<details className="exercise-guide"><summary>Orientação do professor <ChevronDown size={16}/></summary><p>{e.guide}</p></details>}
     <div className="exercise-buttons">
      {controls&&!using&&<button type="button" className={"btn compact "+(completed||allowEquipment&&m&&!x?.rounds?"outline":"lime")} disabled={busy} onClick={()=>{focusWorkout?.();setEditing("");log(e.id)}}><Dumbbell size={16}/>{completed?"Resultado e feedback":x?.rounds?"Continuar séries":"Série por série"}</button>}
      {animation&&<button type="button" className="btn outline compact" onClick={()=>setMotion(e)}><Play size={15}/> Movimento</button>}
      {m&&!completed&&(allowEquipment||using)&&<button type="button" className="btn lime compact" disabled={busy||(!activeMachine&&(occupied.includes(m.id)||m.status!=="Disponível"))} onClick={()=>openMachine(m.id,plan.id,e.id)}><QrCode size={17}/>{using?"Continuar no aparelho":activeMachine?"Encerrar uso atual":machineStatus==="Disponível"?"Usar aparelho":machineStatus}</button>}
      {!using&&!x?.rounds&&<button type="button" className="btn compact outline" disabled={busy} aria-expanded={editing===e.id} onClick={()=>{setEditing(editing===e.id?"":e.id);setFormError("")}}>{completed?"Editar registro":m?"Registro manual":"Registrar execução"} <ChevronRight size={15}/></button>}
      {!completed&&e.rest>0&&<button className="btn outline compact" type="button" onClick={()=>startRest(e.name,e.rest)} aria-label={"Cronometrar descanso de "+e.name}><Timer size={16}/> Descanso</button>}
     </div>
     {editing===e.id&&!using&&!x?.rounds&&<form className="exercise-registration" key={e.id+String(completed)} onSubmit={ev=>void submit(ev,e,true)}>
      <h4>O que você realizou</h4>
      <div className="exercise-form-fields"><label>Séries<input name="sets" type="number" inputMode="numeric" required min="1" max="50" defaultValue={x?.sets??e.sets}/></label><label>Repetições<input name="reps" required maxLength={90} defaultValue={x?.reps??e.reps}/></label><label>Carga (kg)<input name="kg" required type="number" inputMode="decimal" min="0" max="2000" step=".1" defaultValue={x?.kg??e.kg}/></label></div>
      {formError&&<p className="formerror" role="alert">{formError}</p>}
      <button className="btn lime" disabled={busy} type="submit"><Check size={18}/>{busy?"Salvando…":completed?"Salvar alterações":"Concluir exercício"}</button>
      {completed&&<button className="btn outline" type="button" disabled={busy} onClick={async()=>{if(x&&await record(plan.id,e.id,x.kg,x.sets,x.reps,false))setEditing("")}}>Reabrir exercício</button>}
     </form>}
    </article>
   })}{!shown.length&&<div className="card empty">{filter==="done"?"Nenhum exercício concluído ainda.":filter==="pending"?"Todos os exercícios já foram concluídos.":"Nenhum exercício cadastrado."}</div>}</div>
   {otherSessions.length>0&&<section className="card workout-history"><div className="workout-section-title"><h3><History size={18}/> Histórico desta ficha</h3></div>{otherSessions.slice(0,12).map(s=><div key={s.id}><button type="button" aria-expanded={history===s.id} onClick={()=>setHistory(history===s.id?"":s.id)}><div><strong>{prettyDate(s.date,true)}</strong><small>{s.items.filter(i=>i.done).length} de {s.items.length} exercícios concluídos</small></div><ChevronDown size={18}/></button>{history===s.id&&<div className="workout-history-items">{s.items.map(i=><p key={i.id}><span>{i.done?"✓ ":"○ "}{i.name}</span><b>{i.done||i.rounds?describe(i):"Pendente"}</b></p>)}</div>}</div>)}</section>}
  </>:<div className="card workout-empty"><Dumbbell size={38}/><h3>Sua ficha ainda não foi criada</h3><p>Peça ao professor para cadastrar sua rotina de treino.</p></div>}
  {!plan&&scanner}
  {controls&&selected&&plan&&<SeriesDialog {...controls} spec={machines.find(m=>m.id===selected.machineId)?.specs} key={plan.id+selected.id+date} plan={plan} exercise={selected} sessions={sessions} day={date} profile={visualProfile} station={machines.find(m=>m.id===selected.machineId)?.name} onFinished={()=>{log("");setFilter("all");window.scrollTo(0,0)}} onClose={()=>log("")}/>}
  {motion&&<MotionDialog movementId={motion.movementId} station={machines.find(m=>m.id===motion.machineId)?.name} key={motion.id} name={motion.name} guide={motion.guide} profile={visualProfile} onClose={()=>setMotion(null)}/>}
 </section>
}
