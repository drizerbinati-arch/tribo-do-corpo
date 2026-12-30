"use client";
import {useEffect,useSyncExternalStore} from "react";
import {Activity,Map} from "lucide-react";
import {LiveNotices,LiveTools,SimulatedLive,StaffFeed} from "../../components/tribo-live";
import {VisualOptions} from "../../components/visual-options";
import {SeriesPanel,useRestSignal} from "../../components/series-panel";
import {IsoMap} from "../../components/iso-map";
import {FloorEditor} from "../../components/floor-editor";

import {TriboArt} from "../../components/tribo-art";
import {useState} from "react";

import {StudioBoard} from "../../components/studio";
import {TrainingGuide,MissionPanel} from "../../components/smart-workout";
import {MotionDialog} from "../../components/workout-motion";
import {TVBoard} from "../../components/tribo-tv";
import {makePiece,initialRoom,colors} from "../../lib/floor-plan";
import {today,shift} from "../../lib/gym";
import {smartNext,metrics} from "../../lib/studio";
import {RotateCcw,Flame,Target,MonitorPlay,Wrench,Route} from "lucide-react";
const stations=["Esteira 01","Esteira 02","Bike 01","Bike 02","Leg press","Supino reto","Puxador","Remada","Extensora","Halteres","Banco livre","Polia dupla","Esteira 03","Bike 03","Flexora","Supino inclinado","Remo ergométrico"].map((name,k)=>({id:"m"+k,name,area:k<4||k===12||k===13?"Cardio":k===9||k===10||k===5?"Pesos livres":"Musculação",status:k===8?"Em manutenção":"Disponível"}));
const r=initialRoom("principal","Salão principal",15,10);
function add(kind,x,y,w,h,label,index=5){
 const p=makePiece("p"+r.items.length,kind);r.items.push({...p,x,y,w,h,label,color:colors[index],locked:kind==="zone"||kind==="wall"});
}
function put(k,x,y,angle=0){r.items.push({...makePiece("m"+k,"machine",stations[k]),x,y,angle})}
add("zone",3.55,2.22,6.7,4.04,"CARDIO",2);
add("zone",11.05,2.22,7.5,4.04,"MUSCULAÇÃO",0);
add("zone",4.15,7.85,7.9,3.9,"PESOS LIVRES",1);
add("zone",10.17,7.85,3.45,3.9,"FUNCIONAL",3);
add("wall",7.1,1.86,.14,3.72,"Divisória");
add("wall",12.18,8.6,.16,2.8,"Parede");
add("aisle",7.5,5.09,14.6,1.12,"CIRCULAÇÃO");
add("counter",13.1,7.18,1.48,.9,"Recepção");
add("door",13.65,9.68,1.8,.59,"Entrada");
put(0,1.1,2.18);put(1,2.78,2.18);put(2,4.53,2.18);put(3,6.06,2.18);
put(4,8.62,2.21);put(6,10.63,2.21);put(7,12.3,2.21);put(8,13.99,2.21);
put(5,1.65,7.81);put(9,4.16,7.78);put(10,6.7,7.81);put(11,10.1,7.81,30);
const day=today(),plan={rooms:[r],shared:true};
const units=stations.slice(0,12).map((m,i)=>({...m,interval:i%3===1?80:100,hours:[68,85,11,6,96,34,46,38,102,11,7,4][i],nextCheck:shift(day,[2,-2,4,5,1,11,21,25,0,13,19,30][i])}));
const times=[.88,.91,.38,.24,1,.79,.69,.57,.06,0,.11,.53],shape=[0,0,0,0,0,13,36,64,59,32,28,24,46,35,32,43,54,69,96,84,74,26,5,0];
const total=shape.reduce((a,b)=>a+b,0);
const fixture={stations:units,day,plan,work:[{id:"1",machine:"m8",blocked:true,kind:"defect",note:"Verificar cabo",due:day},{id:"2",machine:"m0",kind:"preventive",blocked:false,due:shift(day,2),note:"Revisão da lona e dos roletes"},{id:"3",machine:"m0",kind:"defect",closed:day,resolution:"Substituição da correia",supplier:"Oficina esportiva",cents:19500}],sign:{enabled:false,notice:"Aulas de alongamento na sala 2. Reserve sua vaga no portal.",promo:"Traga um amigo para uma aula experimental.",map:true,version:0},canPair:false};
import Roster, {Face} from "./roster";
import {students,teachers,makeDay} from "./people";
import {Users,ArrowLeft} from "lucide-react";

function current(p){
 const index=p.index??0;
 return p.training.exercises[index]&&!p.session.items[index].done?p.training.exercises[index]:
 p.training.exercises.find((e,i)=>!p.session.items[i].done);
}
function holder(p){
 return p.started&&!p.occupied&&!p.paused?current(p)?.machineId:null;
}
function rewards(p){
 const stats=metrics([p.session,...p.history],[...p.history.map(h=>h.date),...(p.started?[day]:[])],day);
 const earnedToday=(p.started?10:0)+(stats.verified?15:0);
 return {...stats,consent:p.consent,alias:p.alias,active:true,eligible:p.expires>=day,balance:p.points+earnedToday,earnedToday,attendancePoints:10,workoutPoints:15};
}
function Showcase({p,people,tab,patch,write,feed,busy,base,snapshot,release,finish,reset,activate,openPerson}){
 const e=current(p),room=snapshot.plan.rooms[0],station=base.stations.find(m=>m.id===e?.machineId);
 const [id,pick]=useState(e?.machineId);
 const [clock,tick]=useState(()=>Date.now()),rest=p.rest,sounds=useRestSignal(rest,clock);
 useEffect(()=>{const t=setInterval(()=>tick(Date.now()),500);return()=>clearInterval(t)},[]);
 const staff={...feed,data:{requests:people.flatMap(x=>x.requests.filter(t=>t.kind==="help"&&t.state!=="done").map(t=>({...t,student:x.name,mine:true})))}};
 const occupied=p.occupied||people.some(x=>x.id!==p.id&&holder(x)===e?.machineId);
 const waiting=p.requests.find(t=>t.kind==="share"&&t.state==="pending");
 const canUse=station?.status==="Disponível";
 const done=p.session.items.filter(i=>i.done).length;
 return <>
  <div className="live-demo">
   <div className="live-pane"><LiveNotices/>
   {!e?<div className="lv live-wait"><TrainingGuide day={day} preview={snapshot} sessions={p.history} session={p.session}/>
    <button className="lv-accent" onClick={()=>tab("Missões")}>Ver conquistas</button><button onClick={reset}>Recomeçar treino</button></div>:
    !canUse?<div className="lv live-wait"><b>{e.name} · Em manutenção</b><p>Confira as alternativas na ficha antes de continuar.</p><button className="lv-accent" onClick={()=>tab("Treino")}>Ver ficha</button><button onClick={()=>tab("Manutenção")}>Abrir revisões</button></div>:
    occupied?<div className="lv live-wait"><b>{e.name} · Em uso</b><p>Outra pessoa está usando o aparelho.</p><LiveTools machine={e.machineId} busy/>
    {waiting&&<button onClick={()=>write({id:waiting.id,action:"accept"})}>Simular aceite do colega</button>}
    {waiting?.partner&&<button onClick={()=>openPerson(waiting.partner)}>Ver pedido como {people.find(x=>x.id===waiting.partner)?.name}</button>}
    <button className="lv-accent" onClick={()=>release(e.machineId)}>Simular liberação</button>
    <button onClick={()=>tab("Treino")}>Ver opções de treino</button>
   </div>:!p.started||p.paused?<div className="lv live-wait"><b>{e.name}</b><p>{e.sets} séries de {e.reps} repetições · {e.kg} kg</p><button className="lv-accent" onClick={()=>activate(e)}>{p.started?"Retomar exercício":"Iniciar treino"}</button><button onClick={()=>tab("Treino")}>Ver ficha</button></div>:
   <SeriesPanel key={e.id} exercise={e} plan={p.training} profile={p.profile} station={station.name} usageId={"demo-"+p.id} sessions={[p.session,...p.history]} day={day} clock={clock} rest={rest} sounds={sounds}
    startRest={(label,seconds)=>{const now=Date.now();patch({rest:{label,seconds,end:now+seconds*1000}});tick(now)}} stopRest={()=>patch({rest:null})}
    saveSeries={async(plan,exercise,b)=>{
     if(b.op==="finish"){finish(exercise,b.feedback);return true}
     const items=p.session.items.map(item=>{
      if(item.id!==e.id)return item;
      const rounds=[...item.rounds];
      if(b.op==="set")rounds[b.index]=b.entry;
      return {...item,rounds,sets:rounds.length,feedback:b.feedback??item.feedback,kg:rounds.at(-1)?.kg??item.kg};
     });
     patch({session:{...p.session,items}});return true;
    }}/>}
    {e&&canUse&&!occupied&&p.started&&!p.paused&&<div className="lv lv-row live-switch">
     <button onClick={()=>patch({occupied:true,rest:null,requests:p.requests.filter(t=>t.machine!==e.machineId)})}>Simular aparelho ocupado</button>
     {!feed.data.requests.some(t=>t.incoming)&&<button onClick={()=>patch({requests:[...p.requests.filter(t=>!t.incoming),{machine:e.machineId,name:e.name,incoming:true,id:"in-"+p.id,state:"pending",kind:"share"}]})}>Simular pedido de colega</button>}
    </div>}
   </div>
   <div className="live-scene">
    <IsoMap room={room} stations={base.stations} busy={busy} selected={id} select={pick}/>
    <div className="lv lv-row live-maplink"><span>{room.name} · {done}/3 exercícios</span><button onClick={()=>tab("Editor")}><Map size={17}/>Editar planta</button></div>
    <div className="lv live-support"><h3>Visão do professor</h3><StaffFeed feed={staff} admin home snapshot={{...snapshot,occupied:busy,stations:base.stations}}/></div>
   </div>
  </div>
 </>
}
// A prévia é montada só no navegador para manter as datas locais e a versão offline idênticas.
const subscribe=()=>()=>{};
/** @param {{children?: import("react").ReactNode}} props */
export default function Demo({children}){
 const ready=useSyncExternalStore(subscribe,()=>true,()=>false);
 return ready?<main id="root" className="tribo-sample"><Scenario embedded={children}/></main>:null;
}
function Scenario({embedded}){
 const [snapshot,store]=useState({plan,version:1});
 const [detailFirst,backToStudent]=useState(false);
 const [page,go]=useState("Turma"),[days,select]=useState(30),[base,set]=useState(fixture),[motion,play]=useState(false),[msg,message]=useState("");
 const [people,save]=useState(()=>students.map(p=>makeDay(p,day,shift))),[selected,selectPerson]=useState("a1");
 const p=people.find(s=>s.id===selected),profile=rewards(p),{training,session}=p;
 const busy=Array.from(new Set(people.map(x=>x.occupied?current(x)?.machineId:holder(x)).filter(Boolean)));
 const others=people.filter(x=>x.id!==p.id);
 const own=holder(p),active=busy.filter(m=>m!==own);
 const planned=current(p)?.machineId;
 const focus=planned&&!active.includes(planned)&&base.stations.some(m=>m.id===planned&&m.status==="Disponível")?planned:undefined;
 const guide=smartNext(training,session,base.stations,active,focus);
 const patch=changes=>save(list=>list.map(x=>x.id===p.id?{...x,...changes}:x));
 function tab(name,detail=false){backToStudent(detail);go(name);play(false);message("");window.scrollTo(0,0)}
 function openPerson(id){selectPerson(id);tab("Live")}
 function selectExercise(i){const e=training.exercises[i];if(session.items[i].done){tab("Treino");return}if(e.id!==current(p)?.id)patch({index:i,paused:true,occupied:false,rest:null,requests:[]});tab("Live")}
 function activate(e){
  if(p.expires<day||!e||active.includes(e.machineId)||!base.stations.some(x=>x.id===e.machineId&&x.status==="Disponível"))return;
  const changed=current(p)?.id!==e.id;
  patch({index:training.exercises.indexOf(e),started:true,occupied:false,paused:false,...(changed?{requests:[],rest:null}:{})});tab("Live")
 }
 function release(machine){
  save(list=>list.map(x=>{
   if(current(x)?.machineId!==machine)return x;
   const waiting=x.occupied||x.id===p.id;
   return {...x,paused:!waiting,occupied:false,rest:null,requests:x.requests.filter(t=>t.kind!=="help"&&!t.incoming).map(t=>({...t,state:"free",partner:null}))};
  }));
 }
 function finish(e,feedback){
  if(!e||p.expires<day||active.includes(e.machineId)||!base.stations.some(m=>m.id===e.machineId&&m.status==="Disponível"))return;
  save(list=>list.map(x=>{
   if(x.id!==p.id){
    if(!x.occupied||current(x)?.machineId!==e.machineId)return x;
    return {...x,occupied:false,requests:x.requests.map(t=>({...t,partner:null,state:"free"}))};
   }
   const items=x.session.items.map(item=>{
    if(item.id!==e.id)return item;
    const rounds=[...item.rounds];
    if(page==="Treino")while(rounds.length<e.sets)rounds.push({kg:e.kg,reps:e.reps});
    return {...item,rounds,sets:rounds.length,done:true,feedback:feedback??item.feedback};
   });
   return {...x,started:true,paused:true,occupied:false,rest:null,requests:[],session:{...x.session,items}};
  }));
 }
 function reset(){
  const clean=makeDay(students[p.face],day,shift);
  patch({index:0,requests:[],started:false,occupied:false,paused:false,rest:null,session:{...clean.session,items:training.exercises.map(e=>({...e,rounds:[],done:false,sets:0}))}});
 }
 async function write(b){
  if(b.action==="fit")patch({fits:[...p.fits.filter(t=>t.machine!==b.machine),{machine:b.machine,...b.settings}]});
  else if(["take","done","accept","decline","dismiss"].includes(b.action)){
   const state=({take:"taken",done:"done",accept:"accepted",decline:"declined"})[b.action];
   save(list=>list.map(x=>({...x,requests:x.requests.flatMap(t=>t.id!==b.id?[t]:!state||t.incoming&&state==="declined"?[]:[{...t,state}])})));
  }else{
   const st=base.stations.find(m=>m.id===b.machine),partner=others.find(x=>holder(x)===b.machine);
   const item={machine:b.machine,name:st.name,area:st.area,kind:b.action,id:p.id+"-"+b.machine+"-"+b.action,created:new Date().toISOString(),state:"pending",partner:partner?.id};
   patch({requests:[...p.requests.filter(t=>t.machine!==b.machine||t.incoming),item],occupied:b.action!=="help"});
  }
  return true;
 }
 const incoming=people.flatMap(x=>x.requests.filter(t=>t.kind==="share"&&t.partner===p.id&&t.machine===own&&["pending","accepted"].includes(t.state)).map(t=>({...t,incoming:true})));
 const feed={sending:false,error:"",data:{requests:[...p.requests,...incoming],fits:p.fits},write,retry:()=>{}};
 const heat=base.stations.map((m,i)=>{const ms=Math.round(times[i]*days*4.71*3600000),n=Math.round(times[i]*days*(8+i*.3));return {id:m.id,ms,starts:n,duration:ms,complete:n,hour:shape.map(s=>ms/total*s)}}).sort((a,b)=>b.ms-a.ms);
 const dash={...base,busy,plan:snapshot.plan,days,from:shift(day,1-days),heat};
 const [stamp]=useState(()=>Date.now());
 const tv={day,stamp,plan:base.sign.map?snapshot.plan:null,busy,stations:base.stations,notice:base.sign.notice,promo:base.sign.promo,leaders:people.filter(x=>x.consent&&x.alias).map(x=>({alias:x.alias,points:rewards(x).balance})).sort((a,b)=>b.points-a.points),classes:[{name:"Funcional",start:18*60,day:shift(day,1)},{name:"Bike Indoor",start:19*60,day:shift(day,1)},{name:"Alongamento",start:20*60,day:shift(day,1)}],challenges:[{title:"Semana de movimento",metric:"Treinos",target:3,end:shift(day,4)}],portal:"https://tribodocorpo.tech/aluno"};
 const change=async b=>{
  let work=[...base.work],stations=structuredClone(base.stations),m=stations.find(m=>m.id===b.machine),sign=base.sign;
  if(b.action==="interval")m.interval=b.hours;
  if(b.action==="open"){work.unshift({...b,id:String(Date.now()),photo:false,blocked:b.kind==="defect"});m.nextCheck=b.due;if(b.kind==="defect")m.status="Em manutenção"}
  if(b.action==="block"){work=work.map(w=>w.id===b.order?{...w,blocked:true}:w);m.status="Em manutenção"}
  if(b.action==="close"){work=work.map(w=>w.id===b.order?{...w,...b,closed:day}:w);m.status="Disponível";m.hours=0;m.nextCheck=b.next}
  if(b.action==="screen")sign={...sign,...b};
  if(m?.status==="Em manutenção")save(list=>list.map(x=>current(x)?.machineId===m.id?{...x,paused:true,occupied:false,rest:null,requests:[]}:x));
  set({...base,work,stations,sign});return {};
 };
 return <><div className="demo-head"><div className="demo-logo"><span className="tr-brand" style={{backgroundImage:"url("+"/tribo-do-corpo.webp"+")"}} aria-hidden="true"/><div><b>Tribo do Corpo</b><span>Prévia interativa</span></div></div>
 <VisualOptions/><div className="demo-nav">{[["Turma",Users],["Live",Activity],["Mapa de calor",Flame],["Manutenção",Wrench],["Treino",Route],["Missões",Target],["TV",MonitorPlay]].map(([key,I])=><button key={key} aria-pressed={page===key} onClick={()=>tab(key)}><I/><span>{key==="Mapa de calor"?"Mapa":key==="Manutenção"?"Revisões":key}</span></button>)}<button aria-label="Restaurar demonstração" title="Restaurar demonstração" onClick={()=>location.reload()}><RotateCcw/></button></div><button className="demo-reset" aria-label="Reiniciar demonstração" onClick={()=>location.reload()}><RotateCcw/></button></div>
 {embedded}
 {["Live","Treino","Missões"].includes(page)&&<div className="tr-identity">
  <button className="tr-link" onClick={()=>tab("Turma",true)}><ArrowLeft/>Ficha</button>
  <Face n={p.face}/><div><b>{p.name}</b><small>{p.title} · {teachers.find(t=>t.id===p.teacher).name}</small></div>
  <select value={selected} aria-label="Trocar aluno" onChange={event=>{selectPerson(event.target.value);play(false);message("")}}>{people.map(x=><option value={x.id} key={x.id}>{x.name}</option>)}</select>
 </div>}
 {page==="Turma"?<Roster {...{detailFirst,people,p,day,patch,tab,selectPerson,profile,selectExercise}}/>:
 p.expires<day&&["Live","Treino"].includes(page)?<div className="lv live-wait"><b>Plano vencido</b><p>Abra a ficha de {p.name} e simule a reativação antes de iniciar o treino.</p><button onClick={()=>tab("Turma",true)}>Voltar à ficha</button></div>:
 page==="Live"?<SimulatedLive value={feed}><Showcase key={p.id+current(p)?.id} {...{p,people,tab,patch,write,feed,busy,base,snapshot,release,finish,reset,activate,openPerson}}/></SimulatedLive>:
 page==="Editor"?<div className="demo-editor"><div className="lv lv-row"><button onClick={()=>tab("Live")}>Voltar ao Live</button><span>Salvamento simulado nesta prévia</span></div><FloorEditor editor initial={snapshot} stations={base.stations} busy={busy} save={async (floor,v)=>{store({plan:floor,version:v+1});return {version:v+1}}}/></div>:page==="TV"?<div className="tv-wrap"><TVBoard data={tv} preview/></div>:page==="Missões"?<MissionPanel key={p.id} data={profile} openWallet={()=>message("Saldo de demonstração · "+profile.balance+" pontos no Tribo Rewards")} consent={async(enabled,alias)=>patch({alias,consent:enabled})}/>:page==="Treino"?<div className="st st-board demo-workout"><div className="st-title"><TriboArt scene="strength"/><div><small>Tribo Smart</small><h1>{training.name}</h1><p>{session.items.filter(i=>i.done).length} de 3 exercícios concluídos</p></div></div>
 <SimulatedLive value={feed}>
 <TrainingGuide key={p.id+guide.next?.id+snapshot.version} {...guide} preview={{...snapshot,occupied:busy}} stations={base.stations} own={own} busy={busy} sessions={p.history} day={day} session={session} showMotion={()=>play(true)} jump={()=>activate(guide.next)}/>
 </SimulatedLive>
 {motion&&guide.next&&<MotionDialog name={guide.next.name} profile={p.profile} movementId={guide.next.movementId} onClose={()=>play(false)}/>}
 <div className="st-actions">
 {guide.next&&<><button className="st-action" disabled={guide.waiting&&!guide.alternate} onClick={()=>activate(guide.next)}>Abrir no Live</button>
 <button disabled={guide.waiting&&!guide.alternate} onClick={()=>finish(guide.next)}>Simular conclusão</button></>}
 {guide.first&&base.stations.find(m=>m.id===guide.first.machineId)?.status==="Disponível"&&<button onClick={()=>guide.waiting?release(guide.first.machineId):patch({occupied:true,index:training.exercises.indexOf(guide.first),rest:null,requests:[]})}>{guide.waiting?"Simular liberação":"Simular aparelho ocupado"}</button>}
 <button onClick={reset}>Reiniciar treino</button></div>
 </div>:<StudioBoard page={page} data={dash} days={days} selectDays={select} go={tab} write={change} loading={false} screen={async()=>tv} refresh={()=>message("Dados simulados atualizados.")} goMap={()=>tab("Mapa de calor")}/>}
 {msg&&<p className="demo-msg">{msg}</p>}<footer className="demo-foot">Dados fictícios · As alterações duram até recarregar esta página. A prévia não acessa o banco da academia.</footer></>
}
