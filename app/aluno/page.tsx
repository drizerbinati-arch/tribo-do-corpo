"use client";
import {Illustration,usePageHistory} from "@/components/smart-ui";
import {LiveProvider,LiveTools,LiveNotices} from "@/components/tribo-live";
import {VisualOptions} from "@/components/visual-options";
import {RegistrationPanel} from "@/components/student-registration";
import {StudentSettings} from "@/components/machine-settings";
import {MachineMark} from "@/components/tribo-art";
import {preset} from "@/lib/floor-plan";
import {StudentMissions} from "@/components/smart-workout";
import {Target as MissionIcon} from "lucide-react";
import {FloorMap} from "@/components/floor-editor";
import {SuitePanel} from "@/components/tribo-suite";
import {useEffect,useRef,useState} from "react";
import {IdCard,FileText,ShoppingBag,QrCode,ScanLine,ChevronRight,Activity,Crown,Check,Clock,LogIn,LogOut,Trophy,Dumbbell,CalendarDays,Gift,ArrowLeft,RefreshCw,GraduationCap,ClipboardCheck,MessageCircle,Bell,Award,Fingerprint,Wallet,DoorOpen} from "lucide-react";
import type {Row,Student,Plan,Session,Assessment,Checkin,Machine} from "@/lib/gym";
import {today,prettyDate,weekdays,fmt,workoutProfile} from "@/lib/gym";
import {brl,type Usage,type Subscription,type Offer,type Settings,type Challenge} from "@/lib/club";
import {clubRequest,duration} from "@/components/club";
import {machineDirectory} from "@/lib/workspace";
import {motionFor,MotionDrawing,MotionDialog,ExerciseThumbnail} from "@/components/workout-motion";
import {Logout} from "@/components/logout";
import {Brand} from "@/components/brand";
import {PhysicalChart} from "@/components/gym-chart";
import {WorkoutPrintSheet} from "@/components/workout-print";
import {SeriesPanel,useRestSignal,type PanelControls} from "@/components/series-panel";
import {TrainingChart} from "@/components/training-chart";
import {BackToWorkout,WorkoutBar,useImmersive} from "@/components/workout-focus";
import {StudentWorkout,type RestTimer} from "@/components/student-workout";
import {MobileNav,type NavigationItem} from "@/components/mobile-nav";
import {StudentPay} from "@/components/tribo-pay";
import {StudentAccess} from "@/components/tribo-access";
import {PasskeySettings} from "@/components/passkeys";
import {StudentCard} from "@/components/student-card";
import {StudentContactPreferences} from "@/components/gym-relationships";
import {StudentAttendance} from "@/components/gym-attendance";
import {PhotoComparison} from "@/components/assessment-photos";
import {MachineAccess} from "@/components/machine-access";
import {stationCode,type ScanMethod} from "@/lib/machine-access";
import {StudentAgenda} from "@/components/gym-agenda";
import {useRewardsWallet,RewardsShortcut,StudentRewards} from "@/components/rewards";
import {useStudentEvolution,EvolutionShortcut,StudentEvolution} from "@/components/evolution";
import {usePortalPwa,PortalHome,PortalNotices,SyncBanner,detachPush} from "@/components/portal-pwa";
import {enqueue,listPending,removePending,overlaySeries,type PendingSeries} from "@/lib/series-outbox";
type PortalTab="Meu cadastro"|"Missões"|"Treino"|"Aparelhos"|"Evolução"|"Cartão"|"Ranking"|"Meu plano"|"Agenda"|"Frequência"|"Contato"|"Avisos"|"Níveis"|"Rewards"|"Segurança"|"Pagamentos"|"Acesso"|"Documentos"|"Aulas"|"Loja";
const portalNav:NavigationItem<PortalTab>[]=[
 {group:"Treino e evolução",key:"Treino",label:"Treino",icon:Dumbbell},
 {group:"Treino e evolução",key:"Aparelhos",label:"Aparelhos",icon:QrCode},
 {group:"Treino e evolução",key:"Evolução",label:"Evolução",icon:Activity},
 {group:"Academia",key:"Cartão",label:"Meu QR",icon:ScanLine},
 {group:"Treino e evolução",key:"Níveis",label:"Meu nível",icon:Award,description:"Tribo Evolution, conquistas e níveis"},
 {group:"Benefícios",key:"Missões",label:"Missões",icon:MissionIcon,description:"Medalhas, recordes e Tribo TV"},
 {group:"Benefícios",key:"Rewards",label:"Rewards",icon:Gift,description:"Carteira de pontos e recompensas"},
 {group:"Minha conta",key:"Avisos",label:"Avisos",icon:Bell,description:"Lembretes e notificações"},
 {group:"Treino e evolução",key:"Frequência",label:"Frequência",icon:ClipboardCheck,description:"Histórico de presença e check-in"},
 {group:"Minha conta",key:"Meu cadastro",label:"Meu cadastro",icon:IdCard,description:"Matrícula, contato, plano e professores"},
 {group:"Minha conta",key:"Contato",label:"Contato",icon:MessageCircle,description:"WhatsApp e autorizações"},
 {group:"Academia",key:"Agenda",label:"Agenda",icon:CalendarDays,description:"Seus atendimentos e confirmações"},
 {group:"Benefícios",key:"Ranking",label:"Ranking",icon:Trophy,description:"Sua posição e desafios"},
 {group:"Academia",key:"Acesso",label:"Acesso",icon:DoorOpen,description:"QR temporário para entrar e sair"},
 {group:"Minha conta",key:"Documentos",label:"Documentos",icon:FileText,description:"Leia e aceite documentos"},
 {group:"Academia",key:"Aulas",label:"Aulas",icon:CalendarDays,description:"Reservas de aulas coletivas"},
 {group:"Benefícios",key:"Loja",label:"Loja",icon:ShoppingBag,description:"Produtos da academia"},
 {group:"Minha conta",key:"Pagamentos",label:"Pagamentos",icon:Wallet,description:"Mensalidades e códigos Pix"},
 {group:"Minha conta",key:"Segurança",label:"Segurança",icon:Fingerprint,description:"Login por digital e chaves de acesso"},
 {group:"Minha conta",key:"Meu plano",label:"Meu plano",icon:CalendarDays,description:"Assinatura e benefícios"}
];
type Portal={admin:boolean;offlineScope?:string;publicOrigin?:string;student:Student;teachers?:string[];rows:Row[];machines:Pick<Machine,"id"|"name"|"area"|"status"|"specs"|"imageKey">[];usage:Usage[];occupied:string[];sub?:Subscription;offer?:Offer;settings:Settings;ranking:{position:number;name:string;points:number;isMe:boolean}[];challenges:Challenge[];awards:{month:string;position:number;prize:string;delivered:boolean}[]};
function MachineBrief({student,plan,exercise:e,station}:{station:string;student:Student;plan:Plan;exercise:Plan["exercises"][number]}){
 const [motion,setMotion]=useState(false);
 const profile=workoutProfile(student.illustrationProfile,plan.illustrationProfile);
 return <section className="machine-brief" aria-label="Exercício previsto">
   <ExerciseThumbnail movementId={e.movementId} station={station} profile={profile} name={e.name} onClick={()=>setMotion(true)}/>
   <div><strong>{e.name}</strong><p>{e.sets} × {e.reps} · {fmt(e.kg,1)} kg</p>
     {motionFor(e.name,station,e.movementId)&&<button type="button" className="textbtn" onClick={()=>setMotion(true)}>Ver movimento <ChevronRight size={14}/></button>}
   </div>
   {motion&&<MotionDialog movementId={e.movementId} station={station} profile={profile} name={e.name} guide={e.guide} onClose={()=>setMotion(false)}/>}
 </section>;
}
export default function StudentPortal(){
 const [serverInfo,setInfo]=useState<Portal|null>(null),[sid,setSid]=useState(""),[machine,setMachine]=useState(""),[tag,setTag]=useState(""),[tab,setTab]=useState<PortalTab>("Treino"),[busy,setBusy]=useState(false),[error,setError]=useState(""),[message,setMessage]=useState(""),[clock,setClock]=useState(Date.now()),[loaded,setLoaded]=useState(false);
 usePageHistory(tab,!!serverInfo,t=>{if(portalNav.some(v=>v.key===t))navigateTab(t as PortalTab)});
 const [source,readBy]=useState<ScanMethod>("Lista");
 const actionLock=useRef(false),refreshId=useRef(0);
 const [pendingSeries,setPending]=useState<PendingSeries[]>([]),[syncConflict,setSyncConflict]=useState("");
 const conflictRef=useRef("");
 const screen=useImmersive();
 const visitId=serverInfo&&!serverInfo.admin&&!serverInfo.student.demo?serverInfo.student.id:"";
 useEffect(()=>{
   if(!visitId)return;
   let finished=false;
   const ctrl=new AbortController();
   function visit(){
    if(finished||!navigator.onLine)return;
    void fetch("/api/journey",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({kind:"visit"}),signal:ctrl.signal})
     .then(res=>{finished=res.ok}).catch(()=>{});
   }
   visit();window.addEventListener("online",visit);
   return()=>{ctrl.abort();window.removeEventListener("online",visit)};
 },[visitId]);
 const outbox=serverInfo?.offlineScope;
 const evolution=useStudentEvolution(serverInfo&&!serverInfo.student.demo?serverInfo.student.id:undefined);
 const rewards=useRewardsWallet(serverInfo&&!serverInfo.student.demo?serverInfo.student.id:undefined,!!serverInfo?.admin);
 const completedToday=serverInfo?.rows.filter(r=>r.data.kind==="session"&&r.data.date===today()&&r.data.items.length>0&&r.data.items.every(i=>i.done)).length;
 const previousCompleted=useRef<{id:string;count:number}|null>(null);
 useEffect(()=>{
   if(!serverInfo||serverInfo.admin||serverInfo.student.demo||completedToday===undefined)return;
   const previous=previousCompleted.current;previousCompleted.current={id:serverInfo.student.id,count:completedToday};
   if(previous?.id===serverInfo.student.id&&completedToday>previous.count&&rewards.wallet?.config.active)void rewards.refresh();
 },[serverInfo?.student.id,completedToday]);
 const pwa=usePortalPwa(!!serverInfo&&!serverInfo.admin,outbox);
 const info=serverInfo?{...serverInfo,rows:overlaySeries(serverInfo.rows,serverInfo.machines,pendingSeries.filter(c=>c.offlineScope===outbox))}:null;
 function readPending(scope=outbox){try{return scope?listPending(localStorage,scope):[]}catch{return []}}
 function updatePending(scope=outbox){const q=readPending(scope);setPending(q);return q}
 function stopSync(reason:string){conflictRef.current=reason;setSyncConflict(reason)}
 async function syncPending(force=false){
   if(!outbox||actionLock.current||!navigator.onLine||conflictRef.current&&!force)return;
   let queue=updatePending();if(!queue.length)return;
   actionLock.current=true;refreshId.current++;setBusy(true);stopSync("");
   try{
     // Replay in original order. An idempotency receipt covers a response lost after commit.
     for(const c of queue){
       const {created:_created,label:_label,...body}=c;
       let r:Response;
       try{r=await fetch("/api/club",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body),signal:AbortSignal.timeout(12000)})}
       catch{break}
       if(!r.ok){
         if(r.status>=400&&r.status<500&&r.status!==429){
           const d=await r.json().catch(()=>({}));stopSync(d.error||"A ficha mudou. Confira as séries guardadas antes de continuar.");
         }
         break;
       }
       // Keep the accepted series visible, including when the subsequent refresh fails.
       setInfo(old=>old?.offlineScope===outbox?{...old,rows:overlaySeries(old.rows,old.machines,[c])}:old);
       try{removePending(localStorage,c)}catch{stopSync("Não foi possível atualizar os registros locais. Tente novamente.");break}
       updatePending();
     }
     if(!readPending().length){setMessage("Séries sincronizadas.");void pwa.refresh()}
     if(navigator.onLine&&!conflictRef.current)await refresh();
   }finally{actionLock.current=false;setBusy(false)}
 }
 useEffect(()=>{
   if(!outbox)return;
   updatePending();
   const update=()=>{updatePending();if(!document.hidden)void syncPending()};
   const ticker=setInterval(update,10000);
   window.addEventListener("online",update);window.addEventListener("storage",update);
   document.addEventListener("visibilitychange",update);
   void syncPending();
   return()=>{clearInterval(ticker);window.removeEventListener("online",update);window.removeEventListener("storage",update);document.removeEventListener("visibilitychange",update)};
 },[outbox]);
 async function discardPending(){
   if(actionLock.current||!confirm("Descartar as séries pendentes salvas neste dispositivo? Os registros já confirmados no servidor não serão apagados."))return;
   try{for(const c of readPending())removePending(localStorage,c);updatePending();stopSync("");await refresh()}
   catch{setError("Não foi possível remover as pendências.")}
 }

 const [rest,setRest]=useState<RestTimer|null>(null);
 const sounds=useRestSignal(rest,clock);
 const [printPlan,setPrintPlan]=useState<Plan|null>(null);
 useEffect(()=>{if(printPlan){window.print();setPrintPlan(null)}},[printPlan]);
 function startRest(label:string,seconds:number){if(seconds>0){const now=Date.now();setClock(now);setRest({label,seconds,end:now+seconds*1000})}}
 const [onlyPlan,setOnlyPlan]=useState(false);
 const [search,setSearch]=useState(""),[choice,setChoice]=useState<string|null>(null),[pick,setPick]=useState(""),[free,setFree]=useState(false);
 async function refresh(student=sid){
  const request=++refreshId.current;
  try {
    const u=new URL("/api/club",window.location.origin);
    u.searchParams.set("portal","1");
    if(student)u.searchParams.set("student",student);
    const r=await fetch(u,{cache:"no-store"});
    const d=await r.json() as Portal & {error?:string};
    if(request!==refreshId.current)return false;
    if(r.status===401||r.status===403){
      setInfo(null);
      const auth=await fetch("/api/auth",{cache:"no-store"});
      if(auth.status===401){
        try{sessionStorage.setItem("tribo-return",location.pathname+location.search)}catch{}
        const original=new URL(location.href).searchParams.get("machine");
        location.replace(original?"/login?machine="+encodeURIComponent(original):"/login");return false;
      }
    }
    if(!r.ok)throw Error(d.error||"Não foi possível abrir o portal.");
    setInfo(d);
    if(d.offlineScope!==outbox){stopSync("");if(d.offlineScope)updatePending(d.offlineScope);else setPending([])}
    setClock(Date.now());setError("");return true;
  }catch(e){
    if(request===refreshId.current)setError(e instanceof TypeError?"Não foi possível atualizar o portal. Verifique a conexão.":(e as Error).message);
    return false;
  }finally{if(request===refreshId.current)setLoaded(true)}
 }
 useEffect(()=>{
  const u=new URL(window.location.href);
  let student=u.searchParams.get("student")||"";
  if(!student)try{student=localStorage.getItem("pulso-aluno")||""}catch{}
  const m=u.searchParams.get("machine")||"";
  setSid(student);setMachine(m);setTag(m);if(m){readBy("Link");setTab("Aparelhos")}else if(u.searchParams.get("tab")==="avisos")setTab("Avisos")
  void refresh(student);
  return()=>{refreshId.current++};
 },[]);
 const tracking=!!(rest||info?.usage.some(u=>!u.ended));
 useEffect(()=>{
  if(!tracking)return;
  const t=setInterval(()=>setClock(Date.now()),1000);
  return()=>clearInterval(t);
 },[tracking]);
 useEffect(()=>{
  if(!loaded)return;
  const update=()=>{if(!actionLock.current&&document.visibilityState==="visible"&&navigator.onLine)void refresh(sid)};
  const timer=setInterval(update,20000);
  document.addEventListener("visibilitychange",update);
  return()=>{clearInterval(timer);document.removeEventListener("visibilitychange",update)};
 },[loaded,sid]);
 useEffect(()=>{
  if(!message)return;
  const t=setTimeout(()=>setMessage(""),4500);
  return()=>clearTimeout(t);
 },[message]);
 async function act(action:Record<string,unknown>,msg:string){if(actionLock.current)return false;
 if(readPending().length){setError("Sincronize as séries pendentes antes de iniciar, concluir ou alterar outro registro.");return false}
 if(!navigator.onLine){setError("Reconecte-se à internet para realizar esta ação.");return false}actionLock.current=true;refreshId.current++;setBusy(true);setError("");setMessage("");try{await clubRequest({...action,studentId:info?.student.id||sid});const refreshed=await refresh();if(!refreshed&&["series","start","end"].includes(String(action.action))){setError("Registro salvo no servidor. Atualize a página antes de continuar.");return false}setMessage(refreshed?msg:"Registro salvo. Atualize a página para conferir.");return true;}catch(e){if(["series","start","end"].includes(String(action.action)))await refresh();setError((e as Error).message);return false;}finally{actionLock.current=false;setBusy(false);}}
 if(!info)return <main className="portal"><header className="portal-brand"><Brand/></header><section className="card club-panel"><h1>Portal do aluno</h1><p>{error||"Carregando seu perfil…"}</p>{loaded&&<><p className="helper">Entre com a conta vinculada pela academia. Caso seja administrador, abra o portal a partir do aluno selecionado.</p><div className="club-actions"><a className="btn lime" href="/login">Entrar</a><a className="btn outline" href="/">Voltar à administração</a></div></>}</section></main>;
 const data=info.rows.map(r=>r.data),plans=data.filter((e):e is Plan=>e.kind==="plan"),sessions=data.filter((e):e is Session=>e.kind==="session"),checks=data.filter((e):e is Checkin=>e.kind==="checkin"),assess=data.filter((e):e is Assessment=>e.kind==="assessment").sort((a,b)=>a.date.localeCompare(b.date)),active=info.usage.find(u=>!u.ended),selected=info.machines.find(m=>m.id===machine),latest=assess.at(-1);
 const todayKey=today();
 const points=info.ranking.find(r=>r.isMe);const checked=checks.some(c=>c.date===todayKey);const days=plans.filter(p=>p.days.includes(weekdays(todayKey)));const workout=days.length?days:plans;
 const currentMachine=info.machines.find(m=>m.id===active?.machineId);
 const target=active?.machineId??selected?.id;
 const matching=!target?[]:plans.flatMap(p=>p.exercises.filter(e=>e.machineId===target).map(e=>({p,e,key:JSON.stringify([p.id,e.id])})))
 const availableExercises=matching.filter(x=>!sessions.some(s=>s.date===(active?.day||todayKey)&&s.planId===x.p.id&&s.items.some(i=>i.id===x.e.id&&i.done)));
 const scheduled=availableExercises.filter(x=>workout.includes(x.p));
 const pending=scheduled.length?scheduled:availableExercises;
 const needsChoice=!active?.usageOnly&&!active?.planId&&availableExercises.length>0&&choice!==""&&((choice===null&&pending.length>1)||(!!choice&&!availableExercises.some(x=>x.key===choice)));
 const linked=active?.usageOnly?undefined:active?.planId?matching.find(x=>x.p.id===active.planId&&x.e.id===active.exerciseId):availableExercises.find(x=>x.key===choice)??(choice===null&&pending.length===1?pending[0]:undefined)
 const remaining=active?Math.max(0,Math.ceil((active.started+info.settings.minSeconds*1000-clock)/1000)):0
 const plan=plans.find(p=>p.id===pick)??workout[0]
 function navigateTab(t:PortalTab){if(t==="Treino")screen.enter();else screen.exit();if(t==="Níveis")void evolution.refresh();if(t==="Rewards")void rewards.refresh();setTab(t);setMessage("");window.scrollTo({top:0,behavior:"instant"})}
 function selectMachine(id:string,way:ScanMethod="Lista"){if(id)screen.enter();else screen.exit();readBy(way);setMachine(id);setTag(way==="Lista"?"":id);setChoice(null);setTab("Aparelhos");setError("");setMessage("");history.replaceState(null,"",location.pathname+(info?.admin&&sid?"?student="+encodeURIComponent(sid):""));window.scrollTo(0,0)}
 function showDirectory(){setOnlyPlan(false);setFree(false);setSearch("");selectMachine("");requestAnimationFrame(()=>document.querySelector<HTMLInputElement>(".machine-options input")?.focus({preventScroll:true}))}
 const state=(m:Portal["machines"][number])=>info.occupied.includes(m.id)?"Em uso":m.status
 const todaysSession=sessions.find(s=>s.date===todayKey&&s.planId===plan?.id);
 const directory=tab==="Aparelhos"&&!active&&!selected?
   machineDirectory(info.machines,info.occupied,plan,todaysSession,search,free,onlyPlan):null;
 const previewProfile=workoutProfile(info.student.illustrationProfile,plan?.illustrationProfile);
 const exerciseSelector=!active?.usageOnly&&!active?.planId&&availableExercises.length>0&&<label className="fit-link">Exercício da ficha<select value={needsChoice?"?":linked?.key||""} onChange={ev=>setChoice(ev.target.value)}>
   {needsChoice&&<option disabled value="?">Escolha um exercício</option>}
   {availableExercises.map(x=><option key={x.key} value={x.key}>{x.p.name} · {x.e.name}</option>)}
   <option value="">Registrar somente o uso</option>
 </select></label>;
 const canUse=info!.admin||info!.offer?.equipment!==false;
 const canStart=canUse&&info!.sub?.status!=="Pausado";
 const access=info.machines.length>0&&(canStart||!!active)?<MachineAccess busy={busy} origin={info.publicOrigin} active={active?.machineId} machines={info.machines}
   onList={active?undefined:showDirectory} onSelect={(id,kind)=>{selectMachine(id,kind);if(active)requestAnimationFrame(()=>document.querySelector(".ma-current")?.scrollIntoView({block:"start"}))}}/>:null;
 const blocked=!canUse?"Seu plano não inclui aparelhos conectados. Você pode registrar as séries na ficha.":"Seu plano está pausado. Procure a recepção.";
 const blockedStation=selected&&state(selected)!=="Disponível";
 const blockedExercise=linked?.p.id===plan?.id?linked?.e:!needsChoice?plan?.exercises.find(e=>e.machineId===selected?.id&&!todaysSession?.items.some(i=>i.id===e.id&&i.done)):undefined;
 const alternate=blockedStation&&plan?.exercises.find(e=>e.id===blockedExercise?.alternativeId&&e.machineId!==selected?.id&&(!e.machineId||info!.machines.some(m=>m.id===e.machineId&&state(m)==="Disponível"))&&!todaysSession?.items.some(i=>i.id===e.id&&i.done));
 const controls:PanelControls={busy,clock,rest,sounds,error,syncMessage:pendingSeries.length?syncConflict||"Séries guardadas neste aparelho. Sincronize antes de concluir.":!pwa.online?"Sem conexão. As séries podem ser registradas localmente.":undefined,startRest,stopRest:()=>setRest(null),
  async saveSeries(p,e,change,usageId){
    const date=usageId&&active?active.day:todayKey;
    const version=info!.rows.find(r=>r.data.kind==="session"&&r.data.date===date&&r.data.planId===p.id)?.version??0;
    if(change.op==="set"&&outbox){
      if(actionLock.current||conflictRef.current){setError("Resolva a pendência de sincronização antes de registrar mais séries.");return false}
      const queue=readPending();if(queue.length>=100){setError("Há muitas séries pendentes. Sincronize antes de continuar.");return false}
      const localRows=overlaySeries(serverInfo!.rows,info!.machines,queue);
      const localVersion=localRows.find(r=>r.data.kind==="session"&&r.data.date===date&&r.data.planId===p.id)?.version??0;
      if(localVersion!==version){updatePending();setError("As séries mudaram neste dispositivo. Confira a sequência e tente novamente.");return false}
      const c:PendingSeries={action:"series",offlineScope:outbox,requestId:crypto.randomUUID(),planId:p.id,exerciseId:e.id,usageId,change,date,version,planVersion:serverInfo!.rows.find(r=>r.data.kind==="plan"&&r.data.id===p.id)?.version??0,created:Math.max(Date.now(),(queue.at(-1)?.created??0)+1),label:e.name};
      try{enqueue(localStorage,c)}catch{
        if(!navigator.onLine||queue.length){setError("Não foi possível guardar a série neste dispositivo. Libere espaço ou reconecte-se.");return false}
        return await act({action:"series",planId:p.id,exerciseId:e.id,usageId,change,date,version},"Série registrada.");
      }
      updatePending();setError("");setMessage("");void syncPending();return true;
    }
    const ok=await act({action:"series",planId:p.id,exerciseId:e.id,usageId,change,date,version},
      change.op==="finish"?"Exercício registrado.":change.op==="feedback"?"Relato enviado à equipe.":"");
    if(ok&&change.op==="finish"&&usageId){
      setChoice(null);setMachine("");setTag("");setPick(p.id);setTab("Treino");
      history.replaceState(null,"",location.pathname+(info!.admin&&sid?"?student="+encodeURIComponent(sid):""));
      window.scrollTo(0,0);
    }
    return ok;
  }
 };
 const alreadyDone=linked&&sessions.some(s=>s.planId===linked.p.id&&s.date===(active?.day||todayKey)&&s.items.some(i=>i.id===linked.e.id&&i.done));
 const portalTitles:Record<PortalTab,string>={"Meu cadastro":"Meu cadastro",Missões:"Minhas missões",Treino:"Olá, "+info.student.name.split(" ")[0]+"!",Aparelhos:"Aparelhos",Evolução:"Minha evolução",Cartão:"Meu cartão",Ranking:"Ranking",Agenda:"Minha agenda",Frequência:"Minha frequência",Contato:"Contato e preferências",Avisos:"Meus avisos",Níveis:"Tribo Evolution",Rewards:"Tribo Rewards",Segurança:"Segurança da conta",Documentos:"Meus documentos",Aulas:"Aulas coletivas",Loja:"Loja da academia",Pagamentos:"Tribo Pay",Acesso:"Tribo Access","Meu plano":"Meu plano"};
 const inWorkout=(tab==="Treino"&&!!plan)||(tab==="Aparelhos"&&!!(active||selected));
 const immersive=inWorkout&&screen.focused;
 const activePlan=tab==="Aparelhos"&&linked?linked.p:plan;
 return <LiveProvider key={info.student.id} enabled={!info.admin&&!info.student.demo}><main className={"portal student-portal"+(immersive?" jr-focus":"")}>
 {immersive?<WorkoutBar plan={activePlan} session={sessions.find(s=>s.planId===activePlan?.id&&s.date===(active?.day||todayKey))}
   device={tab==="Aparelhos"?(currentMachine||selected)?.name:undefined} enter={screen.enter}
   back={tab==="Aparelhos"?()=>navigateTab("Treino"):undefined} exit={()=>{screen.exit();window.scrollTo(0,0)}}/>:null}
 {!immersive&&<>
 <header className="portal-top"><div className="portal-brand"><Brand/></div><div className="club-actions">{info.admin&&<a className="btn outline compact" href="/"><ArrowLeft size={16}/> Administração</a>}{!info.admin&&<button className="pwa-bell" aria-label={"Avisos, "+pwa.unread+" não lidos"} onClick={()=>navigateTab("Avisos")}><Bell size={21}/>{pwa.unread>0&&<b>{Math.min(pwa.unread,99)}</b>}</button>}<VisualOptions items={["Agenda","Frequência","Ranking","Contato","Loja","Meu plano","Cartão","Avisos"]} home={tab==="Treino"} scope={info.student.id} jump={k=>navigateTab(k as PortalTab)}/><Logout beforeLogout={info.admin?undefined:async()=>{if(actionLock.current)return false;if(readPending().length&&!confirm("Há séries não sincronizadas. Ao sair, elas serão descartadas deste dispositivo. Deseja sair mesmo assim?"))return false;await detachPush();return true}} afterLogout={()=>{for(const c of readPending())removePending(localStorage,c)}}/></div></header>
 {info.admin&&<div className="portal-preview">Prévia administrativa do portal de {info.student.name}. Os registros efetuados aqui são reais.</div>}
 <MobileNav items={portalNav.filter(t=>t.key!=="Missões"||(!info.admin&&!info.student.demo))} primary={["Treino","Aparelhos","Evolução","Cartão"]} desktop desktopPrimary={["Treino","Aparelhos","Evolução","Acesso","Aulas","Pagamentos"]} current={tab} onSelect={navigateTab}/>
 <div className="portal-context"><div>
    {info.offer?.vip&&tab==="Treino"&&<span className="portal-vip"><Crown size={15}/> Membro VIP</span>}
    <h1>{portalTitles[tab]}</h1>
    {tab==="Treino"&&info.student.goal&&<p>{info.student.goal}</p>}
  </div>
  {tab==="Treino"&&info.offer?.ranking!==false&&<button onClick={()=>navigateTab("Ranking")} aria-label={"Ranking, "+(points?.points||0)+" pontos no mês"}><Trophy size={18}/><strong>{points?.points||0} pts</strong><ChevronRight size={15}/></button>}</div>
 </>}
 {inWorkout&&!immersive&&<BackToWorkout enter={screen.enter}/>}
 {immersive&&info.admin&&<div className="portal-preview">Prévia administrativa de {info.student.name} · Os registros são reais.</div>}
 {!info.admin&&<><SyncBanner online={pwa.online} pending={pendingSeries} blocked={syncConflict} retry={()=>void syncPending(true)} discard={()=>void discardPending()} busy={busy}/>{pwa.status&&<p className="pwa-toast" role="status">{pwa.status}</p>}</>}
 {error&&<p className="formerror portal-error" role="alert">{error}<button className="textbtn" onClick={()=>setError("")}>Fechar</button></p>}{message&&<p className="club-success portal-feedback" role="status"><Check size={16}/>{message}</p>}
 <div id="lv-quick-host"/>
 <LiveNotices open={active?undefined:machineId=>{void refresh();selectMachine(machineId)}}/>
 {active&&tab!=="Aparelhos"&&<button className="fit-live" onClick={()=>selectMachine(active.machineId)}><Clock size={20}/><b>{currentMachine?.name} · {duration(active.started,clock)}</b> Retomar <ChevronRight size={18}/></button>}
 {tab==="Treino"&&!info.admin&&!info.student.demo&&(()=>{
  const m=info.sub||info.student.membership;
  const paused=m?.status==="Pausado",pending=m?.status==="Pendente"||!!m?.due&&m.due<todayKey;
  return paused||pending?<div className="portal-membership-note" role="status"><Wallet size={20}/><div><strong>{paused?"Plano pausado":"Confira sua mensalidade"}</strong><small>{paused?"Fale com a recepção para regularizar.":m?.due?"Vencimento: "+prettyDate(m.due,true):"Há uma pendência no plano."}</small></div><button className="btn outline compact" onClick={()=>navigateTab(paused?"Contato":"Pagamentos")}>{paused?"Contato":"Pagamentos"}</button></div>:null;
 })()}
 {!immersive&&tab==="Treino"&&!info.admin&&<div className="portal-quick-actions" aria-label="Serviços rápidos">{portalNav.filter(t=>["Acesso","Aulas","Pagamentos","Documentos"].includes(t.key)).map(t=><button key={t.key} onClick={()=>navigateTab(t.key)}><span><t.icon size={21}/></span><strong>{t.key==="Acesso"?"Entrada":t.label}</strong></button>)}</div>}
 {tab==="Treino"&&<StudentWorkout focusWorkout={screen.enter} allowEquipment={canStart} controls={controls} key={info.student.id} date={today()} scanner={!active?access:null} studentProfile={info.student.illustrationProfile} onPrint={plan?()=>setPrintPlan(plan):undefined} plans={plans} plan={plan} sessions={sessions} machines={info.machines} occupied={info.occupied} activeMachine={active?.machineId} busy={busy} checked={checked} clock={clock} rest={rest}
 choose={setPick}
 checkIn={()=>void act({action:"presence"},"Presença registrada.")}
 openMachine={(machineId,planId,exerciseId)=>{if(active){selectMachine(active.machineId);return}selectMachine(machineId);setChoice(JSON.stringify([planId,exerciseId]));setPick(planId)}}
 record={(planId,exerciseId,kg,sets,reps,done)=>act({action:"session",planId,exerciseId,kg,sets,reps,done},done?"Exercício registrado.":"Exercício reaberto.")}
 startRest={startRest} stopRest={()=>setRest(null)}/>}
 {!immersive&&tab==="Treino"&&!info.admin&&<><h2 className="portal-section-heading">Minha atividade</h2><PortalHome pwa={pwa} checks={checks} day={todayKey} openNotices={()=>navigateTab("Avisos")} openAttendance={()=>navigateTab("Frequência")}/></>}
 {tab==="Missões"&&!info.admin&&!info.student.demo&&<StudentMissions refreshRewards={rewards.refresh} openWallet={()=>navigateTab("Rewards")}/>}
 {!immersive&&tab==="Treino"&&!info.admin&&!info.student.demo&&<div className="st st-entry"><button onClick={()=>navigateTab("Missões")}><MissionIcon/>Missões, medalhas e recordes<ChevronRight/></button></div>}
 {!immersive&&tab==="Treino"&&!info.student.demo&&<div className="portal-achievements"><EvolutionShortcut state={evolution} open={()=>navigateTab("Níveis")}/><RewardsShortcut state={rewards} open={()=>navigateTab("Rewards")}/></div>}
 {!immersive&&tab==="Treino"&&<section className="card portal-support">
   <div><GraduationCap size={22}/><div><h2>{info.teachers?.length===1?"Meu professor":"Equipe de treino"}</h2>
   <p>{info.teachers?.length?info.teachers.join(" · "):"Conte com os professores da academia."}</p></div></div>
   <div>{portalNav.filter(t=>["Meu cadastro","Agenda","Frequência","Contato","Segurança","Loja"].includes(t.key)).map(t=>
     <button key={t.key} onClick={()=>navigateTab(t.key)}><t.icon size={18}/>{t.label}<ChevronRight size={16}/></button>)}</div>
 </section>}
 {(["Documentos","Aulas","Loja"] as PortalTab[]).includes(tab)&&(info.admin?<section className="card club-panel"><p>Esta área está disponível na conta do próprio aluno.</p></section>:<SuitePanel key={tab+info.student.id} module={tab==="Documentos"?"sign":tab==="Aulas"?"classes":"store"} onChange={()=>void refresh()}/>)}
 {tab==="Pagamentos"&&(info.admin?<section className="card club-panel"><p>O aluno deve entrar na própria conta para consultar cobranças.</p></section>:<StudentPay key={info.student.id}/>)}
 {tab==="Acesso"&&(info.admin?<section className="card club-panel"><p>O QR temporário é gerado somente na conta do próprio aluno.</p></section>:<StudentAccess key={info.student.id}/>)}
 {tab==="Segurança"&&(info.admin?<section className="card club-panel"><h2>Segurança da conta</h2><p>O aluno deve acessar sua própria conta para cadastrar as chaves de acesso.</p></section>:<PasskeySettings key={info.student.id}/>)}
 {tab==="Níveis"&&(info.student.demo?<section className="card club-panel"><h2>Tribo Evolution</h2><p>Esta área é disponível para alunos cadastrados.</p></section>:<StudentEvolution state={evolution}/>)}
 {tab==="Rewards"&&(info.student.demo?<section className="card club-panel"><p>Área disponível para alunos cadastrados.</p></section>:<StudentRewards key={info.student.id} state={rewards} onNotice={()=>void pwa.refresh()}/>)}
 {tab==="Avisos"&&(info.admin?<section className="card club-panel"><h2>Portal do aluno</h2><p>Os avisos e as preferências de notificação estão disponíveis na conta do próprio aluno.</p></section>:<PortalNotices pwa={pwa} onNavigate={navigateTab}/>)}
 {tab==="Meu cadastro"&&<section className="jr rg-portal"><RegistrationPanel key={info.student.id} student={info.student} coaches={info.teachers??[]} view={info.admin?"preview":"portal"} day={today()} plan={()=>navigateTab("Meu plano")} account={info.admin?undefined:()=>navigateTab("Segurança")}/></section>}
 {tab==="Contato"&&<StudentContactPreferences key={info.student.id} studentId={info.student.id} preview={info.admin}/>}
 {tab==="Frequência"&&<StudentAttendance key={info.student.id} studentId={info.student.id} preview={info.admin} onCard={()=>navigateTab("Cartão")} onCheckIn={()=>act({action:"presence"},"Presença registrada.")} busy={busy}/>}
 {tab==="Agenda"&&<StudentAgenda key={info.student.id} studentId={info.student.id} preview={info.admin}/>}
 {tab==="Cartão"&&<StudentCard key={info.student.id} studentId={info.student.id} name={info.student.name}/>}
 {tab==="Aparelhos"&&<>
 {active?<section className="card fit-list ma-current">
 <div className="fit-head"><span>EM USO · {currentMachine?.area}</span><h2>{currentMachine?.name||"Aparelho"}</h2><strong className="fit-time">{duration(active.started,clock)}</strong></div>
 {tag&&tag!==active.machineId?<div className="club-panel"><p role="alert">Esta etiqueta não corresponde ao aparelho em uso. Leia a etiqueta de {currentMachine?.name} ou volte ao uso atual.</p><button className="btn outline" onClick={()=>selectMachine(active.machineId)}>Voltar ao uso atual</button></div>:<div className="club-panel">
 <p className="helper">{tag===active.machineId?"Aparelho confirmado. ":"Presença confirmada. "}{linked&&!alreadyDone?"Registre as séries e confirme a conclusão para liberar o aparelho.":"Confira os dados e confirme a finalização."}</p>
 {exerciseSelector}
 {(!linked||alreadyDone)&&<LiveTools spec={currentMachine?.specs} key={active.id} machine={active.machineId} active/>}
 {linked&&!alreadyDone?<SeriesPanel {...controls} key={active.id+linked.key} day={active.day} plan={linked.p} exercise={linked.e} sessions={sessions}
   spec={currentMachine?.specs} usageId={active.id} remaining={remaining} profile={workoutProfile(info.student.illustrationProfile,linked.p.illustrationProfile)} station={currentMachine?.name}/>:
 <form className="club-form" key={active.id} onSubmit={async ev=>{
   ev.preventDefault();
   const f=new FormData(ev.currentTarget);
   if(await act({action:"end",usageId:active.id,exercise:String(f.get("exercise")),sets:Number(f.get("sets")),reps:String(f.get("reps")),kg:Number(f.get("kg"))},"Uso registrado no histórico.")){
     setChoice(null);setMachine("");setTag("");history.replaceState(null,"",location.pathname+(info.admin&&sid?"?student="+encodeURIComponent(sid):""));setRest(null);
   }
 }}>
 {alreadyDone&&<p className="helper">Este exercício já foi concluído. Apenas o uso do aparelho será salvo.</p>}
 <label>Exercício<input name="exercise" required maxLength={90} defaultValue={currentMachine?.name||""}/></label>
 <div className="fit-fields"><label>Séries<input name="sets" required type="number" min="1" max="50"/></label>
 <label>Repetições<input name="reps" required maxLength={90}/></label>
 <label>Carga (kg)<input name="kg" required type="number" step=".1" min="0" max="2000" defaultValue={0}/></label></div>
 <button className="btn lime" disabled={busy||remaining>0}><Check size={17}/>{remaining?"Finalizar em "+remaining+"s":"Finalizar uso"}</button>
 </form>}
 <button type="button" className="textbtn" disabled={busy} onClick={async()=>{if(confirm("Liberar o aparelho sem pontuar? As séries já salvas ficarão na ficha.")&&await act({action:"end",usageId:active.id,exercise:"",sets:0,reps:"",kg:0,cancel:true},"Uso cancelado.")){setChoice(null);setMachine("");setTag("");setRest(null);history.replaceState(null,"",location.pathname+(info.admin&&sid?"?student="+encodeURIComponent(sid):""))}}}>Cancelar uso</button>
 </div>}</section>:<>
 {selected?<section className="card club-panel fit-selected ma-selected">
 <small>{source==="Link"?"Etiqueta QR / NFC":source==="Lista"?"Seleção manual":source+" identificado"} · {selected.area}</small>
 <h2>{selected.name}</h2>
 <div className="ma-station"><span className={"pill "+(blockedStation?"orange":"green")}>{state(selected)}</span><span>Cód. {stationCode(selected.id)}</span></div>
 {canStart&&selected.status==="Disponível"&&<LiveTools spec={selected.specs} key={selected.id} machine={selected.id} busy={!!blockedStation}/>}
 {!canStart?<p className="helper">{blocked}</p>:blockedStation?<div className="ma-busy">
    <p>{alternate?"Você pode adiantar o exercício autorizado pelo professor. O original continua pendente.":"Aguarde a liberação ou peça orientação ao professor."}</p>
    {alternate&&<button className="btn lime" onClick={()=>{
     selectMachine(alternate.machineId);
     if(alternate.machineId){setChoice(JSON.stringify([plan!.id,alternate.id]));return}
     setTab("Treino");
     requestAnimationFrame(()=>{const row=Array.from(document.querySelectorAll<HTMLElement>("[data-workout-item]")).find(el=>el.dataset.workoutItem===alternate.id);row?.focus({preventScroll:true});row?.scrollIntoView({block:"center"})})
    }}>Ir para {alternate.name}<ChevronRight size={17}/></button>}
    <button type="button" className="textbtn" onClick={()=>void refresh()}>Atualizar disponibilidade</button>
 </div>:<>
 {exerciseSelector}
 {linked&&<StudentSettings spec={selected.specs} settings={linked.e.settings} kg={linked.e.kg}/>}
 {linked&&<MachineBrief station={selected.name} key={linked.key} student={info.student} plan={linked.p} exercise={linked.e}/>}
 {!linked&&!needsChoice&&<p className="helper">{matching.length&&!availableExercises.length?"Os exercícios desta estação já foram concluídos. ":""}Este uso ficará no histórico do aparelho, sem alterar a ficha.</p>}
 <button className="btn lime" disabled={busy||needsChoice} onClick={async()=>{
   const ok=await act({action:"start",usageOnly:!linked,planId:linked?.p.id,exerciseId:linked?.e.id,machineId:selected.id,source:tag===selected.id&&source!=="Código"?"Etiqueta":"Manual"},"");
   if(ok){if(linked)setPick(linked.p.id);setTag("");setRest(null);window.scrollTo(0,0)}
 }}><LogIn size={18}/> {busy?"Confirmando…":needsChoice?"Selecione o exercício":linked?"Iniciar treino":"Iniciar uso sem ficha"}</button>
 {!checked&&<p className="helper">Ao iniciar, sua presença de hoje também será registrada.</p>}
 </>}
 <button type="button" className="textbtn" onClick={()=>selectMachine("")}>Escolher outro aparelho</button></section>:<>
 {machine&&<p className="formerror" role="alert">Etiqueta não reconhecida. Confira o aparelho com a equipe.</p>}
 {directory&&<>
 {access||(!canStart&&<p className="helper">{blocked}</p>)}
 <FloorMap portal onSelect={id=>selectMachine(id)}/>
 <strong className="ma-count">{directory.available} de {info.machines.length} aparelhos disponíveis</strong>
 <div className="fit-tools machine-options">
   <input type="search" aria-label="Buscar aparelho, exercício ou área" placeholder="Aparelho, exercício ou área" value={search} onChange={e=>setSearch(e.target.value)}/>
   {directory.linked>0&&<button className="btn outline compact" aria-pressed={onlyPlan} onClick={()=>setOnlyPlan(!onlyPlan)}>
      {onlyPlan?<Check size={16}/>:<Dumbbell size={16}/>}Da ficha ({directory.linked})
   </button>}
   <button className="btn outline compact" aria-pressed={free} onClick={()=>setFree(!free)}>{free&&<Check size={16}/>}Só livres</button>
 </div>
 <div className="machine-count" aria-live="polite">
   <span>{directory.rows.length} {directory.rows.length===1?"aparelho":"aparelhos"}</span>
   {(search||free||onlyPlan)&&<button className="textbtn" onClick={()=>{setSearch("");setFree(false);setOnlyPlan(false)}}>Limpar filtros</button>}
 </div>
 <div className="fit-grid machine-list">{directory.rows.map(({machine:m,available,state:label,preview,assigned,finished})=>{
   const motion=preview&&motionFor(preview.name,m.name,preview.movementId);
   return <button key={m.id} className="card fit-station" disabled={!available&&m.status!=="Disponível"} onClick={()=>{
       selectMachine(m.id);
       if(plan&&preview&&!finished&&assigned.length===1)setChoice(JSON.stringify([plan.id,preview.id]));
     }}>
     <span className="fit-between"><small>{m.area} · {stationCode(m.id)}</small><span className={"pill "+(available?"green":"orange")}>{label}</span></span>
     <span className="machine-info">
       <span className="machine-sketch" aria-hidden="true"><Illustration rev={m.imageKey} alt={m.name}>{motion?<MotionDrawing motion={motion} profile={previewProfile} decorative progress={.6}/>:<MachineMark shape={preset(m)[0]}/>}</Illustration></span>
       <span><strong>{m.name}</strong>
       {preview&&<small>{preview.name===m.name?preview.sets+" × "+preview.reps+" · "+fmt(preview.kg,1)+" kg":preview.name}{assigned.length>1?" +"+(assigned.length-1):""}</small>}
       {preview&&<span className={"machine-plan"+(finished?" finished":"")}>{finished&&<Check size={13}/>}{plan?.name}{finished?" · concluído":""}</span>}</span>
       {m.status==="Disponível"&&<ChevronRight size={18}/>}
     </span>
   </button>
 })}</div>
 {!directory.rows.length&&<div className="card empty"><p>{info.machines.length?"Nenhum aparelho corresponde ao filtro.":"Nenhum aparelho cadastrado."}</p></div>}
 </>}</>}</>}
 {active&&access}
 <section className="card club-panel"><h2>Minhas utilizações</h2>{info.usage.map(u=><div className="club-line" key={u.id}><div><strong>{info.machines.find(m=>m.id===u.machineId)?.name||"Aparelho"}</strong><small>{prettyDate(u.day)} · {duration(u.started,u.ended||clock)} · {u.cancelled?"Cancelado":u.ended?u.exercise+" · "+u.kg+" kg":"Em uso"}</small></div></div>)}{!info.usage.length&&<p className="helper">Seu histórico aparecerá aqui.</p>}</section></>}
 {tab==="Evolução"&&<>{(info.admin||!info.offer||(info.offer.evolution??info.offer.vip))&&<TrainingChart sessions={sessions} day={todayKey}/>}{latest?<><div className="club-grid"><section className="card club-stat"><small>Peso</small><strong>{fmt(latest.weight)} kg</strong></section><section className="card club-stat"><small>Massa muscular</small><strong>{fmt(latest.muscle)} kg</strong></section><section className="card club-stat"><small>Gordura corporal</small><strong>{fmt(latest.fat)} %</strong></section></div><PhysicalChart list={assess}/></>:<section className="card empty">{info.offer && !(info.offer.evolution??info.offer.vip)?"Seu plano não inclui o painel detalhado de evolução. Consulte a academia.":"Nenhuma avaliação física registrada."}</section>}<PhotoComparison key={info.student.id+"-photos"} studentId={info.student.id}/><section className="card club-panel"><h2>Meta pessoal</h2><p>{info.student.goal||"A definir"}</p><small>{info.student.goalStatus||"Em andamento"} {info.student.goalDate?"· "+prettyDate(info.student.goalDate,true):""}</small></section></>}
 {tab==="Ranking"&&<><section className="card club-panel"><div className="cardhead"><h2>Ranking do mês</h2><Trophy/></div>{info.ranking.map(r=><div key={r.position} className={"club-line "+(r.isMe?"portal-me":"")}><span className={"club-position pos"+r.position}>{r.position}º</span><div><strong>{r.name}{r.isMe?" (você)":""}</strong></div><b>{r.points} pts</b></div>)}{!info.ranking.length&&<p className="helper">{info.offer?.ranking===false?"Seu plano não inclui acesso ao ranking.":"Ainda não há pontuações neste mês."}</p>}<p className="helper">Pontuação por consistência e conclusão, com limites diários. Nomes de outros alunos são abreviados.</p></section><section className="card club-panel"><h2>Desafios</h2>{info.challenges.map(c=>{const progress=new Set((c.metric==="Presenças"?checks:sessions.filter(s=>s.items.every(i=>i.done))).filter(x=>x.date>=c.start&&x.date<=c.end).map(x=>x.date)).size;return <div className="club-offer" key={c.id}><h3>{c.name}</h3><p>{c.description}</p><div className="track"><i style={{width:Math.min(100,100*progress/c.target)+"%"}}/></div><small>{progress}/{c.target} dias · até {prettyDate(c.end)} · {progress>=c.target?"Meta cumprida":"Em andamento"}</small></div>})}{!info.challenges.length&&<p className="helper">Nenhum desafio ativo.</p>}</section><section className="card club-panel"><h2>Minhas premiações</h2>{info.awards.map(a=><div className="club-line" key={a.month}><Gift/><div><strong>{a.prize}</strong><small>{a.position}º lugar · {a.month} · {a.delivered?"Entregue":"A retirar"}</small></div></div>)}{!info.awards.length&&<p className="helper">Seus prêmios mensais aparecerão aqui.</p>}</section></>}
 {tab==="Meu plano"&&!info.admin&&<button className="btn lime" onClick={()=>navigateTab("Pagamentos")}><Wallet size={18}/> Ver mensalidades e Pix</button>}
 {tab==="Cartão"&&!info.admin&&<button className="btn lime" onClick={()=>navigateTab("Acesso")}><DoorOpen size={18}/> Gerar QR temporário de entrada</button>}
 {tab==="Meu plano"&&<section className="card club-panel"><h2>Minha assinatura</h2>{info.offer&&info.sub?<><div className={"club-offer "+(info.offer.vip?"vip":"")}><span className="pill neutral">{info.offer.vip?"VIP":"Plano regular"}</span><h2>{info.offer.name}</h2><strong>{brl(info.sub.price)}</strong><small>{info.offer.period} · {info.sub.due<today()&&info.sub.status==="Ativo"?"Vencido":info.sub.status}</small><p>Vencimento: {prettyDate(info.sub.due,true)}</p><ul>{info.offer.benefits.split("\n").filter(Boolean).map((x,i)=><li key={i}>{x}</li>)}</ul></div><p className="helper">Para pagamentos ou mudanças de plano, procure a recepção.</p></>:<p className="helper">Nenhum plano contratado no portal. Entre em contato com a academia.</p>}</section>}

 </main>{printPlan&&<WorkoutPrintSheet plan={printPlan} student={info.student} machines={info.machines}/>}</LiveProvider>;
}
