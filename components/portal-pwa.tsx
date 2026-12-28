"use client";
import {useEffect,useState} from "react";
import {Award,Bell,BellRing,CalendarDays,Check,ChevronRight,ClipboardCheck,CloudOff,Download,Dumbbell,RefreshCw,Smartphone,Wallet,MessageCircle,X} from "lucide-react";
import {shift,weekdays,week,prettyDate,type Checkin} from "@/lib/gym";
import type {Notice,NoticeTab} from "@/lib/portal-notices";
import type {PendingSeries} from "@/lib/series-outbox";
type InstallEvent=Event&{prompt:()=>Promise<void>;userChoice:Promise<{outcome:string}>};
async function post(body:unknown){
 const r=await fetch("/api/notifications",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)});
 const d=await r.json();if(!r.ok)throw Error(d.error||"Não foi possível atualizar os avisos.");return d;
}
function asKey(key:string){
 const bytes=atob(key.replace(/-/g,"+").replace(/_/g,"/")+"=".repeat((4-key.length%4)%4));
 return Uint8Array.from(bytes,c=>c.charCodeAt(0));
}
export async function detachPush(){
 if(!("serviceWorker" in navigator))return;
 try{
   const r=await navigator.serviceWorker.getRegistration("/");
   const sub=await r?.pushManager?.getSubscription();
   if(sub){try{await post({action:"unsubscribe",endpoint:sub.endpoint})}finally{await sub.unsubscribe()}}
 }catch{}
}
export function usePortalPwa(enabled:boolean,scope?:string){
 const [install,setInstall]=useState<InstallEvent|null>(null),[installed,setInstalled]=useState(false),[online,setOnline]=useState(true),[ready,setReady]=useState<ServiceWorkerRegistration|null>(null),[notices,setNotices]=useState<Notice[]>([]),[key,setKey]=useState(""),[status,setStatus]=useState(""),[push,setPush]=useState(false),[busy,setBusy]=useState(false),[loading,setLoading]=useState(true),[pushSupported,support]=useState(false),[permission,setPermission]=useState<NotificationPermission>("default"),[ios,setIos]=useState(false),[available,setAvailable]=useState(false);
 useEffect(()=>{
   const mq=window.matchMedia("(display-mode: standalone)");
   const update=()=>setInstalled(mq.matches||Boolean((navigator as Navigator&{standalone?:boolean}).standalone));
   const network=()=>setOnline(navigator.onLine);
   const prompt=(ev:Event)=>{ev.preventDefault();setInstall(ev as InstallEvent)};
   const done=()=>{setInstall(null);setInstalled(true)};
   setIos(/iPad|iPhone|iPod/.test(navigator.userAgent)||navigator.platform==="MacIntel"&&navigator.maxTouchPoints>1);
   setAvailable(window.isSecureContext&&"serviceWorker" in navigator);
   support(window.isSecureContext&&"serviceWorker" in navigator&&"PushManager" in window&&"Notification" in window);
   if("Notification" in window)setPermission(Notification.permission);
   update();network();window.addEventListener("online",network);window.addEventListener("offline",network);window.addEventListener("beforeinstallprompt",prompt);window.addEventListener("appinstalled",done);mq.addEventListener("change",update);
   let alive=true;
   if(window.isSecureContext&&"serviceWorker" in navigator)void navigator.serviceWorker.register("/sw.js",{scope:"/"}).then(()=>navigator.serviceWorker.ready).then(async reg=>{
     if(!alive)return;setReady(reg);
   }).catch(()=>{if(alive)setAvailable(false)});
   return()=>{alive=false;window.removeEventListener("online",network);window.removeEventListener("offline",network);window.removeEventListener("beforeinstallprompt",prompt);window.removeEventListener("appinstalled",done);mq.removeEventListener("change",update)};
 },[]);
 async function refresh(){
   if(!enabled)return;
   try{
     const r=await fetch("/api/notifications",{cache:"no-store"});const d=await r.json();
     if(!r.ok)throw Error(d.error||"Não foi possível carregar os avisos.");
     setNotices(d.notices);setKey(d.publicKey);setStatus("");
   }catch{setStatus("Não foi possível atualizar os avisos. Tente novamente quando estiver conectado.")}
   finally{setLoading(false)}
 }
 useEffect(()=>{
   setNotices([]);setKey("");setLoading(true);
   if(!enabled)return;
   void refresh();
   const update=()=>{if(!document.hidden)void refresh()};
   const t=window.setInterval(update,30000);window.addEventListener("online",update);document.addEventListener("visibilitychange",update);
   return()=>{clearInterval(t);window.removeEventListener("online",update);document.removeEventListener("visibilitychange",update)};
 },[enabled,scope]);
 useEffect(()=>{
   let alive=true;setPush(false);
   if(!enabled||!ready||!online||!pushSupported)return;
   void ready.pushManager.getSubscription().then(async sub=>{
     if(!sub)return;
     const result=await post({action:"subscriptionStatus",endpoint:sub.endpoint});
     if(alive)setPush(!!result.subscribed);
   }).catch(()=>{});
   return()=>{alive=false};
 },[enabled,scope,ready,online,pushSupported]);
 async function installNow(){
   if(!install){setStatus(ios?"No Safari, toque em Compartilhar e depois em Adicionar à Tela de Início.":"Abra o menu do navegador e procure Instalar app ou Adicionar à tela inicial.");return}
   try{await install.prompt();const result=await install.userChoice;setInstall(null);if(result.outcome==="accepted")setInstalled(true)}catch{setStatus("Use o menu do navegador para adicionar o aplicativo.")}
 }
 async function mark(ids:string[]){
   if(!ids.length)return;
   try{const result=await post({action:"read",ids});setNotices(result.notices);setStatus("")}catch(e){setStatus((e as Error).message)}
 }
 async function togglePush(){
   if(!ready||busy||!pushSupported)return;
   setStatus("");setBusy(true);
   try{
     let sub=await ready.pushManager.getSubscription();
     if(push&&sub){
       await post({action:"unsubscribe",endpoint:sub.endpoint});await sub.unsubscribe();setPush(false);
     }else{
       if(!key)throw Error("Aguarde a atualização dos avisos.");
       const granted=await Notification.requestPermission();setPermission(granted);
       if(granted!=="granted")throw Error("Notificações não autorizadas. Você ainda pode consultar todos os avisos no portal.");
       sub??=await ready.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:asKey(key)});
       try{await post({action:"subscribe",subscription:sub.toJSON()})}catch(e){await sub.unsubscribe().catch(()=>{});throw e}
       setPush(true);setStatus("Notificações ativadas neste dispositivo.");
     }
   }catch(e){setStatus((e as Error).message||"Não foi possível alterar as notificações.")}
   finally{setBusy(false)}
 }
 return {installed,online,installNow,installAvailable:available,ios,notices,unread:notices.filter(n=>!n.read).length,mark,refresh,loading,status,push,pushBusy:busy,pushSupported:pushSupported&&!!ready,permission,togglePush};
}
export type PwaState=ReturnType<typeof usePortalPwa>;
const icons={training:Dumbbell,assessment:ClipboardCheck,renewal:Wallet,appointment:CalendarDays,feedback:MessageCircle,evolution:Award,rewards:Wallet};
export function PortalHome({pwa,checks,day,openNotices,openAttendance}:{pwa:PwaState;checks:Checkin[];day:string;openNotices:()=>void;openAttendance:()=>void}){
 const monday=shift(day,-((weekdays(day)+6)%7)),days=Array.from({length:7},(_,i)=>shift(monday,i)),present=new Set(checks.map(c=>c.date)),count=days.filter(d=>d<=day&&present.has(d)).length;
 const next=pwa.notices.find(n=>!n.read&&n.type!=="training");
 return <section className="pwa-home" aria-label="Resumo de hoje">
   <button className="pwa-week" onClick={openAttendance}><div className="pwa-week-head"><div><small>MINHA SEMANA</small><strong>{count} <span>{count===1?"dia com presença":"dias com presença"}</span></strong></div><ChevronRight size={19}/></div>
     <div className="pwa-days">{days.map(d=><span key={d} className={(d===day?"pwa-today ":"")+(present.has(d)?"pwa-present":"")} aria-label={prettyDate(d)+(present.has(d)?", presença registrada":"")}>
       <small>{week[weekdays(d)].slice(0,3)}</small><b>{present.has(d)?<Check size={15}/>:Number(d.slice(-2))}</b>
     </span>)}</div></button>
   <div className="pwa-home-side">
    <button className="pwa-inbox-short" onClick={openNotices}><span className="pwa-icon"><Bell size={22}/></span><span><strong>{pwa.unread? pwa.unread+(pwa.unread===1?" aviso novo":" avisos novos"):"Meus avisos"}</strong><small>{next?next.title:"Treinos, agenda e renovação"}</small></span><ChevronRight size={19}/></button>
    {!pwa.installed&&pwa.installAvailable&&<button className="pwa-install-short" onClick={()=>void pwa.installNow()}><Download size={20}/><span><strong>Instalar aplicativo</strong><small>Tribo na tela inicial</small></span><ChevronRight size={19}/></button>}
   </div>
 </section>;
}
export function PortalNotices({pwa,onNavigate}:{pwa:PwaState;onNavigate:(tab:NoticeTab)=>void}){
 return <div className="pwa-notices">
   <section className="card pwa-notice-settings"><div className="pwa-notice-head"><div className="pwa-icon"><BellRing size={22}/></div><div><h2>Notificações no celular</h2><p>Receba um lembrete diário se houver avisos não lidos.</p></div></div>
     <button className={"btn "+(pwa.push?"outline":"lime")} disabled={pwa.pushBusy||!pwa.online||!pwa.pushSupported||pwa.permission==="denied"} onClick={()=>void pwa.togglePush()}>{pwa.pushBusy?"Aguarde…":pwa.push?"Desativar neste dispositivo":"Ativar notificações"}</button>
     {!pwa.pushSupported&&<small>{pwa.ios&&!pwa.installed?"No iPhone, adicione o portal à tela de início pelo Safari e abra o aplicativo para ativar.":"Este navegador ainda não disponibiliza notificações push. Os avisos ficam nesta tela."}</small>}
     {pwa.permission==="denied"&&<small>Permissão bloqueada. Autorize as notificações nas configurações do navegador ou do aplicativo.</small>}
     {!pwa.installed&&pwa.installAvailable&&<button className="textbtn" onClick={()=>void pwa.installNow()}><Smartphone size={16}/> Instalar aplicativo</button>}
   </section>
   <section className="card pwa-notice-list"><div className="pwa-notice-title"><div><h2>Caixa de entrada</h2><small>{pwa.unread} não lidos</small></div><button className="textbtn" disabled={!pwa.online} onClick={()=>void pwa.mark(pwa.notices.filter(n=>!n.read).map(n=>n.id))}><Check size={15}/> Marcar todos</button><button className="iconbtn" aria-label="Atualizar avisos" disabled={!pwa.online} onClick={()=>void pwa.refresh()}><RefreshCw size={17}/></button></div>
   {pwa.loading?<p>Carregando avisos…</p>:!pwa.notices.length?<div className="pwa-empty"><Bell size={30}/><strong>{pwa.status?"Avisos indisponíveis":"Tudo em dia!"}</strong><p>{pwa.status?"Atualize quando estiver conectado.":"Seus lembretes aparecerão aqui."}</p></div>:pwa.notices.map(n=>{
     const Icon=icons[n.type];return <div className={"pwa-notice "+(!n.read?"unread":"")} key={n.id}><button className="pwa-notice-main" onClick={()=>{if(!n.read)void pwa.mark([n.id]);onNavigate(n.tab)}}><span className={"pwa-icon "+n.type}><Icon size={20}/></span><span><strong>{n.title}{!n.read&&<i aria-label="Não lido"/>}</strong><small>{n.detail}</small></span><ChevronRight size={17}/></button>{!n.read&&<button className="pwa-read" aria-label={"Marcar como lido: "+n.title} disabled={!pwa.online} onClick={()=>void pwa.mark([n.id])}><Check size={17}/></button>}</div>})}</section>
 </div>;
}
export function SyncBanner({online,pending,blocked,retry,discard,busy}:{online:boolean;pending:PendingSeries[];blocked:string;retry:()=>void;discard:()=>void;busy:boolean}){
 if(online&&!pending.length)return null;
 return <section className={"pwa-sync "+(blocked?"conflict":"")} role="status"><div className="pwa-sync-head"><CloudOff size={21}/><div><strong>{blocked?"Registros aguardando revisão":pending.length?pending.length+(pending.length===1?" série pendente":" séries pendentes"):"Você está offline"}</strong><p>{blocked||(!online?"Continue registrando séries com a ficha aberta. Para finalizar ou liberar aparelhos, reconecte-se.":"As séries serão sincronizadas assim que o servidor responder.")}</p></div></div>
 {pending.length>0&&<details><summary>Ver séries guardadas</summary><ul>{pending.map(c=><li key={c.requestId}>{c.label} · {prettyDate(c.date)} · Série {c.change.index+1}: {c.change.entry.reps} × {c.change.entry.kg} kg</li>)}</ul><button className="textbtn" disabled={busy} onClick={discard}><X size={14}/> Descartar pendências</button></details>}
 {pending.length>0&&online&&<button className="btn outline compact" disabled={busy} onClick={retry}><RefreshCw size={16}/> {busy?"Sincronizando…":"Sincronizar agora"}</button>}
 </section>;
}
