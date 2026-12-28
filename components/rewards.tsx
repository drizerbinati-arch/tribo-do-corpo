"use client";
import {useEffect,useRef,useState,type FormEvent,type ReactNode} from "react";
import {ArrowDownLeft,ArrowLeft,ArrowRight,ArrowUpRight,Award,CalendarCheck,CheckCircle2,ChevronLeft,ChevronRight,Coins,Dumbbell,Gift,History,Package,Plus,RefreshCw,Search,Settings2,Sparkles,Tag,Trophy,Wallet as WalletIcon,X} from "lucide-react";
import {categoryNames,rewardCategories,ruleLabels,redemptionNames,catalogSchema,type Wallet,type RewardsDashboard,type CatalogItem,type CatalogDraft,type Redemption,type RedemptionStatus,type RewardConfig,type RewardRules,type LedgerEntry} from "@/lib/rewards";
import {prettyDate} from "@/lib/gym";
import {matchesSearch,initials} from "@/lib/workspace";

const fmt=(n:number)=>n.toLocaleString("pt-BR");
const icons={gift:Gift,service:Dumbbell,experience:Sparkles,benefit:Tag};
async function get<T>(query="",signal?:AbortSignal):Promise<T>{
 const r=await fetch("/api/rewards"+query,{cache:"no-store",signal});const d=await r.json();
 if(!r.ok)throw Error(d.error||"Não foi possível consultar os pontos.");return d as T;
}
async function post(body:unknown){
 const r=await fetch("/api/rewards",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)});
 const d=await r.json().catch(()=>({}));if(!r.ok)throw Error(d.error||"Não foi possível concluir. Confira antes de repetir.");return d;
}
const studentQuery=(id:string,offset=0)=>"?student="+encodeURIComponent(id)+"&offset="+offset;
function PointValue({n}:{n:number}){return <span className="rw-point"><Coins size={15}/><strong>{fmt(n)}</strong><small>pts</small></span>}
function Empty({children}:{children:ReactNode}){return <div className="rw-empty"><Gift size={28}/><p>{children}</p></div>}
function Alert({error,message}:{error?:string;message?:string}){return <>{error&&<p className="rw-alert error" role="alert">{error}</p>}{message&&<p className="rw-alert success" role="status">{message}</p>}</>}
function Modal({title,children,onClose,busy=false}:{title:string;children:ReactNode;onClose:()=>void;busy?:boolean}){
 const ref=useRef<HTMLDialogElement>(null);
 useEffect(()=>{const d=ref.current;d?.showModal();return()=>d?.close()},[]);
 return <dialog className="rw-dialog" ref={ref} aria-label={title} onCancel={e=>{e.preventDefault();if(!busy)onClose()}} onClick={e=>{if(e.currentTarget===e.target&&!busy)onClose()}}>
  <div className="rw-dialog-inner"><div className="rw-heading"><h2>{title}</h2><button type="button" className="iconbtn" aria-label="Fechar" disabled={busy} onClick={onClose}><X size={20}/></button></div>{children}</div>
 </dialog>;
}
export function useRewardsWallet(studentId:string|undefined,preview:boolean){
 const [wallet,setWallet]=useState<Wallet|null>(null),[loading,setLoading]=useState(false),[error,setError]=useState("");
 const generation=useRef(0),controller=useRef<AbortController|null>(null);
 async function refresh(credit=true,offset=0){
  if(!studentId)return;const token=++generation.current;
  controller.current?.abort();const c=new AbortController();controller.current=c;setLoading(true);
  try{
    let data=await get<Wallet>(studentQuery(studentId,offset),c.signal);
    if(token!==generation.current)return;
    if(credit&&!preview&&data.config.active){
      await post({action:"sync",studentId});
      if(token!==generation.current)return;
      data=await get<Wallet>(studentQuery(studentId,offset),c.signal);
    }
    if(token===generation.current){setWallet(data);setError("")}
  }catch(e){if(token===generation.current&&!c.signal.aborted)setError((e as Error).message||"Sem conexão com a carteira.")}
  finally{if(token===generation.current)setLoading(false)}
 }
 useEffect(()=>{
   setWallet(null);setError("");if(!studentId)return;
   void refresh();
   const onFocus=()=>{if(!document.hidden&&navigator.onLine)void refresh()};
   document.addEventListener("visibilitychange",onFocus);window.addEventListener("online",onFocus);
   return()=>{generation.current++;controller.current?.abort();document.removeEventListener("visibilitychange",onFocus);window.removeEventListener("online",onFocus)}
 },[studentId,preview]);
 return {wallet:wallet&&wallet.student.id===studentId&&wallet.preview===preview?wallet:null,loading,error,refresh};
}
type WalletState=ReturnType<typeof useRewardsWallet>;
export function RewardsShortcut({state,open}:{state:WalletState;open:()=>void}){
 const w=state.wallet;if(!w?.config.active&&!w?.config.startDay)return null;
 return <button className="rw-shortcut card" onClick={open}><span className="rw-gold-icon"><Gift size={23}/></span><span><strong>Tribo Rewards</strong><small>{w.config.active?"Troque seus pontos por recompensas":"Consultar carteira"}</small></span><span className="rw-short-balance"><b>{fmt(w.balance)}</b><small>pontos</small></span><ChevronRight size={18}/></button>;
}
function WalletHero({w}:{w:Wallet}){
 return <section className="rw-hero"><div className="rw-heading"><div><span className="rw-hero-label">TRIBO REWARDS</span><h2>Seu saldo disponível</h2></div><div className="rw-coin"><Coins size={36}/></div></div>
 <div className="rw-balance">{fmt(w.balance)} <span>pontos</span></div>
 <div className="rw-hero-stats"><div><small>Ganhos por atividades</small><b>{fmt(w.earned)}</b></div><div><small>Em resgates</small><b>{fmt(w.reserved)}</b></div><div><small>Já utilizados</small><b>{fmt(w.spent)}</b></div></div>
 </section>;
}
function EarnRules({config}:{config:RewardConfig}){
 return <section className="card rw-card"><div className="rw-heading"><h2>Como ganhar pontos</h2><Sparkles size={21}/></div>
 <div className="rw-rule-list">{(Object.keys(ruleLabels) as (keyof RewardRules)[]).map((k,i)=>{const Icon=[CalendarCheck,Dumbbell,Award,Trophy,Sparkles][i];return <div key={k}><span className="rw-mini-icon"><Icon size={18}/></span><span>{ruleLabels[k]}</span><b>{config.rules[k]? "+"+fmt(config.rules[k])+" pts":"Desativado"}</b></div>})}</div>
 <p className="rw-muted">Presença e treino contam no máximo uma vez por dia. As outras metas são reconhecidas uma vez por marco, nível ou desafio. Não há pontos por carga, peso corporal ou leitura de QR/NFC isolada. Os pontos não têm valor monetário, não são transferíveis nem convertidos em dinheiro.</p>
 {config.startDay&&<small className="rw-muted">Atividades elegíveis desde {prettyDate(config.startDay,true)}. Os pontos são atualizados ao consultar a carteira.</small>}
 </section>;
}
function Ledger({w,load}:{w:Wallet;load:(offset:number)=>void}){
 return <section className="card rw-card"><div className="rw-heading"><h2>Extrato de pontos</h2><History size={21}/></div>
 {!w.ledger.length?<Empty>Nenhuma movimentação registrada.</Empty>:<div className="rw-list">{w.ledger.map((e:LedgerEntry)=><article className="rw-ledger-row" key={e.key}><span className={"rw-ledger-icon "+(e.amount>0?"plus":"minus")}>{e.amount>0?<ArrowDownLeft size={19}/>:<ArrowUpRight size={19}/>}</span><span><strong>{e.label}</strong><small>{prettyDate(e.day,true)}{e.actor?" · "+e.actor:""}</small></span><b className={e.amount>0?"rw-positive":"rw-negative"}>{e.amount>0?"+":""}{fmt(e.amount)} pts</b></article>)}</div>}
 <div className="rw-pager">{w.historyOffset>0&&<button className="btn outline compact" onClick={()=>load(Math.max(0,w.historyOffset-50))}><ChevronLeft size={16}/> Anterior</button>}{w.hasMore&&<button className="btn outline compact" onClick={()=>load(w.historyOffset+50)}>Mais registros <ChevronRight size={16}/></button>}</div>
 </section>;
}
function Status({status}:{status:RedemptionStatus}){return <span className={"rw-status "+status}>{redemptionNames[status]}</span>}
function RedemptionList({rows,onOpen,staff=false}:{rows:Redemption[];onOpen:(r:Redemption)=>void;staff?:boolean}){
 return rows.length?<div className="rw-list">{rows.map(r=><button type="button" className="rw-redemption" key={r.id} onClick={()=>onOpen(r)}><span className="rw-mini-icon"><Gift size={21}/></span><span className="rw-redemption-name"><strong>{r.title}</strong><small>{staff?r.studentName||r.studentId:prettyDate(r.requestedDay,true)}</small><Status status={r.status}/></span><PointValue n={r.cost}/><ChevronRight size={17}/></button>)}</div>:<Empty>Nenhum resgate encontrado.</Empty>;
}
function CatalogGrid({items,admin=false,balance=0,enabled,onPick}:{items:CatalogItem[];admin?:boolean;balance?:number;enabled:boolean;onPick:(i:CatalogItem)=>void}){
 if(!items.length)return <Empty>{admin?"Cadastre a primeira recompensa para seus alunos.":"A academia ainda não disponibilizou recompensas."}</Empty>;
 return <div className="rw-catalog">{items.map(i=>{
  const Icon=icons[i.category],sold=i.stock===0,affordable=balance>=i.cost;
  return <article className="rw-item" key={i.id}><div className={"rw-item-art "+i.category}><Icon size={40} strokeWidth={1.5}/><span>{categoryNames[i.category]}</span></div><div className="rw-item-info"><div><h3>{i.title}</h3><p>{i.description}</p></div><div className="rw-item-price"><PointValue n={i.cost}/><small>{!i.active?"Inativa":sold?"Esgotado":i.stock===null?"Disponível":i.stock+" disponíveis"}</small></div>
  <button type="button" className={"btn "+(admin?"outline":"primary")} disabled={!admin&&(!enabled||sold||!affordable)} onClick={()=>onPick(i)}>{admin?"Editar recompensa":sold?"Esgotado":!enabled?"Indisponível":!affordable?"Faltam "+fmt(i.cost-balance)+" pts":"Resgatar"}{admin||enabled&&!sold&&affordable?<ChevronRight size={16}/>:null}</button></div></article>;
 })}</div>;
}
function RedemptionModal({row,admin,close,onChange,readOnly=false}:{row:Redemption;admin:boolean;close:()=>void;onChange:(status:RedemptionStatus)=>Promise<void>;readOnly?:boolean}){
 const [detail,setDetail]=useState(row),[action,setAction]=useState<RedemptionStatus|"">(""),[reason,setReason]=useState(""),[busy,setBusy]=useState(false),[error,setError]=useState("");
 useEffect(()=>{const controller=new AbortController();get<{redemption:Redemption}>("?redemption="+encodeURIComponent(row.id),controller.signal).then(d=>setDetail(d.redemption)).catch(e=>{if(!controller.signal.aborted)setError(e.message)});return()=>controller.abort()},[row.id]);
 async function submit(e:FormEvent){e.preventDefault();if(!action||busy)return;setBusy(true);setError("");
  try{await post({action:"transition",redemptionId:detail.id,expectedVersion:detail.version,status:action,reason});await onChange(action);close()}catch(e){setError((e as Error).message)}finally{setBusy(false)}
 }
 return <Modal title="Detalhes do resgate" onClose={close} busy={busy}><div className="rw-receipt"><span className="rw-gold-icon"><Gift size={27}/></span><div><h3>{detail.title}</h3><Status status={detail.status}/></div><PointValue n={detail.cost}/></div>
 <p className="rw-muted">Solicitado em {prettyDate(detail.requestedDay,true)} · {detail.id.slice(0,8).toUpperCase()}</p>
 {detail.events&&<div className="rw-list">{detail.events.map(e=><article key={e.version} className="rw-event"><span className="rw-mini-icon"><CheckCircle2 size={17}/></span><div><strong>{redemptionNames[e.status]}</strong><small>{prettyDate(e.day,true)}{admin?" · "+e.actor:""}</small>{e.reason&&<p>{e.reason}</p>}</div></article>)}</div>}
 {detail.status==="approved"&&<p className="rw-hint">Combine a entrega da recompensa com a recepção da academia.</p>}
 <Alert error={error}/>
 {!readOnly&&!action&&<div className="rw-actions">
 {admin&&detail.status==="requested"&&<button className="btn primary" onClick={()=>setAction("approved")}>Aprovar resgate</button>}
 {admin&&detail.status==="approved"&&<button className="btn primary" onClick={()=>setAction("delivered")}>Confirmar entrega</button>}
 {(detail.status==="requested"||admin&&detail.status==="approved")&&<button className="btn outline" onClick={()=>setAction("cancelled")}>Cancelar resgate</button>}
 </div>}
 {action&&<form className="rw-form" onSubmit={submit}><p className="rw-hint">{action==="cancelled"?"Os pontos serão devolvidos e a unidade reservada voltará ao estoque.":action==="delivered"?"Confirme somente após entregar a recompensa ao aluno.":"A solicitação será aprovada e ficará disponível para retirada."}</p>
 {action==="cancelled"&&admin&&<label>Motivo do cancelamento (visível ao aluno)<textarea required minLength={8} maxLength={300} value={reason} onChange={e=>setReason(e.target.value)}/></label>}
 <div className="rw-actions"><button type="button" className="btn outline" disabled={busy} onClick={()=>setAction("")}>Voltar</button><button type="submit" className="btn primary" disabled={busy}>{busy?"Processando…":"Confirmar"}</button></div></form>}
 </Modal>;
}
export function StudentRewards({state,onNotice}:{state:WalletState;onNotice?:()=>void}){
 const [tab,setTab]=useState<"catalog"|"redemptions"|"ledger"|"rules">("catalog");
 const [category,setCategory]=useState("all"),[pick,setPick]=useState<{item:CatalogItem;requestId:string}|null>(null),[redemption,setRedemption]=useState<Redemption|null>(null),[busy,setBusy]=useState(false),[message,setMessage]=useState(""),[error,setError]=useState("");
 const w=state.wallet;
 async function reload(){await state.refresh(false);onNotice?.()}
 async function redeem(){
  if(!pick||busy)return;setBusy(true);setError("");
  try{await post({action:"redeem",rewardId:pick.item.id,expectedVersion:pick.item.version,requestId:pick.requestId});setPick(null);setTab("redemptions");setMessage("Resgate solicitado! Os pontos foram reservados.");await reload()}
  catch(e){setError((e as Error).message)}finally{setBusy(false)}
 }
 if(!w)return <section className="card rw-card"><Alert error={state.error}/><p>{state.loading?"Carregando carteira…":"Carteira indisponível."}</p><button className="btn outline compact" disabled={state.loading} onClick={()=>void state.refresh()}>Tentar novamente</button></section>;
 if(!w.config.startDay&&!w.config.active)return <section className="card rw-card rw-welcome"><span className="rw-gold-icon"><Gift size={31}/></span><h2>Tribo Rewards está chegando</h2><p>O programa de fidelidade será disponibilizado quando a academia ativar as regras e recompensas.</p><button className="btn outline compact" onClick={()=>void state.refresh()}>Atualizar</button></section>;
 return <div className="rw-stack">
  <WalletHero w={w}/>
  <div className="rw-heading rw-refresh"><span className="rw-muted">{w.preview?"Prévia administrativa · somente consulta":w.config.active?"Carteira de pontos da academia":"Programa pausado · saldo preservado"}</span><button className="btn outline compact" disabled={state.loading||busy} onClick={()=>void state.refresh()}><RefreshCw size={15}/>{state.loading?"Atualizando…":"Atualizar pontos"}</button></div>
  <Alert error={state.error} message={message}/>
  <div className="rw-tabs" role="group" aria-label="Carteira">{([["catalog","Recompensas",Gift],["redemptions","Meus resgates",Package],["ledger","Extrato",History],["rules","Como ganhar",Sparkles]] as const).map(([v,t,Icon])=><button type="button" key={v} aria-pressed={tab===v} onClick={()=>{setTab(v);setMessage("")}}><Icon size={17}/>{t}</button>)}</div>
  {tab==="catalog"&&<section className="card rw-card"><div className="rw-heading"><h2>Escolha sua recompensa</h2><Gift size={21}/></div><div className="rw-chips"><button aria-pressed={category==="all"} onClick={()=>setCategory("all")}>Todas</button>{rewardCategories.map(c=><button key={c} aria-pressed={category===c} onClick={()=>setCategory(c)}>{categoryNames[c]}</button>)}</div><CatalogGrid items={w.catalog.filter(i=>category==="all"||i.category===category)} balance={w.balance} enabled={w.config.active&&!w.preview&&!state.loading&&!state.error} onPick={item=>{setPick({item,requestId:crypto.randomUUID()});setError("")}}/></section>}
  {tab==="redemptions"&&<section className="card rw-card"><div className="rw-heading"><h2>Meus resgates</h2><Package size={20}/></div><RedemptionList rows={w.redemptions} onOpen={setRedemption}/><p className="rw-muted">Até 100 solicitações recentes, incluindo as pendentes. A equipe autoriza a retirada. Você pode cancelar uma solicitação ainda não aprovada.</p></section>}
  {tab==="ledger"&&<Ledger w={w} load={offset=>void state.refresh(false,offset)}/>}
  {tab==="rules"&&<EarnRules config={w.config}/>}
  {pick&&<Modal title="Confirmar resgate" onClose={()=>setPick(null)} busy={busy}><div className="rw-receipt"><span className="rw-gold-icon"><Gift size={26}/></span><h3>{pick.item.title}</h3><PointValue n={pick.item.cost}/></div><div className="rw-summary"><span>Saldo atual</span><b>{fmt(w.balance)} pts</b><span>Valor da recompensa</span><b>−{fmt(pick.item.cost)} pts</b><span>Saldo após reserva</span><b>{fmt(w.balance-pick.item.cost)} pts</b></div><p className="rw-muted">Os pontos e o item serão reservados imediatamente. Aguarde aprovação da recepção. Se cancelar antes da aprovação, os pontos serão devolvidos.</p><Alert error={error}/><div className="rw-actions"><button className="btn outline" disabled={busy} onClick={()=>setPick(null)}>Voltar</button><button className="btn primary" disabled={busy||w.balance<pick.item.cost||!w.config.active} onClick={()=>void redeem()}>{busy?"Solicitando…":"Solicitar recompensa"}</button></div></Modal>}
  {redemption&&<RedemptionModal row={redemption} admin={false} readOnly={w.preview} close={()=>setRedemption(null)} onChange={async()=>{await reload();setMessage("Resgate cancelado. Pontos devolvidos à carteira.")}}/>}
 </div>;
}
function SettingsForm({config,onSave}:{config:RewardConfig;onSave:()=>Promise<void>}){
 const [rules,setRules]=useState(config.rules),[active,setActive]=useState(config.active),[busy,setBusy]=useState(false),[error,setError]=useState("");
 async function submit(e:FormEvent){e.preventDefault();if(busy)return;setBusy(true);setError("");try{await post({action:"settings",expectedVersion:config.version,active,rules});await onSave()}catch(e){setError((e as Error).message)}finally{setBusy(false)}}
 return <form className="card rw-card rw-form" onSubmit={submit}><div className="rw-heading"><div><h2>Regras de pontuação</h2><p className="rw-muted">Defina o valor de cada atividade. Zero desativa a categoria.</p></div><Settings2 size={22}/></div>
 <label className="rw-check rw-activation"><input type="checkbox" checked={active} onChange={e=>setActive(e.target.checked)}/><span><strong>Programa ativo</strong><small>{config.startDay?"Pausa conserva os saldos e resgates. Atividades pendentes podem ser creditadas na reativação.":"A carteira começa a acumular pontos a partir do dia da primeira ativação."}</small></span></label>
 <div className="rw-settings-grid">{(Object.keys(ruleLabels) as (keyof RewardRules)[]).map(k=><label key={k}>{ruleLabels[k]}<span className="rw-input-suffix"><input required type="number" min={0} max={10000} step={1} value={rules[k]} onChange={e=>setRules(r=>({...r,[k]:Number(e.target.value)}))}/><span>pts</span></span></label>)}</div>
 <p className="rw-hint">Pontos já creditados não são recalculados. Registros ainda não creditados usam a regra vigente quando a carteira é atualizada. A bonificação de conquistas exige treinos verificados; não considera recordes de carga.</p>
 <Alert error={error}/><button className="btn primary" disabled={busy} type="submit">{busy?"Salvando…":!config.startDay&&active?"Ativar e salvar regras":"Salvar regras"}</button></form>;
}
const newItem:CatalogDraft={title:"",description:"",category:"gift",cost:100,stock:1,active:true};
function CatalogForm({item,close,onSave}:{item?:CatalogItem;close:()=>void;onSave:()=>Promise<void>}){
 const [draft,setDraft]=useState<CatalogDraft>(item||newItem),[id]=useState(()=>item?.id||crypto.randomUUID()),[busy,setBusy]=useState(false),[error,setError]=useState("");
 function set<K extends keyof CatalogDraft>(k:K,v:CatalogDraft[K]){setDraft(d=>({...d,[k]:v}))}
 async function submit(e:FormEvent){e.preventDefault();if(busy)return;const v=catalogSchema.safeParse(draft);if(!v.success){setError("Confira o nome, descrição, pontos e estoque.");return}
  setBusy(true);setError("");try{await post({action:"catalog",id,expectedVersion:item?.version||0,item:v.data});await onSave();close()}catch(e){setError((e as Error).message)}finally{setBusy(false)}}
 return <Modal title={item?"Editar recompensa":"Nova recompensa"} onClose={close} busy={busy}><form className="rw-form" onSubmit={submit}>
  <label>Nome<input required minLength={3} maxLength={90} value={draft.title} onChange={e=>set("title",e.target.value)} placeholder="Ex.: Squeeze da academia"/></label>
  <label>Descrição e condições de retirada<textarea required minLength={3} maxLength={500} rows={3} value={draft.description} onChange={e=>set("description",e.target.value)} placeholder="Descreva o que está incluído e onde retirar."/></label>
  <label>Categoria<select value={draft.category} onChange={e=>set("category",e.target.value as CatalogDraft["category"])}>{rewardCategories.map(c=><option key={c} value={c}>{categoryNames[c]}</option>)}</select></label>
  <div className="rw-fields"><label>Valor em pontos<input required type="number" min={1} max={1000000} value={draft.cost} onChange={e=>set("cost",Number(e.target.value))}/></label><label>Estoque disponível<input required={draft.stock!==null} disabled={draft.stock===null} type="number" min={0} max={1000000} value={draft.stock??""} onChange={e=>set("stock",Number(e.target.value))}/></label></div>
  <label className="rw-check"><input type="checkbox" checked={draft.stock===null} onChange={e=>set("stock",e.target.checked?null:1)}/> Sem limite de unidades</label>
  <label className="rw-check"><input type="checkbox" checked={draft.active} onChange={e=>set("active",e.target.checked)}/> Visível no catálogo do aluno</label>
  <p className="rw-muted">Estoque disponível exclui unidades já reservadas. Benefícios e descontos são entregues manualmente; não alteram mensalidades.</p>
  <Alert error={error}/><div className="rw-actions"><button type="button" className="btn outline" disabled={busy} onClick={close}>Voltar</button><button type="submit" className="btn primary" disabled={busy}>{busy?"Salvando…":"Salvar recompensa"}</button></div>
 </form></Modal>;
}
function Adjustment({wallet,close,onSave}:{wallet:Wallet;close:()=>void;onSave:()=>Promise<void>}){
 const [amount,setAmount]=useState(""),[reason,setReason]=useState(""),[busy,setBusy]=useState(false),[error,setError]=useState(""),[requestId]=useState(()=>crypto.randomUUID());
 async function submit(e:FormEvent){e.preventDefault();if(busy)return;setBusy(true);setError("");try{await post({action:"adjust",studentId:wallet.student.id,requestId,amount:Number(amount),reason});await onSave();close()}catch(e){setError((e as Error).message)}finally{setBusy(false)}}
 return <Modal title="Ajuste de pontos" onClose={close} busy={busy}><form className="rw-form" onSubmit={submit}><strong>{wallet.student.name} · {fmt(wallet.balance)} pts disponíveis</strong><label>Quantidade (negativa para retirar, positiva para adicionar)<input required type="number" min={-100000} max={100000} step={1} value={amount} onChange={e=>setAmount(e.target.value)}/></label><label>Justificativa (visível no extrato do aluno)<textarea required minLength={8} maxLength={300} value={reason} onChange={e=>setReason(e.target.value)}/></label><p className="rw-hint">O ajuste é registrado separadamente no extrato. Não é possível deixar a carteira negativa.</p><Alert error={error}/><button className="btn primary" disabled={busy||!Number(amount)} type="submit">{busy?"Registrando…":"Registrar ajuste"}</button></form></Modal>;
}
function StaffWallet({id,back,onChange}:{id:string;back:()=>void;onChange:()=>Promise<void>}){
 const state=useRewardsWallet(id,true),w=state.wallet,[adjust,setAdjust]=useState(false),[redemption,setRedemption]=useState<Redemption|null>(null),[syncing,setSyncing]=useState(false),[syncError,setSyncError]=useState("");
 async function refresh(){await state.refresh(false);await onChange()}
 async function sync(){if(syncing)return;setSyncing(true);setSyncError("");try{if(w?.config.active)await post({action:"sync",studentId:id});await refresh()}catch(e){setSyncError((e as Error).message)}finally{setSyncing(false)}}
 return <div className="rw-stack"><div className="rw-heading"><button className="btn outline compact" onClick={back}><ArrowLeft size={17}/> Carteiras</button><button className="btn outline compact" onClick={()=>void sync()} disabled={state.loading||syncing}><RefreshCw size={15}/> {syncing?"Atualizando…":"Atualizar pontos"}</button></div><Alert error={state.error||syncError}/>
 {w?<><div className="rw-heading"><h2>{w.student.name}</h2>{w.config.startDay&&<button className="btn primary compact" onClick={()=>setAdjust(true)}><Plus size={16}/> Ajustar pontos</button>}</div><WalletHero w={w}/><Ledger w={w} load={offset=>void state.refresh(false,offset)}/><section className="card rw-card"><h2>Resgates do aluno</h2><RedemptionList rows={w.redemptions} onOpen={setRedemption}/></section>{adjust&&<Adjustment wallet={w} close={()=>setAdjust(false)} onSave={refresh}/>} {redemption&&<RedemptionModal row={redemption} admin close={()=>setRedemption(null)} onChange={refresh}/>}</>:<section className="card rw-card"><p>Carregando carteira…</p></section>}
 </div>;
}
export function RewardsManager({seed}:{seed?:string}){
 const [data,setData]=useState<RewardsDashboard|null>(null),[tab,setTab]=useState<"redemptions"|"catalog"|"wallets"|"settings">(seed?"wallets":"redemptions"),[sid,setSid]=useState<string|undefined>(seed),[query,setQuery]=useState(""),[filter,setFilter]=useState("all"),[page,setPage]=useState(1),[editing,setEditing]=useState<CatalogItem|"new"|null>(null),[redemption,setRedemption]=useState<Redemption|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState(""),[message,setMessage]=useState("");
 const seq=useRef(0);
 async function refresh(offset=0,status=filter){const n=++seq.current;try{const d=await get<RewardsDashboard>("?offset="+offset+(status==="all"?"":"&status="+encodeURIComponent(status)));if(n===seq.current){setData(d);setError("")}}catch(e){if(n===seq.current)setError((e as Error).message)}}
 useEffect(()=>{void refresh();return()=>{seq.current++}},[]);
 async function sync(){if(busy)return;setBusy(true);setError("");setMessage("");try{const r=await post({action:"sync"});await refresh();setMessage(fmt(r.credited||0)+" novos créditos registrados.")}catch(e){setError((e as Error).message)}finally{setBusy(false)}}
 async function saved(){await refresh();setMessage("Alterações salvas.")}
 if(sid)return <StaffWallet key={sid} id={sid} back={()=>{setSid(undefined);void refresh()}} onChange={()=>refresh()}/>;
 if(!data)return <section className="card rw-card"><Alert error={error}/><p>{error?"Não foi possível abrir o programa.":"Carregando o programa de fidelidade…"}</p><button className="btn outline" onClick={()=>void refresh()}>Atualizar</button></section>;
 const {totals,config}=data,students=data.students.filter(s=>matchesSearch(s.name,query)),rows=data.redemptions;
 return <div className="rw-stack">
  <section className="rw-admin-banner"><div><span className="rw-hero-label">PROGRAMA DE FIDELIDADE</span><h2>{config.active?"Programa ativo":config.startDay?"Programa pausado":"Prepare seu programa"}</h2><p>{config.active?"Acompanhe as carteiras e as recompensas dos alunos.":config.startDay?"Programa pausado. Os saldos e resgates estão preservados.":"Ative o programa quando as regras e o catálogo estiverem prontos."}</p></div><div className="rw-admin-banner-actions"><button className="btn" onClick={()=>setTab("settings")}><Settings2 size={17}/> Configurar</button></div></section>
  <div className="rw-kpis">{[{label:"Pontos em carteiras",n:totals.balance,Icon:WalletIcon},{label:"Pontos reservados",n:totals.reserved,Icon:Coins},{label:"Resgates pendentes",n:totals.pending,Icon:Package},{label:"Pontos já utilizados",n:totals.spent,Icon:Trophy}].map(({label,n,Icon})=><section key={label} className="card rw-kpi"><span className="rw-gold-icon"><Icon size={22}/></span><div><small>{label}</small><strong>{fmt(n)}</strong></div></section>)}</div>
  <div className="rw-heading rw-refresh"><span className="rw-muted">{data.students.length} alunos reais · {fmt(totals.earned)} pts ganhos por atividades</span><button className="btn outline compact" disabled={!config.active||busy} onClick={()=>void sync()}><RefreshCw size={16}/>{busy?"Atualizando…":"Atualizar todos os pontos"}</button></div>
  <Alert error={error} message={message}/>
  <div className="rw-tabs" role="group" aria-label="Gestão de recompensas">{([["redemptions","Resgates",Package],["catalog","Catálogo",Gift],["wallets","Carteiras",WalletIcon],["settings","Regras",Settings2]] as const).map(([t,label,Icon])=><button key={t} aria-pressed={tab===t} onClick={()=>{setTab(t);setMessage("")}}><Icon size={18}/>{label}{t==="redemptions"&&totals.pending>0&&<b>{totals.pending}</b>}</button>)}</div>
  {tab==="redemptions"&&<section className="card rw-card"><div className="rw-heading"><div><h2>Solicitações de resgate</h2><p className="rw-muted">Aprovar, registrar entrega ou devolver os pontos.</p></div><button className="iconbtn" aria-label="Atualizar resgates" onClick={()=>void refresh(data.offset)}><RefreshCw size={19}/></button></div><label className="rw-filter">Situação<select value={filter} onChange={e=>{setFilter(e.target.value);void refresh(0,e.target.value)}}><option value="all">Todas as situações</option>{Object.entries(redemptionNames).map(([v,t])=><option key={v} value={v}>{t}</option>)}</select></label><RedemptionList rows={rows} staff onOpen={setRedemption}/><div className="rw-pager">{data.offset>0&&<button className="btn outline compact" onClick={()=>void refresh(Math.max(0,data.offset-50))}>Anterior</button>}{data.hasMore&&<button className="btn outline compact" onClick={()=>void refresh(data.offset+50)}>Próximas solicitações</button>}</div></section>}
  {tab==="catalog"&&<section className="card rw-card"><div className="rw-heading"><h2>Catálogo de recompensas</h2><button className="btn primary compact" onClick={()=>setEditing("new")}><Plus size={16}/> Nova recompensa</button></div><CatalogGrid items={data.catalog} admin enabled onPick={setEditing}/></section>}
  {tab==="wallets"&&<section className="card rw-card"><div className="rw-heading"><h2>Carteiras dos alunos</h2><WalletIcon size={21}/></div><label className="rw-search"><Search size={18}/><input aria-label="Buscar carteira" placeholder="Buscar aluno" value={query} onChange={e=>{setQuery(e.target.value);setPage(1)}}/></label><div className="rw-list">{students.slice(0,page*30).map(s=><button className="rw-wallet-row" key={s.id} onClick={()=>setSid(s.id)}><span className="avatar">{initials(s.name)}</span><span><strong>{s.name}</strong><small>{fmt(s.reserved)} pts reservados</small></span><PointValue n={s.balance}/><ChevronRight size={18}/></button>)}</div>{!students.length&&<Empty>Nenhuma carteira encontrada.</Empty>}{students.length>page*30&&<button className="btn outline" onClick={()=>setPage(p=>p+1)}>Carregar mais alunos</button>}</section>}
  {tab==="settings"&&<SettingsForm key={config.version} config={config} onSave={saved}/>}
  {editing&&<CatalogForm item={editing==="new"?undefined:editing} close={()=>setEditing(null)} onSave={saved}/>}
  {redemption&&<RedemptionModal row={redemption} admin close={()=>setRedemption(null)} onChange={saved}/>}
 </div>;
}
