"use client";
import {useEffect,useRef,useState,type FormEvent} from "react";
import {Award,ArrowRight,CalendarCheck,Check,CheckCircle2,ChevronRight,Crown,Dumbbell,Flag,Flame,LockKeyhole,RefreshCw,Search,Settings2,Share2,Shield,ShieldCheck,Sprout,Trophy,Users,X} from "lucide-react";
import {badgeLabels,badgeDetails,levelLabels,levelDescriptions,levels,rulesSchema,type Level,type BadgeId,type EvolutionConfig,type EvolutionEvent,type EvolutionStudent,type EvolutionSummary,type Rules} from "@/lib/evolution";
import {prettyDate,shift} from "@/lib/gym";
import {initials,matchesSearch} from "@/lib/workspace";

type Detail={student:EvolutionStudent;history:EvolutionEvent[];config:EvolutionConfig;day:string;admin:boolean;staff:boolean};
type Dashboard={students:EvolutionStudent[];config:EvolutionConfig;day:string;admin:boolean};
const levelIcons={beginner:Sprout,junior:Shield,experienced:ShieldCheck,master:Crown};
const badgeIcons={first:Flag,consistency:Flame,record:Dumbbell,thirty:CalendarCheck,hundred:Trophy,master:Crown};
const colorByLevel={beginner:"#566779",junior:"#246fb1",experienced:"#8052b6",master:"#a47515"};
const modeNames={promotion:"Promoção",placement:"Classificação inicial",correction:"Correção de nível"};
async function getEvolution<T>(student?:string,signal?:AbortSignal):Promise<T>{
 const r=await fetch("/api/evolution"+(student?"?student="+encodeURIComponent(student):""),{cache:"no-store",signal});
 const d=await r.json();if(!r.ok)throw Error(d.error||"Não foi possível abrir os níveis.");return d as T;
}
async function writeEvolution(b:unknown){
 const r=await fetch("/api/evolution",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(b)});
 const d=await r.json();if(!r.ok)throw Error(d.error||"Não foi possível salvar.");return d;
}
export function useStudentEvolution(studentId:string|undefined){
 const [detail,setDetail]=useState<Detail|null>(null),[error,setError]=useState(""),[loading,setLoading]=useState(false);
 const generation=useRef(0),controller=useRef<AbortController|null>(null);
 async function refresh(){
   if(!studentId)return;
   const n=++generation.current;controller.current?.abort();const abort=new AbortController();controller.current=abort;
   setLoading(true);
   try{const d=await getEvolution<Detail>(studentId,abort.signal);if(n===generation.current){setDetail(d);setError("")}}
   catch(e){if(n===generation.current&&!abort.signal.aborted)setError((e as Error).message||"Sem conexão com os níveis.")}
   finally{if(n===generation.current)setLoading(false)}
 }
 useEffect(()=>{
   setDetail(null);setError("");if(!studentId)return;
   void refresh();const update=()=>{if(!document.hidden&&navigator.onLine)void refresh()};
   const t=setInterval(update,30000);
   window.addEventListener("online",update);document.addEventListener("visibilitychange",update);
   return()=>{generation.current++;controller.current?.abort();clearInterval(t);window.removeEventListener("online",update);document.removeEventListener("visibilitychange",update)}
 },[studentId]);
 return {detail:detail?.student.id===studentId?detail:null,error,loading,refresh};
}
export type StudentEvolutionState=ReturnType<typeof useStudentEvolution>;
export function LevelMark({level,size="normal"}:{level:Level;size?:"normal"|"large"|"small"}){
 const Icon=levelIcons[level];return <span aria-hidden="true" className={"ev-mark ev-"+level+" ev-mark-"+size}><Icon strokeWidth={1.9}/></span>;
}
function Progress({percent,label}:{percent:number;label:string}){
 return <div className="ev-progress" role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent}><span style={{width:percent+"%"}}/></div>;
}
export function EvolutionShortcut({state,open}:{state:StudentEvolutionState;open:()=>void}){
 const s=state.detail?.student;
 if(!s)return state.loading?null:<button className="ev-shortcut card" onClick={open}><LevelMark level="beginner"/><span><small>TRIBO EVOLUTION</small><strong>Meu nível</strong></span><ChevronRight size={20}/></button>;
 return <button className={"ev-shortcut card ev-"+s.state.level} onClick={open}>
   <LevelMark level={s.state.level}/><span><small>TRIBO EVOLUTION</small><strong>{levelLabels[s.state.level]}</strong></span>
   <div className="ev-shortcut-progress">{s.next?<><small>{s.next.eligible?"Aguardando avaliação técnica":s.next.percent===100?"Avaliação física pendente":"Próximo: "+levelLabels[s.next.level]}</small><div><Progress percent={s.next.percent} label="Progresso de treinos e experiência"/><b>{s.next.percent}%</b></div></>:<small>Nível máximo alcançado</small>}</div><ChevronRight size={20}/>
 </button>;
}
function LevelHero({s}:{s:EvolutionSummary}){
 const n=s.next,level=s.state.level;
 return <section className={"ev-hero ev-"+level}>
   <div className="ev-hero-title"><LevelMark level={level} size="large"/><div><span>SEU NÍVEL ATUAL</span><h2>{levelLabels[level]}</h2><p>{levelDescriptions[level]}</p></div></div>
   <div className="ev-ladder" aria-label="Trajetória de níveis">{levels.map((l,i)=><div key={l} className={(l===level?"current ":"")+(i<levels.indexOf(level)?"passed":"")}><span>{i<levels.indexOf(level)?<Check size={15}/>:i+1}</span><small>{levelLabels[l]}</small></div>)}</div>
   <div className="ev-hero-bottom"><div><small>Dias de treino concluído</small><strong>{s.metrics.workouts}</strong></div><div><small>Experiência registrada</small><strong>{s.metrics.days}<span> dias</span></strong></div><div><small>Conquistas</small><strong>{s.badges.filter(b=>b.day).length}<span> / {s.badges.length}</span></strong></div></div>
   {n?<div className="ev-hero-next"><span>{n.eligible?<><CheckCircle2 size={17}/> Requisitos objetivos atingidos</>:n.percent===100?"Avaliação física pendente":"Próximo nível: "+levelLabels[n.level]}</span><strong>{n.percent}%</strong><Progress percent={n.percent} label="Requisitos de treinos e experiência"/></div>:<p className="ev-master-note"><Crown size={18}/> Nível máximo alcançado. Continue sua trajetória com a equipe.</p>}
 </section>;
}
function Requirements({s}:{s:EvolutionSummary}){
 const n=s.next;if(!n)return null;
 return <section className="card ev-card">
   <div className="ev-heading"><div><h2>Próximo nível: {levelLabels[n.level]}</h2><p>O professor valida a técnica antes da promoção.</p></div><LevelMark level={n.level}/></div>
   <div className="ev-requirement"><Dumbbell size={20}/><div><strong>Dias com treino concluído</strong><Progress percent={n.workoutPercent} label="Dias de treino concluído"/></div><b>{Math.min(s.metrics.workouts,n.workouts)}/{n.workouts}</b></div>
   <div className="ev-requirement"><CalendarCheck size={20}/><div><strong>Dias desde o primeiro registro</strong><Progress percent={n.dayPercent} label="Dias de experiência"/></div><b>{Math.min(s.metrics.days,n.days)}/{n.days}</b></div>
   {n.assessment&&<div className="ev-check"><span className={s.metrics.assessment?"ev-ok":"ev-wait"}>{s.metrics.assessment?<CheckCircle2 size={20}/>:<CalendarCheck size={20}/>}</span><span><strong>Avaliação física registrada</strong><small>{s.metrics.assessment?"Requisito atingido":"Aguardando avaliação"}</small></span></div>}
   <div className="ev-check"><span className="ev-wait"><ShieldCheck size={21}/></span><span><strong>Validação técnica</strong><small>{n.eligible?"Pronto para revisão do professor":"Necessária para a mudança de nível"}</small></span></div>
 </section>;
}
function Achievements({s}:{s:EvolutionSummary}){
 return <section className="card ev-card"><div className="ev-heading"><div><h2>Minhas conquistas</h2><p>{s.badges.filter(b=>b.day).length} de {s.badges.length} desbloqueadas</p></div><Trophy size={23}/></div>
   <div className="ev-badges">{s.badges.map(b=>{const Icon=badgeIcons[b.id];return <article className={"ev-badge "+(b.day?"earned":"locked")+" badge-"+b.id} key={b.id}>
     <div className="ev-badge-symbol"><Icon size={28}/>{!b.day&&<LockKeyhole size={12} className="ev-lock"/>}</div><strong>{badgeLabels[b.id]}</strong><small>{b.day?prettyDate(b.day,true):badgeDetails[b.id]}</small>
   </article>})}</div>
 </section>;
}
function LevelBenefits({s,rules}:{s:EvolutionSummary;rules:Rules}){
 const benefit=rules[s.state.level].benefits,c=s.challenge;
 if(!benefit&&!c)return null;
 return <section className="card ev-card"><h2>Benefícios e desafios</h2>
   {benefit&&<div className="ev-benefit"><Award size={21}/><div><strong>Benefícios do nível {levelLabels[s.state.level]}</strong><p>{benefit}</p></div></div>}
   {c&&<div className="ev-challenge"><div className="ev-heading"><div><h3>{c.title}</h3><small>{prettyDate(c.start)} a {prettyDate(c.end)} · {c.status==="completed"?"Concluído":c.status==="upcoming"?"Em breve":c.status==="ended"?"Encerrado":"Em andamento"}</small></div><Flag size={21}/></div><Progress percent={Math.min(100,Math.floor(c.count/c.target*100))} label="Progresso do desafio"/><strong>{c.count} de {c.target} dias com treino concluído</strong></div>}
 </section>;
}
// A certificate is created locally as an image. No student data is sent to a sharing service.
async function certificate(name:string,event:EvolutionEvent){
 const canvas=document.createElement("canvas");canvas.width=1400;canvas.height=900;
 const context=canvas.getContext("2d");if(!context)throw Error("O navegador não suporta a criação do certificado.");const c:CanvasRenderingContext2D=context;
 const accent=colorByLevel[event.to];
 c.fillStyle="#211c1e";c.fillRect(0,0,1400,900);
 const grad=c.createLinearGradient(70,60,1300,850);grad.addColorStop(0,"#fff9f0");grad.addColorStop(1,"#f2e6d7");c.fillStyle=grad;c.fillRect(36,36,1328,828);
 c.strokeStyle=accent;c.lineWidth=4;c.strokeRect(58,58,1284,784);
 c.textAlign="center";c.textBaseline="middle";
 function line(v:string,y:number,size:number,weight:number,color:string,max=1140){
   c.font=weight+" "+size+"px system-ui, sans-serif";while(c.measureText(v).width>max&&size>18){size--;c.font=weight+" "+size+"px system-ui, sans-serif"}c.fillStyle=color;c.fillText(v,700,y);
 }
 line("TRIBO DO CORPO ACADEMIA",137,32,800,"#272127");
 line("TRIBO EVOLUTION",185,22,700,accent);
 c.beginPath();c.arc(700,290,68,0,Math.PI*2);c.fillStyle=accent;c.fill();
 line(String(levels.indexOf(event.to)+1),290,65,800,"#fff");
 line("RECONHECIMENTO DE NÍVEL",405,34,800,"#382e32");line(name,493,58,800,"#211c1e");line(levelLabels[event.to],585,73,800,accent);
 line("Nível reconhecido pela equipe em "+prettyDate(event.day,true),678,26,500,"#473f40");
 line("Reconhecimento interno da academia • "+modeNames[event.mode],765,20,500,"#75696a");
 const blob=await new Promise<Blob>((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(Error("Não foi possível gerar o certificado.")),"image/png"));
 const file=new File([blob],"Tribo-"+levelLabels[event.to]+"-"+event.day+".png",{type:"image/png"});
 if(navigator.canShare?.({files:[file]})&&navigator.share){try{await navigator.share({files:[file],title:"Tribo Evolution"});return "Certificado compartilhado."}catch(e){if((e as Error).name==="AbortError")return ""}}
 const url=URL.createObjectURL(file),a=document.createElement("a");a.href=url;a.download=file.name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);return "Certificado preparado para download.";
}
function History({detail,staff=false}:{detail:Detail;staff?:boolean}){
 const [status,setStatus]=useState(""),[busy,setBusy]=useState("");
 const s=detail.student;
 async function share(e:EvolutionEvent){setBusy(e.id);setStatus("");try{setStatus(await certificate(s.name,e))}catch(e){setStatus((e as Error).message)}finally{setBusy("")}}
 return <section className="card ev-card"><div className="ev-heading"><div><h2>Histórico de níveis</h2><p>Classificações confirmadas pela equipe</p></div><Award size={22}/></div>
   {!detail.history.length?<p className="ev-empty-text">A trajetória começa em Iniciante. A equipe registra a classificação e as promoções aqui.</p>:<div className="ev-timeline">{detail.history.map(e=><article key={e.id}><LevelMark level={e.to}/><div><strong>{levelLabels[e.from]} <ArrowRight size={14}/> {levelLabels[e.to]}</strong><small>{modeNames[e.mode]} · {prettyDate(e.day,true)} · {e.actor}</small>{staff&&e.reason&&<p>{e.reason}</p>}{staff&&e.snapshot&&<small>{e.snapshot.workouts} dias de treino · {e.snapshot.days} dias de experiência · critérios v{e.snapshot.configVersion}</small>}
   {e.mode!=="correction"&&levels.indexOf(e.to)<=levels.indexOf(s.state.level)&&<button className="textbtn" type="button" disabled={!!busy} onClick={()=>void share(e)}><Share2 size={15}/>{busy===e.id?"Gerando…":"Certificado"}</button>}</div></article>)}</div>}
   {status&&<p className="ev-status" role="status">{status}</p>}
 </section>;
}
export function StudentEvolution({state}:{state:StudentEvolutionState}){
 const d=state.detail;
 return <div className="ev-stack">
   {state.error&&<div className="ev-alert" role="alert">{state.error} <button className="textbtn" onClick={()=>void state.refresh()}><RefreshCw size={16}/> Atualizar</button></div>}
   {!d?<section className="card ev-card"><p>{state.loading?"Carregando sua trajetória…":"Não foi possível abrir seu nível."}</p>{!state.loading&&<button className="btn outline" onClick={()=>void state.refresh()}>Tentar novamente</button>}</section>:<>
    <LevelHero s={d.student}/><Requirements s={d.student}/><Achievements s={d.student}/><LevelBenefits s={d.student} rules={d.config.rules}/><History detail={d}/>
   </>}
 </div>;
}

function Settings({config,day,onSave,onCancel}:{config:EvolutionConfig;day:string;onSave:()=>Promise<void>;onCancel:()=>void}){
 const [rules,setRules]=useState<Rules>(()=>structuredClone(config.rules)),[busy,setBusy]=useState(false),[error,setError]=useState("");
 function edit<K extends keyof Rules[Level]>(l:Level,k:K,v:Rules[Level][K]){setRules(old=>({...old,[l]:{...old[l],[k]:v}}))}
 async function save(ev:FormEvent){
   ev.preventDefault();
   const valid=rulesSchema.safeParse(rules);if(!valid.success){setError(valid.error.issues[0]?.message||"Confira os critérios.");return}
   setBusy(true);setError("");
   try{await writeEvolution({action:"settings",expectedVersion:config.version,rules:valid.data});await onSave()}
   catch(e){setError((e as Error).message)}finally{setBusy(false)}
 }
 return <form className="ev-stack" onSubmit={save}><section className="card ev-card"><div className="ev-heading"><div><h2>Critérios, benefícios e desafios</h2><p>Os novos requisitos se aplicam às próximas promoções. Níveis já aprovados não mudam automaticamente.</p></div><button type="button" className="iconbtn" aria-label="Fechar configurações" onClick={onCancel}><X size={21}/></button></div></section>
 {levels.map(l=>{const r=rules[l];return <section className="card ev-card ev-rule" key={l}><div className="ev-heading"><div className="ev-level-name"><LevelMark level={l}/><h2>{levelLabels[l]}</h2></div></div>
   {l!=="beginner"&&<><div className="ev-fields"><label>Dias com treino concluído<input required type="number" min={1} max={3650} value={r.workouts} onChange={e=>edit(l,"workouts",Number(e.target.value))}/></label><label>Dias de experiência<input required type="number" min={1} max={7300} value={r.days} onChange={e=>edit(l,"days",Number(e.target.value))}/></label></div><label className="ev-check-field"><input type="checkbox" checked={r.assessment} onChange={e=>edit(l,"assessment",e.target.checked)}/> Exigir avaliação física registrada</label></>}
   <label>Benefícios (opcional)<textarea maxLength={600} rows={2} value={r.benefits} onChange={e=>edit(l,"benefits",e.target.value)} placeholder="Benefícios ou orientações disponíveis aos alunos deste nível"/></label>
   <label className="ev-check-field"><input type="checkbox" checked={!!r.challenge} onChange={e=>edit(l,"challenge",e.target.checked?{title:"Desafio de frequência",target:8,start:day,end:shift(day,29)}:null)}/> Ativar desafio de dias de treino para este nível</label>
   {r.challenge&&<div className="ev-challenge-fields"><label>Nome do desafio<input required maxLength={100} value={r.challenge.title} onChange={e=>edit(l,"challenge",{...r.challenge!,title:e.target.value})}/></label><div className="ev-fields"><label>Início<input required type="date" value={r.challenge.start} onChange={e=>edit(l,"challenge",{...r.challenge!,start:e.target.value})}/></label><label>Fim<input required type="date" min={r.challenge.start} value={r.challenge.end} onChange={e=>edit(l,"challenge",{...r.challenge!,end:e.target.value})}/></label><label>Meta de dias<input required type="number" min={1} max={365} value={r.challenge.target} onChange={e=>edit(l,"challenge",{...r.challenge!,target:Number(e.target.value)})}/></label></div></div>}
 </section>})}
 {error&&<div className="ev-alert" role="alert">{error}</div>}
 <div className="ev-actions"><button type="button" className="btn outline" onClick={onCancel} disabled={busy}>Cancelar</button><button className="btn lime" disabled={busy}><Check size={18}/>{busy?"Salvando…":"Salvar critérios"}</button></div>
 </form>;
}

function Classify({detail,onSave}:{detail:Detail;onSave:()=>Promise<void>}){
 const s=detail.student,canPromote=!!s.next?.eligible,canPlace=s.state.version===0,canCorrect=detail.admin;
 const [mode,setMode]=useState<EvolutionEvent["mode"]>(canPromote?"promotion":canPlace?"placement":"correction");
 const [target,setTarget]=useState<Level>(s.next?.level||"experienced"),[reason,setReason]=useState(""),[validated,setValidated]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState("");
 const options:Level[]=mode==="promotion"&&s.next?[s.next.level]:levels.filter(l=>l!==s.state.level&&(mode!=="placement"||l!=="beginner"));
 const selected=options.includes(target)?target:options[0];
 const canSave=!!selected&&(mode==="promotion"?canPromote:mode==="placement"?canPlace:canCorrect);
 async function save(ev:FormEvent){
   ev.preventDefault();if(!canSave||!validated||!selected)return;
   if(mode!=="promotion"&&!confirm("Confirma a "+modeNames[mode].toLowerCase()+" para "+levelLabels[selected]+"? Ela será registrada no histórico."))return;
   setBusy(true);setError("");
   try{await writeEvolution({action:"classify",studentId:s.id,level:selected,mode,expectedVersion:s.state.version,configVersion:detail.config.version,validated,reason});await onSave()}
   catch(e){setError((e as Error).message)}finally{setBusy(false)}
 }
 if(!canPromote&&!canPlace&&!canCorrect)return <section className="card ev-card"><h2>Promoção de nível</h2><p>{s.next?"O aluno ainda não atingiu os requisitos objetivos.":"O aluno já está no nível máximo."}</p></section>;
 return <form className="card ev-card ev-review" onSubmit={save}><h2>Validar classificação</h2>
   <label>Tipo de alteração<select value={mode} onChange={e=>{setMode(e.target.value as EvolutionEvent["mode"]);setValidated(false)}}>
    {canPromote&&<option value="promotion">Promoção por requisitos cumpridos</option>}
    {canPlace&&<option value="placement">Classificação inicial por experiência anterior</option>}
    {canCorrect&&<option value="correction">Correção administrativa</option>}
   </select></label>
   <label>Novo nível<select value={selected||""} onChange={e=>{setTarget(e.target.value as Level);setValidated(false)}}>{options.map(l=><option value={l} key={l}>{levelLabels[l]}</option>)}</select></label>
   {mode!=="promotion"&&<p className="ev-hint">Esta alteração não depende das metas automáticas. Registre o motivo da classificação e confirme a avaliação técnica.</p>}
   <label>Justificativa da equipe<textarea required minLength={8} maxLength={500} rows={3} value={reason} onChange={e=>setReason(e.target.value)} placeholder="Registre a avaliação técnica e o motivo da mudança."/></label>
   <label className="ev-check-field"><input type="checkbox" required checked={validated} onChange={e=>setValidated(e.target.checked)}/> Confirmei a técnica e a adequação do nível para o aluno.</label>
   {error&&<p className="ev-alert" role="alert">{error}</p>}
   <button className="btn lime" type="submit" disabled={busy||!validated||reason.trim().length<8||!canSave}><ShieldCheck size={18}/>{busy?"Registrando…":"Confirmar classificação"}</button>
 </form>;
}

export function EvolutionManager({seed,onOpenStudent}:{seed?:string;onOpenStudent:(id:string)=>void}){
 const [dashboard,setDashboard]=useState<Dashboard|null>(null),[detail,setDetail]=useState<Detail|null>(null),[selected,setSelected]=useState(seed||""),[settings,setSettings]=useState(false),[query,setQuery]=useState(""),[filter,setFilter]=useState<Level|"all">("all"),[readyOnly,setReadyOnly]=useState(false),[page,setPage]=useState(1),[loading,setLoading]=useState(true),[error,setError]=useState(""),[detailError,setDetailError]=useState(""),[notice,setNotice]=useState("");
 const current=useRef(0);
 async function load(){setLoading(true);try{setDashboard(await getEvolution<Dashboard>());setError("")}catch(e){setError((e as Error).message)}finally{setLoading(false)}}
 async function loadStudent(id:string){const n=++current.current;setDetailError("");try{const d=await getEvolution<Detail>(id);if(n===current.current)setDetail(d)}catch(e){if(n===current.current){setDetail(null);setDetailError((e as Error).message)}}}
 useEffect(()=>{void load();return()=>{current.current++}},[]);
 useEffect(()=>{setDetail(null);setDetailError("");if(selected)void loadStudent(selected);else current.current++},[selected]);
 function pick(id:string){setSelected(id);setSettings(false);setNotice("");requestAnimationFrame(()=>window.scrollTo({top:0,behavior:"instant"}))}
 async function saved(){setNotice("Classificação registrada com sucesso.");await Promise.all([load(),loadStudent(selected)])}
 if(!dashboard)return <section className="card ev-card"><p>{error||"Carregando Tribo Evolution…"}</p>{error&&<button className="btn outline" onClick={()=>void load()}>Tentar novamente</button>}</section>;
 if(settings&&dashboard.admin)return <Settings key={dashboard.config.version} config={dashboard.config} day={dashboard.day} onCancel={()=>setSettings(false)} onSave={async()=>{await load();setSettings(false);setNotice("Critérios atualizados.")}}/>;
 const students=dashboard.students,eligible=students.filter(s=>s.next?.eligible).length;
 if(selected)return <div className="ev-stack">
   <div className="ev-manager-top"><button className="btn outline compact" onClick={()=>{setSelected("");setNotice("")}}>← Voltar aos níveis</button>{detail&&<button className="btn outline compact" onClick={()=>onOpenStudent(selected)}>Abrir ficha <ArrowRight size={16}/></button>}<button className="iconbtn" aria-label="Atualizar classificação" onClick={()=>void loadStudent(selected)}><RefreshCw size={18}/></button></div>
   {notice&&<p className="ev-status" role="status">{notice}</p>}
   {detailError&&<p role="alert" className="ev-alert">{detailError}</p>}
   {detail&&detail.student.id===selected?<><div className="ev-student-title"><span className="avatar">{initials(detail.student.name)}</span><div><h2>{detail.student.name}</h2><small>Trajetória individual</small></div></div><LevelHero s={detail.student}/><div className="ev-review-grid"><Requirements s={detail.student}/><Classify key={selected+":"+detail.student.state.version+":"+detail.config.version} detail={detail} onSave={saved}/></div><Achievements s={detail.student}/><LevelBenefits s={detail.student} rules={detail.config.rules}/><History detail={detail} staff/></>:!detailError?<section className="card ev-card">Carregando aluno…</section>:null}
 </div>;
 const visible=students.filter(s=>(filter==="all"||s.state.level===filter)&&(!readyOnly||s.next?.eligible)&&matchesSearch(s.name+" "+(s.unit||""),query));
 return <div className="ev-stack">
   {notice&&<p className="ev-status" role="status">{notice}</p>}{error&&<p className="ev-alert" role="alert">{error}</p>}
   <div className="ev-distribution">{levels.map(l=><button key={l} className={"card ev-stat ev-"+l+(filter===l?" selected":"")} aria-pressed={filter===l} onClick={()=>{setFilter(filter===l?"all":l);setPage(1)}}><LevelMark level={l}/><span><small>{levelLabels[l]}</small><strong>{students.filter(s=>s.state.level===l).length}</strong></span></button>)}</div>
   <section className="ev-ready"><div><span className="ev-ready-icon"><ShieldCheck size={24}/></span><div><h2>{eligible} {eligible===1?"aluno pronto para revisão":"alunos prontos para revisão"}</h2><p>Requisitos objetivos atingidos. Aguardam avaliação técnica.</p></div></div><button className="btn outline compact" aria-pressed={readyOnly} onClick={()=>{setReadyOnly(!readyOnly);setPage(1)}}>{readyOnly?"Mostrar todos":"Ver candidatos"} <ChevronRight size={15}/></button></section>
   <section className="card ev-card ev-directory"><div className="ev-heading"><div><h2>Classificação dos alunos</h2><p>{students.length} alunos cadastrados</p></div><div className="ev-actions">{dashboard.admin&&<button className="btn outline compact" onClick={()=>setSettings(true)}><Settings2 size={17}/> Configurar níveis</button>}<button className="iconbtn" aria-label="Atualizar níveis" disabled={loading} onClick={()=>void load()}><RefreshCw size={19}/></button></div></div>
     <div className="ev-filters"><label className="ev-search"><Search size={18}/><input aria-label="Buscar aluno" placeholder="Buscar aluno ou unidade" type="search" value={query} onChange={e=>{setQuery(e.target.value);setPage(1)}}/></label><label><span className="sr-only">Filtrar nível</span><select aria-label="Filtrar nível" value={filter} onChange={e=>{setFilter(e.target.value as Level|"all");setPage(1)}}><option value="all">Todos os níveis</option>{levels.map(l=><option key={l} value={l}>{levelLabels[l]}</option>)}</select></label></div>
     {!visible.length?<div className="ev-empty"><Users size={28}/><strong>Nenhum aluno encontrado</strong><button className="textbtn" onClick={()=>{setQuery("");setFilter("all");setReadyOnly(false);setPage(1)}}>Limpar filtros</button></div>:<div className="ev-student-list">{visible.slice(0,page*30).map(s=><button key={s.id} type="button" className="ev-student-row" onClick={()=>pick(s.id)}><span className="avatar">{initials(s.name)}</span><span className="ev-person"><strong>{s.name}</strong><small>{s.metrics.workouts} dias de treino · {s.metrics.days} dias de experiência</small></span><span className="ev-person-level"><LevelMark level={s.state.level} size="small"/><b>{levelLabels[s.state.level]}</b></span><span className="ev-row-progress">{s.next?<><small>{s.next.eligible?"Pronto para revisão":s.next.percent===100?"Avaliação física pendente":s.next.percent+"% para "+levelLabels[s.next.level]}</small><Progress percent={s.next.percent} label="Requisitos objetivos"/></>:<small>Nível máximo</small>}</span><ChevronRight size={18}/></button>)}</div>}
     {visible.length>page*30&&<button className="btn outline" onClick={()=>setPage(page+1)}>Carregar mais alunos</button>}
   </section>
 </div>;
}
