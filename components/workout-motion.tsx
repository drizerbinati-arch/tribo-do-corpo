"use client";
import {useEffect,useId,useRef,useState} from "react";
import {Dumbbell,Play,Pause,RotateCcw,X,ScanEye,Route,Camera,Info,MessageSquareText} from "lucide-react";
import type {IllustrationProfile} from "../lib/gym";
import {motionFor,type Motion} from "../lib/movement-catalog";
import {axisAngle,cycleAt,cycleMillis,isHip,rig} from "../lib/movement-rig";
import {MotionDrawing,viewsFor,type View} from "./movement-scene";
export {motionFor,MotionDrawing};
const profileNames={neutral:"Neutro",feminine:"Feminino",masculine:"Masculino"};
const viewNames={diagonal:"Diagonal",front:"Frente",side:"Lateral"};
type ExerciseProps={name:string;station?:string;movementId?:string;profile?:IllustrationProfile};

export function ExerciseThumbnail({name,station,movementId,onClick,profile="neutral"}:ExerciseProps&{onClick:()=>void}){
 const motion=motionFor(name,station,movementId);
 return motion?<button className="exercise-thumb" type="button" onClick={onClick} aria-label={"Ver demonstração de "+name}>
   <MotionDrawing motion={motion} progress={.38} profile={profile} decorative/>
   <span className="motion-play"><Play size={16} fill="currentColor"/></span>
 </button>:<div className="exercise-thumb unknown" aria-label="Sem ilustração cadastrada"><Dumbbell size={30}/><small>Sem animação</small></div>;
}
export function ExercisePrintGuide({name,station,movementId,profile="neutral"}:ExerciseProps){
 const motion=motionFor(name,station,movementId);
 return motion?<div className="workout-print-guide">{[0,1].map(n=><figure key={n}>
   <MotionDrawing motion={motion} progress={n} profile={profile}/><figcaption>{n?"Fim da ida":"Início"}</figcaption>
 </figure>)}</div>:<small>Sem ilustração</small>;
}
const phases=["Início","Ida","Fim da ida","Volta"];
const stops=[0,.27,.5,.76];
type PlayerProps={motion:Motion;name?:string;profile?:IllustrationProfile;guide?:string;onClose?:()=>void};
export function MotionPlayer({motion,name,profile="neutral",guide,onClose}:PlayerProps){
 const heading=useId();
 const [view,setView]=useState<View>(viewsFor(motion.id)[0]);
 const [axes,setAxes]=useState(false),[track,setTrack]=useState(true);
 const [play,setPlay]=useState(false),[speed,setSpeed]=useState(1);
 const [time,setTime]=useState(0),clock=useRef(0);
 const {phase,progress}=cycleAt(time);
 const steps=[motion.setup,motion.action,motion.attention,motion.back];
 const model=axes?rig(motion.id,progress):null;
 // Um único relógio por instância. Pausa, velocidade e mudança de vista preservam o ponto no ciclo.
 useEffect(()=>{
   const reduced=window.matchMedia("(prefers-reduced-motion: reduce)");
   const stop=()=>{if(document.hidden||reduced.matches)setPlay(false)};
   setPlay(!document.hidden&&!reduced.matches);
   document.addEventListener("visibilitychange",stop);
   reduced.addEventListener("change",stop);
   return ()=>{document.removeEventListener("visibilitychange",stop);reduced.removeEventListener("change",stop)};
 },[]);
 useEffect(()=>{
   if(!play)return;
   let frame=0,ref=performance.now();
   const tick=(now:number)=>{
     const delta=now-ref;
     if(delta>=1000/32){
       clock.current=(clock.current+Math.min(delta,100)*speed/cycleMillis)%1;
       ref=now;
       setTime(clock.current);
     }
     frame=requestAnimationFrame(tick);
   };
   frame=requestAnimationFrame(tick);
   return ()=>cancelAnimationFrame(frame);
 },[play,speed]);
 function seek(t:number){
   setPlay(false);
   clock.current=t;
   setTime(t);
 }
 const teacher=guide?.trim();
 return <section className="kin-player" aria-labelledby={heading}>
   <header className="kin-head">
     <div><span>{motion.area} <i/> {name&&name!==motion.label?motion.label:motion.variant}</span><h2 id={heading}>{name||motion.label}</h2></div>
     {onClose&&<button type="button" className="kin-close" aria-label="Fechar demonstração" onClick={onClose}><X size={21}/></button>}
   </header>
   <div className="kin-layout">
     <div className="kin-main">
       <div className="kin-stage">
         <div className="kin-cameras" role="group" aria-label="Ponto de vista">
           <Camera size={16} aria-hidden="true"/>
           {viewsFor(motion.id).map(v=><button type="button" key={v} aria-pressed={v===view} onClick={()=>setView(v)}>{viewNames[v]}</button>)}
         </div>
         <MotionDrawing motion={motion} progress={progress} profile={profile} view={view} trajectory={track} alignment={axes} decorative/>
         <div className="kin-keys">
           <button type="button" aria-pressed={axes} onClick={()=>setAxes(!axes)}><ScanEye size={16}/> Eixos</button>
           <button type="button" aria-pressed={track} onClick={()=>setTrack(!track)}><Route size={16}/> Percurso</button>
         </div>
         {model&&<div className="kin-read" aria-live="off">{isHip(motion.id)?"Coxas":model.part} <b>{Math.round(axisAngle(...model.focus))}°</b><small>Ângulo do desenho</small></div>}
       </div>
       <div className="kin-controls">
          <div className="kin-track">
            <input type="range" min="0" max="1000" step="1" value={Math.round(time*1000)}
              aria-label="Posição na repetição" aria-valuetext={phases[phase]+", "+Math.round(time*100)+"% do ciclo"}
              style={{backgroundSize:time*100+"% 5px"}} onPointerDown={()=>setPlay(false)} onChange={e=>seek(Number(e.currentTarget.value)/1000)}/>
          </div>
          <div className="kin-toolbar">
            <button type="button" className="kin-play" onClick={()=>setPlay(!play)}>{play?<Pause size={16} fill="currentColor"/>:<Play size={16} fill="currentColor"/>}{play?"Pausar":"Reproduzir"}</button>
            <button type="button" className="kin-reset" aria-label="Voltar ao início" title="Voltar ao início" onClick={()=>seek(0)}><RotateCcw size={17}/></button>
            <div className="kin-speed" role="group" aria-label="Velocidade da demonstração">
              {[.25,.5,1].map(rate=><button type="button" key={rate} aria-pressed={speed===rate} onClick={()=>setSpeed(rate)}>{String(rate).replace(".",",")}×</button>)}
            </div>
          </div>
       </div>
     </div>
     <div className="kin-instructions">
       <header><h3>Passo a passo</h3><span>Modelo {profileNames[profile].toLowerCase()}</span></header>
       <div className="kin-steps" role="group" aria-label="Pausar em uma fase">
         {phases.map((label,i)=><button key={label} type="button" aria-pressed={phase===i} onClick={()=>seek(stops[i])}>
           <b>{i+1}</b><span>{label}</span><small>{steps[i]}</small>
         </button>)}
       </div>
       <p className="kin-mobile-cue">{steps[phase]}</p>
       <div className="kin-hint">Toque em uma fase para pausar nela.</div>
     </div>
   </div>
   {teacher&&teacher!==motion.action&&<div className="kin-teacher"><MessageSquareText size={18}/><div><strong>Orientação do professor</strong><p>{teacher}</p></div></div>}
   <footer className="kin-note"><Info size={15}/><span>Demonstração ilustrativa. Ajuste o aparelho, a amplitude e o ritmo com o professor. {axes&&"Os ângulos são do modelo e não são metas."}</span></footer>
 </section>;
}
export function MotionDialog({name,station,movementId,guide,onClose,profile}:ExerciseProps&{guide?:string;onClose:()=>void}){
 const motion=motionFor(name,station,movementId),ref=useRef<HTMLDialogElement>(null);
 useEffect(()=>{
   const el=ref.current;
   el?.showModal();
   return ()=>el?.close();
 },[motion]);
 if(!motion)return null;
 return <dialog ref={ref} className="kin-dialog" aria-label={"Demonstração de "+name}
   onClick={e=>{e.stopPropagation();if(e.target===e.currentTarget)onClose()}}
   onCancel={e=>{e.preventDefault();e.stopPropagation();onClose()}}>
    <MotionPlayer key={motion.id} motion={motion} profile={profile} name={name} guide={guide} onClose={onClose}/>
 </dialog>;
}
