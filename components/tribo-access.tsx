"use client";
import {useEffect,useRef,useState,type FormEvent} from "react";
import {DoorOpen,LogIn,LogOut,ScanLine,QrCode,Camera,ShieldCheck,Clock,Users,RefreshCw,Settings2,X,Copy,TriangleAlert,CheckCircle2,Plus,Smartphone} from "lucide-react";
import {accessPattern,decisionLabels,type AccessDecision,type AccessEvent,type AccessVisit,type AccessPolicy} from "@/lib/tribo-access";

type Data={inside:AccessVisit[];events:AccessEvent[];students:{id:string;name:string}[];devices:{id:string;label:string;direction:string;enabled:boolean;lastSeenAt:string|null;lastHeartbeatAt?:string|null}[];policy:AccessPolicy;canConfigure:boolean;summary:{entries:number;exits:number;denied:number};day:string};
const time=(t:string|null)=>t?new Date(t).toLocaleString("pt-BR",{timeZone:"America/Sao_Paulo",dateStyle:"short",timeStyle:"short"}):"—";
const dir=(s:string)=>s==="entry"?"Entrada":"Saída";
async function api(body?:unknown):Promise<any>{
 const r=await fetch("/api/access",body?{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body),cache:"no-store"}:{cache:"no-store"}),j=await r.json();if(!r.ok)throw Error(j.error||"Não foi possível consultar o Tribo Access.");return j;
}
function Scanner({onRead,onClose}:{onRead:(s:string)=>void;onClose:()=>void}){
 const video=useRef<HTMLVideoElement>(null),stream=useRef<MediaStream|null>(null),timer=useRef<ReturnType<typeof setTimeout>|null>(null),generation=useRef(0);
 const [error,setError]=useState(""),[manual,setManual]=useState(""),[active,setActive]=useState(false);
 function stop(){generation.current++;if(timer.current)clearTimeout(timer.current);stream.current?.getTracks().forEach(t=>t.stop());stream.current=null;if(video.current)video.current.srcObject=null;setActive(false)}
 useEffect(()=>{const hide=()=>{if(document.hidden)stop()};document.addEventListener("visibilitychange",hide);return()=>{generation.current++;if(timer.current)clearTimeout(timer.current);stream.current?.getTracks().forEach(t=>t.stop());document.removeEventListener("visibilitychange",hide)}},[]);
 function read(s:string){const v=s.trim();if(!accessPattern.test(v)){setError("Use o QR temporário do Tribo Access, não o cartão permanente do aluno.");return false}stop();onRead(v);onClose();return true}
 async function start(){
  if(!navigator.mediaDevices?.getUserMedia){setError("Câmera indisponível. Utilize o leitor USB ou cole o código.");return}
  const id=++generation.current;setActive(true);setError("");
  try{
   const decoder=(await import("jsqr")).default,media=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:"environment"}},audio:false});
   if(id!==generation.current){media.getTracks().forEach(t=>t.stop());return}
   stream.current=media;const el=video.current;if(!el)throw Error();el.srcObject=media;await el.play();const canvas=document.createElement("canvas"),ctx=canvas.getContext("2d",{willReadFrequently:true});if(!ctx)throw Error();
   const started=Date.now();function tick(){if(id!==generation.current||!el||!ctx)return;if(Date.now()-started>60000){stop();setError("Tempo esgotado. Inicie uma nova leitura.");return}
    if(el.videoWidth&&el.videoHeight){const s=Math.min(1,720/Math.max(el.videoWidth,el.videoHeight));canvas.width=Math.round(el.videoWidth*s);canvas.height=Math.round(el.videoHeight*s);ctx.drawImage(el,0,0,canvas.width,canvas.height);const f=ctx.getImageData(0,0,canvas.width,canvas.height),v=decoder(f.data,f.width,f.height,{inversionAttempts:"attemptBoth"});if(v&&read(v.data))return}timer.current=setTimeout(tick,200)}
   tick();
  }catch{if(id===generation.current){stop();setError("Não foi possível iniciar a câmera. Confira a permissão ou use o código.")}}
 }
 return <section className="pa-scanner"><div className="pa-between"><h3>Leitor de QR temporário</h3><button className="iconbtn" aria-label="Fechar leitor" onClick={()=>{stop();onClose()}}><X size={20}/></button></div>
  {active&&<div className="pa-video"><video ref={video} playsInline muted autoPlay/><span/></div>}
  <button type="button" className="btn lime" onClick={()=>active?stop():void start()}><Camera size={18}/> {active?"Parar câmera":"Abrir câmera"}</button>
  <form className="pa-form" onSubmit={e=>{e.preventDefault();read(manual)}}><label>Código ou leitor USB<input value={manual} onChange={e=>setManual(e.target.value)} placeholder="TA1-…" autoComplete="off" spellCheck={false} autoCapitalize="none" required/></label><button className="btn outline">Validar código</button></form>
  {error&&<p className="formerror" role="alert">{error}</p>}
 </section>
}
export function AccessManagement({onChange}:{onChange?:()=>void}){
 const [data,setData]=useState<Data|null>(null),[error,setError]=useState(""),[notice,setNotice]=useState(""),[busy,setBusy]=useState(false),[direction,setDirection]=useState<"entry"|"exit">("entry"),[scan,setScan]=useState(false),[manual,setManual]=useState(false),[result,setResult]=useState<AccessDecision|null>(null),[tab,setTab]=useState<"reception"|"devices">("reception"),[secret,setSecret]=useState(""),[selected,setSelected]=useState("");
 const lock=useRef(false);
 async function refresh(){try{setData(await api())}catch(e){setError((e as Error).message)}}
 useEffect(()=>{void refresh();const timer=setInterval(()=>{if(!document.hidden&&!lock.current)void refresh()},15000);return()=>clearInterval(timer)},[]);
 async function act(body:unknown,msg?:string){
  if(lock.current)return null;lock.current=true;setBusy(true);setError("");setNotice("");
  try{const r=await api(body);if(msg)setNotice(msg);await refresh();return r}catch(e){setError((e as Error).message);return null}finally{lock.current=false;setBusy(false)}
 }
 async function record(body:unknown){
  setResult(null);const r=await act(body);if(r){setResult(r);if(r.allowed)onChange?.()}
 }
 const labels=(reason:string)=>{const [key,...rest]=reason.split(": ");return (decisionLabels[key]||key)+(rest.length?" · "+rest.join(": "):"")};
 return <div className="pa-layout">
  <section className="pa-hero access-hero"><div className="pa-hero-icon"><DoorOpen size={30}/></div><div><span className="pa-kicker">TRIBO ACCESS</span><h2>Recepção e controle de entradas</h2><p>Valide o QR do aluno, confira a identidade e acompanhe as entradas e saídas registradas.</p></div><button className="btn lime" disabled={busy} onClick={()=>{setTab("reception");setManual(false);setScan(true);setResult(null)}}><ScanLine size={20}/> Ler QR</button></section>
  <div className="pa-metrics"><article><span><Users size={18}/> Dentro da academia</span><strong>{data?.inside.length??"—"}</strong><small>Entradas sem saída registrada</small></article><article><span><LogIn size={18}/> Entradas hoje</span><strong>{data?.summary.entries??"—"}</strong><small>Saídas hoje: {data?.summary.exits??"—"}</small></article><article><span><TriangleAlert size={18}/> Não autorizados hoje</span><strong>{data?.summary.denied??"—"}</strong><small>Confira o histórico</small></article></div>
  <div className="pa-tabs"><button className={tab==="reception"?"selected":""} onClick={()=>{setTab("reception");setSecret("")}}><DoorOpen size={18}/> Recepção</button>{data?.canConfigure&&<button className={tab==="devices"?"selected":""} onClick={()=>{setTab("devices");setScan(false);setManual(false)}}><Settings2 size={18}/> Política e leitores</button>}</div>
  {error&&<p className="formerror" role="alert">{error}</p>}{notice&&<p className="club-success" role="status">{notice}</p>}
  {tab==="reception"&&<>
   <section className="card pa-panel"><div className="pa-between"><h3><ScanLine size={20}/> Liberar registro de acesso</h3><span className="pa-pill neutral">Recepção</span></div><div className="pa-mode"><button disabled={busy} className={direction==="entry"?"selected":""} onClick={()=>{setDirection("entry");setResult(null)}}><LogIn size={21}/> Entrada</button><button disabled={busy} className={direction==="exit"?"selected":""} onClick={()=>{setDirection("exit");setResult(null)}}><LogOut size={21}/> Saída</button></div>
    {result&&<div className={"pa-decision "+(result.allowed?"allow":"deny")} role="status">{result.allowed?<CheckCircle2 size={32}/>:<TriangleAlert size={32}/>}<div><h3>{result.allowed?dir(result.direction)+" registrada":"Registro não autorizado"}</h3><strong>{result.studentName||"QR não reconhecido"}</strong><p>{labels(result.reason)}</p></div></div>}
    {scan?<Scanner onRead={code=>void record({action:"scan",direction,code})} onClose={()=>setScan(false)}/>:<div className="pa-actions"><button className="btn lime" disabled={busy} onClick={()=>{setScan(true);setManual(false)}}><ScanLine size={19}/> Ler QR de acesso</button><button className="btn outline" disabled={busy} onClick={()=>{setManual(!manual);setScan(false)}}>Registro manual</button></div>}
    {manual&&<form className="pa-form" onSubmit={async e=>{e.preventDefault();const f=new FormData(e.currentTarget);await record({action:"manual",studentId:selected,direction,confirmed:f.get("confirmed")==="on",reason:f.get("reason")});setManual(false);setSelected("")}}><label>Aluno<select required value={selected} onChange={e=>setSelected(e.target.value)}><option value="">Selecione o aluno</option>{data?.students.map(s=><option value={s.id} key={s.id}>{s.name}</option>)}</select></label><label>Motivo do registro manual<input name="reason" minLength={5} maxLength={200} required placeholder="Ex.: celular sem bateria"/></label><label className="pa-check"><input type="checkbox" name="confirmed" required/> Confirmei a identidade do aluno presencialmente.</label><button className="btn lime" disabled={busy}>Registrar {dir(direction).toLowerCase()}</button></form>}
    <small>O QR permanente da ficha não concede acesso. A credencial temporária expira em 60 segundos e tem uso único.</small>
   </section>
   <section className="card pa-panel"><div className="pa-between"><h3><Users size={20}/> Entradas em aberto ({data?.inside.length||0})</h3><button className="btn outline compact" onClick={()=>void refresh()}><RefreshCw size={16}/> Atualizar</button></div>{!data?.inside.length?<p className="pa-empty">Nenhuma entrada em aberto.</p>:data.inside.map(v=><div className="pa-invoice-row" key={v.id}><div><strong>{v.studentName}</strong><small>Entrada: {time(v.enteredAt)}</small></div><button className="btn outline compact" disabled={busy} onClick={()=>{setDirection("exit");setManual(true);setScan(false);setSelected(v.studentId);setResult(null);document.querySelector(".pa-mode")?.scrollIntoView({behavior:"smooth",block:"center"})}}>Registrar saída</button></div>)}<small>A ocupação é estimada pelos registros; não é um sensor de pessoas em tempo real.</small></section>
   <section className="card pa-panel"><h3><Clock size={20}/> Últimos movimentos</h3>{!data?.events.length?<p className="pa-empty">Nenhum movimento registrado.</p>:data.events.map(v=><article className="pa-invoice-row" key={v.id}><div><strong>{v.studentName||"QR não reconhecido"}</strong><small>{time(v.at)} · {dir(v.direction)} · {v.source==="device"?"Leitor":v.source==="manual"?"Manual":"QR"}</small><small>{labels(v.reason)}</small></div><span className={"pa-pill "+(v.allowed?"green":"red")}>{v.allowed?"Registrado":"Negado"}</span></article>)}</section>
  </>}
  {tab==="devices"&&data?.canConfigure&&<>
   <form className="card pa-panel pa-form" key={data.policy.version} onSubmit={async e=>{e.preventDefault();const f=new FormData(e.currentTarget);await act({action:"settings",version:data.policy.version,blockOverdue:f.get("block")==="on",graceDays:Number(f.get("grace"))},"Política de acesso salva.")}}>
    <h3><ShieldCheck size={20}/> Política de entrada</h3><p>Planos pausados, acessos desativados ou sem plano válido não autorizam entrada. Por padrão, atrasos geram alerta sem bloqueio. Saídas não dependem de pagamento.</p><label className="pa-check"><input type="checkbox" name="block" defaultChecked={data.policy.blockOverdue}/> Bloquear entradas de planos pendentes ou vencidos além da tolerância</label><label>Dias de tolerância após vencimento<input type="number" min={0} max={30} name="grace" required defaultValue={data.policy.graceDays}/></label><button className="btn lime" disabled={busy}>Salvar política</button>
   </form>
   <section className="card pa-panel"><h3><Smartphone size={20}/> Leitores e catracas</h3><p>Integração preparada por API. Um equipamento compatível precisa de um adaptador próprio para consultar a decisão. Nenhuma catraca está ligada automaticamente.</p>
    <form className="pa-form" onSubmit={async e=>{e.preventDefault();const f=new FormData(e.currentTarget),r=await act({action:"deviceCreate",label:f.get("label"),direction:f.get("direction"),currentPassword:f.get("currentPassword")},"Leitor cadastrado.");if(r?.token)setSecret(r.token)}}>
     <div className="pa-fields"><label>Nome do leitor<input name="label" required minLength={2} maxLength={60} placeholder="Recepção principal"/></label><label>Sentido<select name="direction"><option value="entry">Entrada</option><option value="exit">Saída</option></select></label></div><label>Confirme sua senha atual<input type="password" name="currentPassword" autoComplete="current-password" required maxLength={128}/></label><button className="btn lime" disabled={busy}><Plus size={17}/> Cadastrar leitor</button>
    </form>
    {secret&&<div className="pa-callout"><strong>Token mostrado uma única vez</strong><p>Guarde no controlador autorizado. Não envie ao aluno nem publique o token.</p><textarea readOnly rows={3} value={secret} onFocus={e=>e.currentTarget.select()}/><div className="pa-actions"><button className="btn outline" onClick={async()=>{try{await navigator.clipboard.writeText(secret);setNotice("Token copiado.")}catch{setNotice("Selecione e copie o token acima.")}}}><Copy size={17}/> Copiar</button><button className="btn outline" onClick={()=>setSecret("")}>Ocultar</button></div></div>}
    <div className="pa-callout"><b>Homologação do controlador</b><p>O leitor pode testar a comunicação sem registrar entrada ou saída. Endpoint: POST /api/access/device/health. Atualize esta tela após o teste. O último sinal não comprova passagem física.</p></div>{data.devices.map(d=><article className="pa-invoice-row" key={d.id}><div><strong>{d.label}</strong><small>{dir(d.direction)} · {d.lastSeenAt?"Última consulta "+time(d.lastSeenAt):"Sem leitura"}</small><small>{d.lastHeartbeatAt?"Último sinal "+time(d.lastHeartbeatAt):"Sem teste de comunicação"}</small></div><span className={"pa-pill "+(d.enabled?"green":"neutral")}>{d.enabled?"Ativo":"Revogado"}</span>{d.enabled&&<button className="btn outline compact" disabled={busy} onClick={()=>{if(confirm("Revogar este leitor?"))void act({action:"deviceRevoke",id:d.id},"Leitor revogado.")}}>Revogar</button>}</article>)}
    <small>O token autoriza somente a leitura e o registro de um sentido. Nunca conecte a API diretamente a uma trava sem validação técnica e rota de saída livre.</small>
   </section>
  </>}
 </div>
}
export function StudentAccess(){
 const [data,setData]=useState<{visits:AccessVisit[];inside:boolean}|null>(null),[token,setToken]=useState<{code:string;expiresAt:string;ttlSeconds:number}|null>(null),[qr,setQr]=useState(""),[left,setLeft]=useState(0),[busy,setBusy]=useState(false),[error,setError]=useState(""),[notice,setNotice]=useState("");
 const lock=useRef(false),deadline=useRef(0);
 async function refresh(){try{setData(await api())}catch(e){setError((e as Error).message)}}
 useEffect(()=>{void refresh();const interval=setInterval(()=>{if(!document.hidden)void refresh()},10000);return()=>clearInterval(interval)},[]);
 useEffect(()=>{if(!token)return;const tick=()=>setLeft(Math.max(0,Math.ceil((deadline.current-Date.now())/1000)));tick();const timer=setInterval(tick,250);return()=>clearInterval(timer)},[token]);
 async function generate(){
  if(lock.current)return;lock.current=true;setBusy(true);setError("");setNotice("");setToken(null);setQr("");
  try{const start=Date.now(),t=await api({action:"token"});deadline.current=start+t.ttlSeconds*1000;const url=await (await import("qrcode")).toDataURL(t.code,{width:280,margin:3,errorCorrectionLevel:"M"});setQr(url);setLeft(Math.max(0,Math.ceil((deadline.current-Date.now())/1000)));setToken(t)}catch(e){setError((e as Error).message)}finally{lock.current=false;setBusy(false)}
 }
 return <div className="pa-layout"><section className="card pa-panel pa-student-access"><div className="pa-access-mark"><DoorOpen size={33}/></div><h2>Meu acesso à academia</h2><span className={"pa-pill "+(data?.inside?"green":"neutral")}>{data?.inside?"Entrada em aberto":"Sem entrada em aberto"}</span><p>Gere um QR temporário e apresente à recepção ao entrar ou sair. A leitura depende da política do plano.</p>
  {token&&left>0?<><div className="pa-qr"><img src={qr} width={240} height={240} alt="QR temporário de acesso"/></div><div className="pa-countdown"><Clock size={18}/> Válido por {left}s <div><span style={{width:(left/60*100)+"%"}}/></div></div><button className="btn outline" onClick={async()=>{try{await navigator.clipboard.writeText(token.code);setNotice("Código copiado.")}catch{setNotice("Mostre o QR para a recepção.")}}}><Copy size={16}/> Copiar código</button></>:<div className="pa-qr-placeholder"><QrCode size={60}/><span>{token?"QR expirado":"Código protegido"}</span></div>}
  <button className="btn lime" disabled={busy} onClick={()=>void generate()}><QrCode size={20}/> {busy?"Gerando…":token?"Gerar novo QR":"Gerar QR de acesso"}</button><small>Válido por 60 segundos, para uma única leitura. Não compartilhe o código.</small>{notice&&<p className="club-success">{notice}</p>}{error&&<p className="formerror" role="alert">{error}</p>}
 </section><section className="card pa-panel"><div className="pa-between"><h3><Clock size={19}/> Meus movimentos</h3><button className="btn outline compact" onClick={()=>void refresh()}><RefreshCw size={16}/> Atualizar</button></div>{!data?.visits.length?<p className="pa-empty">Nenhum acesso registrado.</p>:data.visits.map(v=><div className="pa-invoice-row" key={v.id}><div><strong>Entrada {time(v.enteredAt)}</strong><small>{v.exitedAt?"Saída "+time(v.exitedAt):"Saída ainda não registrada"}</small></div><span className={"pa-pill "+(v.exitedAt?"neutral":"green")}>{v.exitedAt?"Concluído":"Em aberto"}</span></div>)}</section></div>
}
