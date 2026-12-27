"use client";
import {useEffect,useRef,useState} from "react";
import {QrCode,ScanLine,ChevronRight,Activity,Crown,Radio,Check,Clock,LogIn,LogOut,Trophy,Dumbbell,CalendarDays,Gift,ArrowLeft,RefreshCw,GraduationCap} from "lucide-react";
import type {Row,Student,Plan,Session,Assessment,Checkin,Machine} from "@/lib/gym";
import {today,prettyDate,weekdays,fmt} from "@/lib/gym";
import {brl,type Usage,type Subscription,type Offer,type Settings,type Challenge} from "@/lib/club";
import {clubRequest,duration} from "@/components/club";
import {Logout} from "@/components/logout";
import {Brand} from "@/components/brand";
import {PhysicalChart} from "@/components/gym-chart";
import {StudentWorkout,type RestTimer} from "@/components/student-workout";
import {MobileNav,type NavigationItem} from "@/components/mobile-nav";
import {StudentCard} from "@/components/student-card";
type PortalTab="Treino"|"Aparelhos"|"Evolução"|"Cartão"|"Ranking"|"Meu plano";
const portalNav:NavigationItem<PortalTab>[]=[
 {key:"Treino",label:"Treino",icon:Dumbbell},
 {key:"Aparelhos",label:"Aparelhos",icon:QrCode},
 {key:"Evolução",label:"Evolução",icon:Activity},
 {key:"Cartão",label:"Meu QR",icon:ScanLine},
 {key:"Ranking",label:"Ranking",icon:Trophy,description:"Sua posição e desafios"},
 {key:"Meu plano",label:"Meu plano",icon:CalendarDays,description:"Assinatura e benefícios"}
];
type Portal={admin:boolean;student:Student;teachers?:string[];rows:Row[];machines:Pick<Machine,"id"|"name"|"area"|"status">[];usage:Usage[];occupied:string[];sub?:Subscription;offer?:Offer;settings:Settings;ranking:{position:number;name:string;points:number;isMe:boolean}[];challenges:Challenge[];awards:{month:string;position:number;prize:string;delivered:boolean}[]};
export default function StudentPortal(){
 const [info,setInfo]=useState<Portal|null>(null),[sid,setSid]=useState(""),[machine,setMachine]=useState(""),[tag,setTag]=useState(""),[tab,setTab]=useState<PortalTab>("Treino"),[busy,setBusy]=useState(false),[error,setError]=useState(""),[message,setMessage]=useState(""),[clock,setClock]=useState(Date.now()),[loaded,setLoaded]=useState(false);
 const actionLock=useRef(false);
 const [rest,setRest]=useState<RestTimer|null>(null);
 function startRest(label:string,seconds:number){if(seconds>0){setClock(Date.now());setRest({label,seconds,end:Date.now()+seconds*1000})}}
 const [search,setSearch]=useState(""),[choice,setChoice]=useState<string|null>(null),[pick,setPick]=useState(""),[free,setFree]=useState(false);
 async function refresh(student=sid){try{const u=new URL("/api/club",window.location.origin);u.searchParams.set("portal","1");if(student)u.searchParams.set("student",student);const r=await fetch(u,{cache:"no-store"});const d=await r.json() as Portal & {error?:string};if(r.status===401||r.status===403){const auth=await fetch("/api/auth",{cache:"no-store"});if(auth.status===401){sessionStorage.setItem("tribo-return",location.pathname+location.search);location.assign("/login");return;}}if(!r.ok)throw Error(d.error||"Não foi possível abrir o portal.");setInfo(d);setError("");return true;}catch(e){setError((e as Error).message);return false;}finally{setLoaded(true)}}
 useEffect(()=>{const u=new URL(window.location.href);const student=u.searchParams.get("student")||localStorage.getItem("pulso-aluno")||"";const m=u.searchParams.get("machine")||"";setSid(student);setMachine(m);setTag(m);if(m)setTab("Aparelhos");void refresh(student);const t=setInterval(()=>setClock(Date.now()),1000);return()=>clearInterval(t)},[]);
 useEffect(()=>{if(!loaded)return;const t=setInterval(()=>void refresh(),20000);return()=>clearInterval(t)},[loaded,sid]);
 async function act(action:Record<string,unknown>,msg:string){if(actionLock.current)return false;actionLock.current=true;setBusy(true);setError("");setMessage("");try{await clubRequest({...action,studentId:info?.student.id||sid});const refreshed=await refresh();setMessage(refreshed?msg:"Registro salvo. Atualize a página para conferir.");return true;}catch(e){setError((e as Error).message);return false;}finally{actionLock.current=false;setBusy(false);}}
 if(!info)return <main className="portal"><header className="portal-brand"><Brand/></header><section className="card club-panel"><h1>Portal do aluno</h1><p>{error||"Carregando seu perfil…"}</p>{loaded&&<><p className="helper">Entre com a conta vinculada pela academia. Caso seja administrador, abra o portal a partir do aluno selecionado.</p><div className="club-actions"><a className="btn lime" href="/login">Entrar</a><a className="btn outline" href="/">Voltar à administração</a></div></>}</section></main>;
 const data=info.rows.map(r=>r.data),plans=data.filter((e):e is Plan=>e.kind==="plan"),sessions=data.filter((e):e is Session=>e.kind==="session"),checks=data.filter((e):e is Checkin=>e.kind==="checkin"),assess=data.filter((e):e is Assessment=>e.kind==="assessment").sort((a,b)=>a.date.localeCompare(b.date)),active=info.usage.find(u=>!u.ended),selected=info.machines.find(m=>m.id===machine),latest=assess.at(-1);
 const points=info.ranking.find(r=>r.isMe);const checked=checks.some(c=>c.date===today());const days=plans.filter(p=>p.days.includes(weekdays(today())));const workout=days.length?days:plans;
 const currentMachine=info.machines.find(m=>m.id===active?.machineId);
 const matching=plans.flatMap(p=>p.exercises.filter(e=>e.machineId===active?.machineId).map(e=>({p,e,key:JSON.stringify([p.id,e.id])})))
 const pending=matching.filter(x=>workout.includes(x.p)&&!sessions.some(s=>s.date===active?.day&&s.planId===x.p.id&&s.items.some(i=>i.id===x.e.id&&i.done)))
 const linked=matching.find(x=>x.key===choice)??(choice===null&&pending.length===1?pending[0]:undefined)
 const remaining=active?Math.max(0,Math.ceil((active.started+info.settings.minSeconds*1000-clock)/1000)):0
 const plan=plans.find(p=>p.id===pick)??workout[0]
 function navigateTab(t:PortalTab){setTab(t);window.scrollTo({top:0,behavior:"instant"})}
 function selectMachine(id:string){setMachine(id);setTag("");setChoice(null);setTab("Aparelhos");setError("");setMessage("");history.replaceState(null,"",location.pathname+(sid?"?student="+encodeURIComponent(sid):""));window.scrollTo(0,0)}
 const state=(m:Portal["machines"][number])=>info.occupied.includes(m.id)?"Em uso":m.status
 const list=info.machines.filter(m=>(!free||state(m)==="Disponível")&&(m.name+" "+m.area).toLowerCase().includes(search.toLowerCase().trim()))
 return <main className="portal student-portal">
 <header className="portal-top"><div className="portal-brand"><Brand/></div><div className="club-actions">{info.admin&&<a className="btn outline compact" href="/"><ArrowLeft size={16}/> Administração</a>}<Logout/></div></header>
 {info.admin&&<div className="portal-preview">Prévia administrativa do portal de {info.student.name}. Os registros efetuados aqui são reais.</div>}
 {tab!=="Cartão"&&<div className="club-banner portal-hero workout-greeting"><div><span className="club-kicker">{info.offer?.vip?<><Crown size={16}/> MEMBRO VIP</>:<><Activity size={16}/> SEU TREINO</>}</span><h1>Olá, {info.student.name.split(" ")[0]}!</h1><p>{info.student.goal||"Acompanhe seu progresso e sua rotina."}</p></div><div className="portal-points"><Trophy size={24}/><strong>{points?.points||0}</strong><small>pontos este mês</small></div></div>}
 <nav className="club-tabs portal-tabs desktop-portal-nav" aria-label="Menu do aluno">{portalNav.map(t=><button key={t.key} className={tab===t.key?"selected":""} aria-current={tab===t.key?"page":undefined} onClick={()=>navigateTab(t.key)}><t.icon size={17}/>{t.label}</button>)}</nav>
 {error&&<p className="formerror" role="alert">{error}</p>}{message&&<p className="club-success" role="status"><Check size={16}/>{message}</p>}
 {active&&tab!=="Aparelhos"&&<button className="fit-live" onClick={()=>selectMachine(active.machineId)}><Clock size={20}/><b>{currentMachine?.name} · {duration(active.started,clock)}</b> Finalizar <ChevronRight size={18}/></button>}
 {tab==="Treino"&&<section className="card portal-responsibilities"><span className="team-symbol"><GraduationCap size={21}/></span><div><h2>{info.teachers?.length===1?"Meu professor":"Professores responsáveis"}</h2><p>{info.teachers?.length?info.teachers.join(" · "):"Você pode contar com a equipe de professores da academia."}</p></div></section>}
 {tab==="Treino"&&<StudentWorkout date={today()} plans={plans} plan={plan} sessions={sessions} machines={info.machines} occupied={info.occupied} activeMachine={active?.machineId} busy={busy} checked={checked} clock={clock} rest={rest}
 choose={setPick}
 checkIn={()=>void act({action:"presence"},"Presença confirmada.")}
 openMachine={(machineId,planId,exerciseId)=>{if(active&&active.machineId!==machineId){selectMachine(active.machineId);return}selectMachine(machineId);setChoice(JSON.stringify([planId,exerciseId]));setPick(planId)}}
 record={(planId,exerciseId,kg,sets,reps,done)=>act({action:"session",planId,exerciseId,kg,sets,reps,done},done?"Exercício registrado.":"Exercício reaberto.")}
 startRest={startRest} stopRest={()=>setRest(null)}/>}
 {tab==="Cartão"&&<StudentCard key={info.student.id} studentId={info.student.id} name={info.student.name}/>}
 {tab==="Aparelhos"&&<>
 {active?<section className="card fit-list">
 <div className="fit-head"><span>EM USO · {currentMachine?.area}</span><h2>{currentMachine?.name||"Aparelho"}</h2><strong className="fit-time">{duration(active.started,clock)}</strong></div>
 {tag&&tag!==active.machineId?<div className="club-panel"><p role="alert">Esta etiqueta não corresponde ao aparelho em uso. Leia a etiqueta de {currentMachine?.name} ou volte ao uso atual.</p><button className="btn outline" onClick={()=>selectMachine(active.machineId)}>Voltar ao uso atual</button></div>:<div className="club-panel">
 <p className="helper">Para finalizar, leia novamente o QR ou aproxime o celular do NFC. Você também pode confirmar abaixo.</p>
 {matching.length>0&&<label className="fit-link">Exercício da ficha<select value={linked?.key||""} onChange={ev=>setChoice(ev.target.value)}><option value="">Registrar somente o uso</option>{matching.map(x=><option key={x.key} value={x.key}>{x.p.name} · {x.e.name}</option>)}</select></label>}
 <form className="club-form" key={active.id+linked?.key} onSubmit={async ev=>{
 ev.preventDefault()
 const f=new FormData(ev.currentTarget)
 const ok=await act({action:"end",usageId:active.id,exercise:String(f.get("exercise")),sets:Number(f.get("sets")),reps:String(f.get("reps")),kg:Number(f.get("kg")),planId:linked?.p.id,exerciseId:linked?.e.id},linked?"Uso finalizado e exercício registrado na ficha.":"Uso registrado no histórico.")
 if(ok){setChoice(null);setMachine("");setTag("");history.replaceState(null,"",location.pathname);if(linked){setPick(linked.p.id);setTab("Treino");startRest(linked.e.name,linked.e.rest)}window.scrollTo(0,0)}
 }}>
 <label>Exercício<input name="exercise" required maxLength={90} readOnly={!!linked} defaultValue={linked?.e.name||currentMachine?.name||""}/></label>
 <div className="fit-fields"><label>Séries<input name="sets" required type="number" min="1" max="50" defaultValue={linked?.e.sets}/></label>
 <label>Repetições<input name="reps" required maxLength={90} defaultValue={linked?.e.reps}/></label>
 <label>Carga (kg)<input name="kg" required type="number" step=".1" min="0" max="2000" defaultValue={linked?.e.kg??0}/></label></div>
 <button className="btn lime" disabled={busy||remaining>0}><Check size={17}/>{remaining?"Finalizar em "+remaining+"s":linked?"Finalizar e marcar na ficha":"Finalizar uso"}</button>
 <button type="button" className="textbtn" disabled={busy} onClick={async()=>{if(confirm("Cancelar sem registrar o exercício?")&&await act({action:"end",usageId:active.id,exercise:"",sets:0,reps:"",kg:0,cancel:true},"Uso cancelado.")){setChoice(null);setMachine("");setTag("");history.replaceState(null,"",location.pathname)}}}>Cancelar uso</button>
 </form></div>}</section>:<>
 {selected?<section className="card club-panel fit-selected"><small>{tag?"Etiqueta QR / NFC":"Seleção manual"} · {selected.area}</small><h2>{selected.name}</h2><p>{state(selected)}</p>
 <button className="btn lime" disabled={busy||state(selected)!=="Disponível"} onClick={()=>act({action:"start",machineId:selected.id,source:tag===selected.id?"Etiqueta":"Manual"},"Cronômetro iniciado.")}><LogIn size={18}/> Iniciar uso</button>
 <button className="textbtn" onClick={()=>selectMachine("")}>Escolher outro aparelho</button></section>:<>
 {machine&&<p className="formerror">Etiqueta não reconhecida. Confira o aparelho com a equipe.</p>}
 <div className="fit-head"><QrCode/><h2>QR Code ou NFC</h2><p>Abra a câmera ou aproxime o celular da etiqueta. Confirme o início e use a mesma etiqueta ao terminar.</p></div>
 <div className="fit-tools"><input type="search" aria-label="Buscar aparelho" placeholder="Buscar aparelho ou área" value={search} onChange={e=>setSearch(e.target.value)}/><button className="btn outline compact" aria-pressed={free} onClick={()=>setFree(!free)}>{free?"✓ Livres":"Só livres"}</button></div>
 <div className="fit-grid">{list.map(m=><button key={m.id} className="card fit-station" disabled={state(m)!=="Disponível"} onClick={()=>selectMachine(m.id)}><div className="fit-between"><small>{m.area}</small><span className={"pill "+(state(m)==="Disponível"?"green":"orange")}>{state(m)}</span></div><div className="fit-between"><strong>{m.name}</strong><ChevronRight size={18}/></div></button>)}</div>
 {!list.length&&<p className="helper">Nenhum aparelho encontrado.</p>}</>}</>}
 <section className="card club-panel"><h2>Minhas utilizações</h2>{info.usage.map(u=><div className="club-line" key={u.id}><div><strong>{info.machines.find(m=>m.id===u.machineId)?.name||"Aparelho"}</strong><small>{prettyDate(u.day)} · {duration(u.started,u.ended||clock)} · {u.cancelled?"Cancelado":u.ended?u.exercise+" · "+u.kg+" kg":"Em uso"}</small></div></div>)}{!info.usage.length&&<p className="helper">Seu histórico aparecerá aqui.</p>}</section></>}
 {tab==="Evolução"&&<>{latest?<><div className="club-grid"><section className="card club-stat"><small>Peso</small><strong>{fmt(latest.weight)} kg</strong></section><section className="card club-stat"><small>Massa muscular</small><strong>{fmt(latest.muscle)} kg</strong></section><section className="card club-stat"><small>Gordura corporal</small><strong>{fmt(latest.fat)} %</strong></section></div><PhysicalChart list={assess}/></>:<section className="card empty">{info.offer && !(info.offer.evolution??info.offer.vip)?"Seu plano não inclui o painel detalhado de evolução. Consulte a academia.":"Nenhuma avaliação física registrada."}</section>}<section className="card club-panel"><h2>Meta pessoal</h2><p>{info.student.goal||"A definir"}</p><small>{info.student.goalStatus||"Em andamento"} {info.student.goalDate?"· "+prettyDate(info.student.goalDate,true):""}</small></section></>}
 {tab==="Ranking"&&<><section className="card club-panel"><div className="cardhead"><h2>Ranking do mês</h2><Trophy/></div>{info.ranking.map(r=><div key={r.position} className={"club-line "+(r.isMe?"portal-me":"")}><span className={"club-position pos"+r.position}>{r.position}º</span><div><strong>{r.name}{r.isMe?" (você)":""}</strong></div><b>{r.points} pts</b></div>)}{!info.ranking.length&&<p className="helper">{info.offer?.ranking===false?"Seu plano não inclui acesso ao ranking.":"Ainda não há pontuações neste mês."}</p>}<p className="helper">Pontuação por consistência e conclusão, com limites diários. Nomes de outros alunos são abreviados.</p></section><section className="card club-panel"><h2>Desafios</h2>{info.challenges.map(c=>{const progress=new Set((c.metric==="Presenças"?checks:sessions.filter(s=>s.items.every(i=>i.done))).filter(x=>x.date>=c.start&&x.date<=c.end).map(x=>x.date)).size;return <div className="club-offer" key={c.id}><h3>{c.name}</h3><p>{c.description}</p><div className="track"><i style={{width:Math.min(100,100*progress/c.target)+"%"}}/></div><small>{progress}/{c.target} dias · até {prettyDate(c.end)} · {progress>=c.target?"Meta cumprida":"Em andamento"}</small></div>})}{!info.challenges.length&&<p className="helper">Nenhum desafio ativo.</p>}</section><section className="card club-panel"><h2>Minhas premiações</h2>{info.awards.map(a=><div className="club-line" key={a.month}><Gift/><div><strong>{a.prize}</strong><small>{a.position}º lugar · {a.month} · {a.delivered?"Entregue":"A retirar"}</small></div></div>)}{!info.awards.length&&<p className="helper">Seus prêmios mensais aparecerão aqui.</p>}</section></>}
 {tab==="Meu plano"&&<section className="card club-panel"><h2>Minha assinatura</h2>{info.offer&&info.sub?<><div className={"club-offer "+(info.offer.vip?"vip":"")}><span className="pill neutral">{info.offer.vip?"VIP":"Plano regular"}</span><h2>{info.offer.name}</h2><strong>{brl(info.sub.price)}</strong><small>{info.offer.period} · {info.sub.due<today()&&info.sub.status==="Ativo"?"Vencido":info.sub.status}</small><p>Vencimento: {prettyDate(info.sub.due,true)}</p><ul>{info.offer.benefits.split("\n").filter(Boolean).map((x,i)=><li key={i}>{x}</li>)}</ul></div><p className="helper">Para pagamentos ou mudanças de plano, procure a recepção.</p></>:<p className="helper">Nenhum plano contratado no portal. Entre em contato com a academia.</p>}</section>}
 <MobileNav items={portalNav} primary={["Treino","Aparelhos","Evolução","Cartão"]} current={tab} onSelect={navigateTab}/>
 </main>;
}
