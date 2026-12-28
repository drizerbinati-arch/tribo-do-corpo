"use client";
import {useEffect,useRef,useState} from "react";
import {Dumbbell,Play,Pause,RotateCcw,X} from "lucide-react";
import type {IllustrationProfile} from "@/lib/gym";
const profileNames:Record<IllustrationProfile,string>={neutral:"Neutro",feminine:"Feminino",masculine:"Masculino"};

type Point=[number,number];
type Pose={head:Point;neck:Point;hip:Point;elbow:Point;hand:Point;knee:Point;foot:Point;elbow2?:Point;hand2?:Point;knee2?:Point;foot2?:Point};
type Gear="bench"|"chest"|"pulley"|"row"|"seat"|"legpress"|"extension"|"curl"|"floor"|"step"|"bar"|"dumbbell"|"none";
type Motion={area:string;gear:Gear;start:Pose;end:Pose;highlight:"arms"|"legs"|"torso"|"shoulders";label:string};
const p=(head:Point,neck:Point,hip:Point,elbow:Point,hand:Point,knee:Point,foot:Point,other?:Partial<Pose>):Pose=>({head,neck,hip,elbow,hand,knee,foot,...other});
/** Esquemas originais, em vista lateral ou frontal simplificada. Cada movimento usa poses próprias. */
const curl:Motion={label:"Flexão de cotovelo",area:"Bíceps",gear:"bar",highlight:"arms",start:p([148,39],[148,62],[148,117],[153,95],[153,128],[148,155],[151,194]),end:p([148,39],[148,62],[148,117],[153,95],[174,68],[148,155],[151,194])};
const motions:Record<string,Motion>={
 bench:{label:"Supino reto",area:"Peitoral",gear:"bench",highlight:"torso",start:p([91,107],[111,124],[184,127],[132,145],[131,110],[207,154],[205,194]),end:p([91,107],[111,124],[184,127],[119,93],[119,61],[207,154],[205,194])},
 chest:{label:"Supino na máquina",area:"Peitoral",gear:"chest",highlight:"torso",start:p([109,47],[113,69],[115,124],[105,99],[134,92],[163,143],[166,191]),end:p([109,47],[113,69],[115,124],[151,79],[183,86],[163,143],[166,191])},
 pull:{label:"Puxada frontal",area:"Costas",gear:"pulley",highlight:"torso",start:p([145,66],[145,89],[145,149],[124,51],[109,20],[181,155],[180,195],{elbow2:[166,51],hand2:[181,20],knee2:[163,156],foot2:[158,195]}),end:p([145,66],[145,89],[145,149],[110,111],[108,76],[181,155],[180,195],{elbow2:[180,111],hand2:[182,76],knee2:[163,156],foot2:[158,195]})},
 row:{label:"Remada sentada",area:"Costas",gear:"row",highlight:"torso",start:p([112,75],[118,99],[109,153],[157,108],[197,112],[170,136],[216,151]),end:p([112,75],[118,99],[109,153],[93,124],[132,126],[170,136],[216,151])},
 shoulder:{label:"Desenvolvimento",area:"Ombros",gear:"seat",highlight:"shoulders",start:p([150,50],[150,72],[150,133],[108,91],[108,55],[116,151],[116,193],{elbow2:[192,91],hand2:[192,55],knee2:[184,151],foot2:[184,193]}),end:p([150,50],[150,72],[150,133],[127,44],[125,17],[116,151],[116,193],{elbow2:[173,44],hand2:[175,17],knee2:[184,151],foot2:[184,193]})},
 curl,
 triceps:{label:"Extensão de cotovelo",area:"Tríceps",gear:"pulley",highlight:"arms",start:p([126,41],[130,64],[126,120],[137,98],[169,81],[126,155],[129,194]),end:p([126,41],[130,64],[126,120],[137,98],[146,132],[126,155],[129,194])},
 legpress:{label:"Leg press",area:"Pernas",gear:"legpress",highlight:"legs",start:p([80,104],[99,121],[145,157],[127,147],[153,151],[161,95],[200,72]),end:p([80,104],[99,121],[145,157],[127,147],[153,151],[185,120],[228,84])},
 extension:{label:"Extensão de joelhos",area:"Quadríceps",gear:"extension",highlight:"legs",start:p([114,43],[118,68],[121,130],[133,100],[148,133],[170,132],[172,188]),end:p([114,43],[118,68],[121,130],[133,100],[148,133],[170,132],[226,130])},
 legcurl:{label:"Flexão de joelhos",area:"Posteriores",gear:"curl",highlight:"legs",start:p([73,96],[96,113],[161,121],[95,138],[76,137],[203,122],[259,123]),end:p([73,96],[96,113],[161,121],[95,138],[76,137],[203,122],[219,69])},
 squat:{label:"Agachamento",area:"Pernas e glúteos",gear:"dumbbell",highlight:"legs",start:p([153,38],[150,62],[150,119],[162,96],[163,129],[150,156],[153,194]),end:p([166,79],[154,101],[121,144],[176,122],[176,155],[169,153],[153,194])},
 lateral:{label:"Elevação lateral",area:"Ombros",gear:"dumbbell",highlight:"shoulders",start:p([150,37],[150,62],[150,120],[122,98],[118,132],[132,157],[131,194],{elbow2:[178,98],hand2:[182,132],knee2:[168,157],foot2:[169,194]}),end:p([150,37],[150,62],[150,120],[104,67],[64,65],[132,157],[131,194],{elbow2:[196,67],hand2:[236,65],knee2:[168,157],foot2:[169,194]})},
 calf:{label:"Elevação de panturrilha",area:"Panturrilhas",gear:"step",highlight:"legs",start:p([146,40],[146,63],[147,121],[170,87],[195,87],[147,157],[151,194]),end:p([146,27],[146,50],[147,108],[170,79],[195,87],[147,144],[151,181])},
 abs:{label:"Abdominal no solo",area:"Abdômen",gear:"floor",highlight:"torso",start:p([83,167],[105,177],[169,180],[120,153],[99,155],[208,136],[242,183]),end:p([115,124],[130,143],[169,180],[145,125],[124,128],[208,136],[242,183])}
};
export function motionFor(name:string):Motion|undefined{
 const n=name.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().trim().replace(/\s+/g," ");
 if(/^(supino reto|supino reto com barra|supino com barra)$/.test(n))return motions.bench;
 if(/^(supino maquina|supino na maquina|supino articulado)$/.test(n))return motions.chest;
 if(/^(puxada frontal|puxada alta frontal|puxada na frente)$/.test(n))return motions.pull;
 if(/^(remada baixa|remada sentada)$/.test(n))return motions.row;
 if(/^(desenvolvimento|desenvolvimento com halteres|desenvolvimento sentado)$/.test(n))return motions.shoulder;
 if(/^(rosca direta|rosca direta com barra)$/.test(n))return motions.curl;
 if(/^(triceps na polia|triceps polia|triceps pulley)$/.test(n))return motions.triceps;
 if(/^leg press( 45°| 45 graus)?$/.test(n))return motions.legpress;
 if(/^(cadeira extensora|extensao de joelhos|extensao de joelho)$/.test(n))return motions.extension;
 if(/^(mesa flexora|flexora deitada)$/.test(n))return motions.legcurl;
 if(n==="agachamento")return {...motions.squat,gear:"none"};
 if(/^(agachamento com halter|agachamento com halteres)$/.test(n))return motions.squat;
 if(/^elevacao lateral( com halteres)?$/.test(n))return motions.lateral;
 if(/^panturrilha em pe$/.test(n))return motions.calf;
 if(/^(abdominal no solo|abdominal curto)$/.test(n))return motions.abs;
 return undefined;
}
function interpolate(a:Pose,b:Pose,t:number):Pose{
 const pick=(key:keyof Pose):Point|undefined=>{const x=a[key],y=b[key];return x&&y?[x[0]+(y[0]-x[0])*t,x[1]+(y[1]-x[1])*t]:x||y};
 return Object.fromEntries(Object.keys(a).map(k=>[k,pick(k as keyof Pose)])) as Pose;
}
function Line({a,b,color="#7e888c",width=7}:{a:Point;b:Point;color?:string;width?:number}){
 return <line x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} stroke={color} strokeWidth={width} strokeLinecap="round"/>;
}
function Path({points,color,width}:{points:Point[];color:string;width:number}){
 return <polyline points={points.map(a=>a.join(",")).join(" ")} fill="none" stroke={color} strokeWidth={width} strokeLinecap="round" strokeLinejoin="round"/>;
}
function GearDrawing({gear,s}:{gear:Gear;s:Pose}){
 const gray="#a1a9ad",frame="#5a666d",pad="#89949b";
 return <g aria-hidden="true">
  {gear==="bench"&&<><Path points={[[75,137],[195,137]]} color={pad} width={12}/><Line a={[95,143]} b={[95,193]} color={frame}/><Line a={[178,143]} b={[178,193]} color={frame}/></>}
  {gear==="chest"&&<><Path points={[[86,199],[86,47],[102,47]]} color={gray} width={7}/><Line a={[99,71]} b={[103,123]} color={pad} width={12}/><Line a={[105,139]} b={[166,139]} color={pad} width={12}/><Line a={[126,144]} b={[126,194]} color={frame}/><Path points={[[86,194],[205,194]]} color={gray} width={7}/><Line a={[86,89]} b={s.hand} color={gray} width={5}/></>}
  {gear==="pulley"&&<><Path points={[[52,195],[52,12],[222,12],[222,195]]} color={gray} width={6}/><Line a={[80,195]} b={[37,195]} color={frame}/><Line a={[200,195]} b={[239,195]} color={frame}/>{s.hand2?<><Line a={[145,12]} b={[(s.hand[0]+s.hand2[0])/2,s.hand[1]]} color={frame} width={2}/><Line a={s.hand} b={s.hand2} color={frame} width={5}/><Line a={[120,161]} b={[176,161]} color={pad} width={9}/><Line a={[150,165]} b={[150,196]} color={frame}/></>:<><Line a={[200,12]} b={s.hand} color={frame} width={2}/><Line a={[s.hand[0]-12,s.hand[1]]} b={[s.hand[0]+12,s.hand[1]]} color={frame} width={6}/></>}</>}
  {gear==="row"&&<><Path points={[[68,180],[238,180],[238,54]]} color={gray} width={7}/><Line a={[84,163]} b={[143,163]} color={pad} width={12}/><Line a={[234,106]} b={s.hand} color={frame} width={2}/><Line a={[220,142]} b={[220,162]} color={frame} width={8}/></>}
  {(gear==="seat"||gear==="extension")&&<><Line a={[105,143]} b={[177,143]} color={pad} width={12}/><Line a={[123,149]} b={[123,194]} color={frame}/>{gear==="extension"&&<><Line a={[104,76]} b={[104,133]} color={pad} width={12}/><Line a={[170,132]} b={s.foot} color={gray} width={5}/><circle cx={s.foot[0]} cy={s.foot[1]-5} r={8} fill={pad}/></>}</>}
  {gear==="legpress"&&<><Line a={[65,116]} b={[142,173]} color={pad} width={14}/><Path points={[[64,124],[64,194],[165,194],[145,171]]} color={gray} width={7}/><Line a={[184,44]} b={[257,115]} color={gray} width={6}/><Line a={[s.foot[0]-12,s.foot[1]-17]} b={[s.foot[0]+14,s.foot[1]+17]} color={frame} width={10}/></>}
  {gear==="curl"&&<><Line a={[73,132]} b={[213,132]} color={pad} width={12}/><Line a={[95,139]} b={[95,194]} color={frame}/><Line a={[185,139]} b={[185,194]} color={frame}/><Line a={s.knee} b={s.foot} color={gray} width={5}/><circle cx={s.foot[0]} cy={s.foot[1]-6} r={9} fill={pad}/></>}
  {gear==="floor"&&<rect x="57" y="190" width="210" height="8" rx="4" fill={pad}/>}
  {gear==="step"&&<><rect x="120" y="195" width="63" height="8" rx="2" fill={pad}/><Path points={[[202,195],[202,58],[184,58]]} color={gray} width={7}/></>}
 </g>;
}
function Weight({at,small=false}:{at:Point;small?:boolean}){
 const [x,y]=at,w=small?9:13;
 return <g><Line a={[x-w,y]} b={[x+w,y]} color="#465158" width={4}/><rect x={x-w-3} y={y-8} width="6" height="16" rx="2" fill="#59676e"/><rect x={x+w-3} y={y-8} width="6" height="16" rx="2" fill="#59676e"/></g>;
}
// Três modelos originais: a representação muda, mas as poses e os equipamentos são os mesmos.
const figureStyles={
 neutral:{shoulder:14,waist:11,hip:13,thigh:18,calf:11,upperArm:12,forearm:10,head:14,top:"#31474e",bottom:"#4d6067",long:true},
 feminine:{shoulder:12,waist:9,hip:15,thigh:19,calf:11,upperArm:11,forearm:10,head:13.5,top:"#40545c",bottom:"#33474e",long:true},
 masculine:{shoulder:17,waist:13,hip:13,thigh:20,calf:13,upperArm:14,forearm:12,head:15,top:"#31474e",bottom:"#3c4b51",long:false}
} as const;
const mix=(a:Point,b:Point,t:number):Point=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t];
const axisAngle=(a:Point,b:Point)=>Math.atan2(a[0]-b[0],b[1]-a[1])*180/Math.PI;
function FigureTorso({shoulder,hip,front,profile}:{shoulder:Point;hip:Point;front:boolean;profile:IllustrationProfile}){
 const f=figureStyles[profile],h=Math.hypot(hip[0]-shoulder[0],hip[1]-shoulder[1]),w=f.shoulder*(front?1:.78),waist=f.waist*(front?1:.92),bottom=f.hip*(front?1:.92);
 return <g transform={`translate(${shoulder.join(" ")}) rotate(${axisAngle(shoulder,hip)})`}>
  <path d={`M ${-w} 0 Q ${-w*.92} -10 0 -8 Q ${w*.92} -10 ${w} 0 C ${w} ${h*.23} ${waist} ${h*.47} ${waist} ${h*.60} Q ${bottom} ${h*.86} ${bottom} ${h-1} Q ${bottom} ${h+5} 0 ${h+5} Q ${-bottom} ${h+5} ${-bottom} ${h-1} Q ${-bottom} ${h*.86} ${-waist} ${h*.60} C ${-waist} ${h*.47} ${-w} ${h*.23} ${-w} 0 Z`} fill={f.top} stroke="#273a40" strokeWidth="1.1"/>
  <path d={`M ${-bottom*.83} ${h-3} Q 0 ${h+1} ${bottom*.83} ${h-3}`} stroke="#b1bcc0" strokeOpacity=".55" fill="none" strokeWidth="1.5"/>
  {profile==="feminine"&&<path d={`M ${-waist} ${h*.51} Q 0 ${h*.58} ${waist} ${h*.51}`} stroke="#a4babe" strokeOpacity=".75" fill="none" strokeWidth="1.8"/>}
  {profile==="masculine"&&<path d={`M ${-w*.7} 2 L ${-w*.43} ${h*.18} M ${w*.7} 2 L ${w*.43} ${h*.18}`} stroke="#a4babe" strokeOpacity=".6" fill="none" strokeWidth="2" strokeLinecap="round"/>}
 </g>;
}
function FigureHead({head,neck,profile,skin}:{head:Point;neck:Point;profile:IllustrationProfile;skin:string}){
 const f=figureStyles[profile],r=f.head,hair="#424447";
 return <g transform={`translate(${head.join(" ")}) rotate(${axisAngle(head,neck)})`}>
  {profile==="feminine"&&<><circle cx={-r*.87} cy={-r*.86} r="7" fill={hair}/><circle cx={-r*.77} cy={-r*.83} r="4.5" fill="#5e6064"/></>}
  <ellipse cx="0" cy="0" rx={r*.89} ry={r*1.05} fill={skin} stroke="#9b8174" strokeWidth="1.2"/>
  {profile==="feminine"?<path d={`M ${-r*.89} -1 Q ${-r*1.13} ${-r*1.16} 0 ${-r*1.07} Q ${r*.97} ${-r*1.12} ${r*.87} -2 Q ${r*.25} ${-r*.38} 1 ${-r*.66} Q ${-r*.35} -2 ${-r*.89} 2 Z`} fill={hair}/>:profile==="masculine"?<path d={`M ${-r*.86} -3 L ${-r*.92} ${-r*.6} Q ${-r*.74} ${-r*1.19} 2 ${-r*1.07} Q ${r*.95} ${-r*1.12} ${r*.85} -4 L 4 ${-r*.62} L ${-r*.4} ${-r*.45} Z`} fill={hair}/>:<path d={`M ${-r*.85} -3 Q ${-r*.9} ${-r*1.18} 0 ${-r*1.02} Q ${r*.86} ${-r*1.03} ${r*.84} -3 Q 0 ${-r*.48} ${-r*.85} -3 Z`} fill={hair}/>}
 </g>;
}
export function MotionDrawing({motion,progress=0,profile="neutral",decorative=false}:{motion:Motion;progress?:number;profile?:IllustrationProfile;decorative?:boolean}){
 const s=interpolate(motion.start,motion.end,progress),skin="#c9a99a",shade="#9e867b",accent="#d3343b",f=figureStyles[profile];
 const shoulder:Point=[s.neck[0],s.neck[1]+7],shoulder2:Point=[s.neck[0]+(s.elbow2?13:0),s.neck[1]+7],shoulder1:Point=[s.neck[0]-(s.elbow2?13:0),s.neck[1]+7];
 const hip1:Point=[s.hip[0]-(s.knee2?10:0),s.hip[1]],hip2:Point=[s.hip[0]+10,s.hip[1]];
 const leg=(hip:Point,knee:Point,foot:Point,back=false)=><g>
  <Line a={hip} b={knee} color={back?"#6b7e84":f.bottom} width={f.thigh}/>
  <Line a={knee} b={foot} color={f.long?(back?"#6b7e84":f.bottom):back?shade:skin} width={f.calf}/>
  {!f.long&&<Line a={mix(hip,knee,.78)} b={knee} color={back?shade:skin} width={f.calf}/>}
  {motion.highlight==="legs"&&(motion.gear==="step"?<Line a={mix(knee,foot,.18)} b={mix(knee,foot,.62)} color={accent} width={7}/>:<Line a={mix(hip,knee,.2)} b={mix(hip,knee,.78)} color={accent} width={7}/>)}
  <Line a={foot} b={motion.gear==="step"?[foot[0]+15,194]:[foot[0]+15,foot[1]+2]} color="#35454c" width={10}/>
  <Line a={[foot[0]+2,foot[1]+4]} b={[foot[0]+14,motion.gear==="step"?198:foot[1]+6]} color="#bcc9c9" width={2.4}/>
 </g>;
 const arm=(shoulder:Point,elbow:Point,hand:Point,back=false)=><g>
  <Line a={shoulder} b={elbow} color={back?shade:skin} width={f.upperArm}/>
  {profile!=="feminine"&&<Line a={shoulder} b={mix(shoulder,elbow,.35)} color={f.top} width={f.upperArm+2}/>}
  {motion.highlight==="arms"&&<Line a={mix(shoulder,elbow,.36)} b={mix(shoulder,elbow,.82)} color={accent} width={7}/>}
  <Line a={elbow} b={hand} color={back?shade:skin} width={f.forearm}/><circle cx={hand[0]} cy={hand[1]} r="5.8" fill={skin}/>
 </g>;
 return <svg viewBox="0 0 300 220" role={decorative?undefined:"img"} aria-hidden={decorative||undefined} aria-label={decorative?undefined:"Esquema de "+motion.label+" · modelo "+profileNames[profile].toLowerCase()} data-illustration-profile={profile} className="motion-drawing">
  {!decorative&&<><rect width="300" height="220" rx="16" fill="#f0f2f2"/><circle cx="155" cy="109" r="91" fill="#e5e9e9"/><Line a={[30,201]} b={[270,201]} color="#c0c9ca" width={2}/></>}
  <GearDrawing gear={motion.gear} s={s}/>
  {s.knee2&&s.foot2&&leg(hip2,s.knee2,s.foot2,true)}
  {leg(hip1,s.knee,s.foot)}
  <FigureTorso shoulder={shoulder} hip={s.hip} front={!!s.elbow2} profile={profile}/>
  {motion.highlight==="torso"&&<Line a={mix(s.neck,s.hip,.18)} b={mix(s.neck,s.hip,.48)} color={accent} width={10}/>}
  <Line a={s.neck} b={s.head} color={skin} width={11}/>
  <FigureHead head={s.head} neck={s.neck} profile={profile} skin={skin}/>
  {s.elbow2&&s.hand2&&arm(shoulder2,s.elbow2,s.hand2,true)}
  {arm(shoulder1,s.elbow,s.hand)}
  {motion.highlight==="shoulders"&&<><circle cx={shoulder1[0]} cy={shoulder1[1]} r="7.5" fill={accent}/>{s.elbow2&&<circle cx={shoulder2[0]} cy={shoulder2[1]} r="7.5" fill={accent}/>}</>}
  {(motion.gear==="bar"||motion.gear==="dumbbell"||motion.gear==="bench"||motion.gear==="seat")&&<><Weight at={s.hand} small={motion.gear==="dumbbell"}/>{s.hand2&&<Weight at={s.hand2} small/>}</>}
 </svg>;
}
export function ExerciseThumbnail({name,onClick,profile="neutral"}:{name:string;onClick:()=>void;profile?:IllustrationProfile}){
 const motion=motionFor(name);
 return motion?<button className="exercise-thumb" type="button" onClick={onClick} aria-label={"Ver demonstração de "+name}><MotionDrawing motion={motion} progress={.25} profile={profile}/><span className="motion-play"><Play size={16} fill="currentColor"/></span></button>:<div className="exercise-thumb unknown" aria-label="Sem ilustração cadastrada"><Dumbbell size={30}/><small>Sem animação</small></div>;
}
export function ExercisePrintGuide({name,profile="neutral"}:{name:string;profile?:IllustrationProfile}){
 const motion=motionFor(name);
 return motion?<div className="workout-print-guide"><figure><MotionDrawing motion={motion} progress={0} profile={profile}/><figcaption>Início</figcaption></figure><figure><MotionDrawing motion={motion} progress={1} profile={profile}/><figcaption>Final</figcaption></figure></div>:<small>Sem ilustração</small>;
}
export function MotionDialog({name,guide,onClose,profile="neutral"}:{name:string;guide?:string;onClose:()=>void;profile?:IllustrationProfile}){
 const motion=motionFor(name),ref=useRef<HTMLDialogElement>(null);
 const [playing,setPlaying]=useState(false),[progress,setProgress]=useState(0);
 useEffect(()=>{const el=ref.current;el?.showModal();if(!window.matchMedia("(prefers-reduced-motion: reduce)").matches)setPlaying(true);return()=>el?.close()},[]);
 useEffect(()=>{if(!playing)return;let frame=0,last=0,start=performance.now();const draw=(now:number)=>{if(now-last>32){setProgress((1-Math.cos((now-start)*2*Math.PI/3600))/2);last=now}frame=requestAnimationFrame(draw)};frame=requestAnimationFrame(draw);return()=>cancelAnimationFrame(frame)},[playing]);
 if(!motion)return null;
 return <dialog ref={ref} className="workout-motion-dialog" aria-label={"Demonstração de "+name} onCancel={e=>{e.preventDefault();e.stopPropagation();onClose()}}>
  <header><div><small>{motion.area} · Modelo {profileNames[profile].toLowerCase()}</small><h2>{name}</h2></div><button className="iconbtn" type="button" aria-label="Fechar demonstração" onClick={onClose}><X size={22}/></button></header>
  <div className="motion-stage"><MotionDrawing motion={motion} progress={progress} profile={profile}/></div>
  <div className="motion-controls"><button type="button" className="btn dark" onClick={()=>setPlaying(!playing)}>{playing?<Pause size={17}/>:<Play size={17}/>} {playing?"Pausar":"Reproduzir"}</button><button type="button" className="btn outline" onClick={()=>{setPlaying(false);setProgress(0)}}><RotateCcw size={15}/> Início</button><button type="button" className="btn outline" onClick={()=>{setPlaying(false);setProgress(1)}}>Final</button></div>
  {guide&&<div className="workout-guide"><strong>Orientação do professor</strong><p>{guide}</p></div>}
  <p className="helper">Ilustração esquemática do movimento, não uma demonstração individualizada. Siga a técnica e a amplitude orientadas pelo seu professor.</p>
 </dialog>;
}
