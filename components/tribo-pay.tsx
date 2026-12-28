"use client";
import {useEffect,useRef,useState,type FormEvent} from "react";
import {Wallet,QrCode,Copy,CheckCircle2,CalendarClock,RefreshCw,Settings2,Plus,Search,Receipt,TriangleAlert,X} from "lucide-react";
import {moneyCents,type Invoice,type PaySettings,type PayStudent} from "@/lib/tribo-pay";
import {prettyDate} from "@/lib/gym";

type Data={invoices:Invoice[];students?:PayStudent[];day:string;configured?:boolean;settings?:PaySettings|null;canConfigure?:boolean};
async function api(body?:unknown):Promise<any>{
 const r=await fetch("/api/pay",body?{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body),cache:"no-store"}:{cache:"no-store"}),d=await r.json();
 if(!r.ok)throw Error(d.error||"Não foi possível consultar o Tribo Pay.");return d;
}
function usePay(){
 const [data,setData]=useState<Data|null>(null),[error,setError]=useState(""),[notice,setNotice]=useState(""),[busy,setBusy]=useState(false);
 const lock=useRef(false);
 async function refresh(){try{setData(await api())}catch(e){setError((e as Error).message)}}
 useEffect(()=>{void refresh()},[]);
 async function act(body:unknown,msg:string){
  if(lock.current)return false;lock.current=true;setBusy(true);setError("");setNotice("");
  try{await api(body);setNotice(msg);await refresh();return true}catch(e){setError((e as Error).message);return false}finally{lock.current=false;setBusy(false)}
 }
 return {data,error,notice,busy,act,refresh};
}
const status=(i:Invoice,day:string)=>i.status==="paid"?"Recebido":i.status==="cancelled"?"Cancelado":i.due<day?"Vencido":"Em aberto";
function Badge({invoice,day}:{invoice:Invoice;day:string}){return <span className={"pa-pill "+(invoice.status==="paid"?"green":invoice.status==="open"&&invoice.due<day?"red":"neutral")}>{status(invoice,day)}</span>}
export function PixCode({invoice}:{invoice:Invoice}){
 const [qr,setQr]=useState(""),[notice,setNotice]=useState("");
 useEffect(()=>{let active=true;setQr("");setNotice("");import("qrcode").then(m=>m.toDataURL(invoice.pixPayload,{width:260,margin:3,errorCorrectionLevel:"M"})).then(v=>{if(active)setQr(v)}).catch(()=>{if(active)setNotice("QR indisponível. Use o Pix Copia e Cola.")});return()=>{active=false}},[invoice.pixPayload]);
 return <div className="pa-pix"><div className="pa-qr">{qr?<img src={qr} alt="QR Code Pix da cobrança" width={210} height={210}/>:<QrCode size={44}/>}</div><div><strong>{invoice.merchant}</strong><h3>{moneyCents(invoice.amountCents)}</h3><p>Confira o nome real do recebedor no seu aplicativo bancário antes de pagar.</p><label>Pix Copia e Cola<textarea readOnly rows={3} value={invoice.pixPayload} onFocus={e=>e.currentTarget.select()}/></label><button type="button" className="btn lime" onClick={async()=>{try{await navigator.clipboard.writeText(invoice.pixPayload);setNotice("Código copiado.")}catch{setNotice("Selecione e copie o código acima.")}}}><Copy size={17}/> Copiar Pix</button>{notice&&<small role="status">{notice}</small>}<small>Referência: {invoice.txid}</small></div></div>
}
export function PayManagement({onChange}:{onChange?:()=>void}){
 const {data,error,notice,busy,act,refresh}=usePay();
 const [filter,setFilter]=useState("open"),[search,setSearch]=useState(""),[selected,setSelected]=useState(""),[form,setForm]=useState<"issue"|"settings"|null>(null),[detail,setDetail]=useState<{id:string;action:"pix"|"settle"|"cancel"}|null>(null);
 const list=data?.invoices||[],people=data?.students||[],day=data?.day||"",student=people.find(s=>s.id===selected),inv=list.find(i=>i.id===detail?.id);
 const panelRef=useRef<HTMLElement>(null);
 useEffect(()=>{if(detail)panelRef.current?.scrollIntoView({block:"start",behavior:"smooth"})},[detail]);
 const available=people.filter(s=>s.ready&&!list.some(i=>i.studentId===s.id&&i.due===s.due&&i.status!=="cancelled"));
 const visible=list.filter(i=>(filter==="all"||filter==="late"&&i.status==="open"&&i.due<day||filter===i.status)&&i.studentName.toLocaleLowerCase("pt-BR").includes(search.toLocaleLowerCase("pt-BR")));
 const sum=(rows:Invoice[])=>moneyCents(rows.reduce((n,i)=>n+i.amountCents,0));
 async function issue(e:FormEvent){e.preventDefault();if(!student)return;if(await act({action:"issue",studentId:student.id,due:student.due,nextDue:student.nextDue,amountCents:student.amountCents},"Cobrança emitida. O aluno já pode consultar o Pix.")){setForm(null);setSelected("");setFilter("open")}}
 return <div className="pa-layout">
  <section className="pa-hero"><div className="pa-hero-icon"><Wallet size={31}/></div><div><span className="pa-kicker">TRIBO PAY</span><h2>Mensalidades sem complicação</h2><p>Emita Pix, confira o extrato e renove a assinatura sem duplicar recebimentos.</p></div><button className="btn lime" disabled={busy||!data?.configured||!available.length} onClick={()=>{setForm("issue");setDetail(null);setSelected(available[0]?.id||"")}}><Plus size={19}/> Nova cobrança</button></section>
  <div className="pa-metrics"><article><span><CalendarClock size={18}/> Em aberto</span><strong>{sum(list.filter(i=>i.status==="open"))}</strong><small>{list.filter(i=>i.status==="open").length} cobranças</small></article><article><span><TriangleAlert size={18}/> Vencidas</span><strong>{sum(list.filter(i=>i.status==="open"&&i.due<day))}</strong><small>Aguardando conciliação</small></article><article><span><CheckCircle2 size={18}/> Recebido no mês</span><strong>{sum(list.filter(i=>i.status==="paid"&&i.paidOn?.startsWith(day.slice(0,7))))}</strong><small>Confirmado no extrato</small></article></div>
  <section className="card pa-panel pa-between"><div><h3><Settings2 size={19}/> Recebedor Pix</h3><p>{data?.configured?data.settings?data.settings.merchant+" · "+data.settings.city:"Recebedor configurado":"Cadastre a chave Pix da academia para emitir a primeira cobrança."}</p><small>Modo atual: Pix estático, conciliação manual. Não há conexão com o banco.</small></div>{data?.canConfigure&&<button className="btn outline" disabled={busy} onClick={()=>{setForm("settings");setDetail(null)}}><Settings2 size={17}/> Configurar</button>}</section>
  {form==="settings"&&data?.canConfigure&&<form className="card pa-panel pa-form" onSubmit={async e=>{e.preventDefault();const f=new FormData(e.currentTarget);if(await act({action:"settings",pixKey:f.get("pixKey"),merchant:f.get("merchant"),city:f.get("city"),version:data.settings?.version||0,currentPassword:f.get("currentPassword")},"Recebedor Pix atualizado."))setForm(null)}}>
   <h3>Configurar Pix da academia</h3><p>Use a chave de uma conta da academia. Antes de divulgar cobranças, valide o recebedor no banco. Cobranças antigas não são alteradas.</p>
   <label>Chave Pix<input name="pixKey" defaultValue={data.settings?.pixKey} required maxLength={77} placeholder="Chave aleatória, e-mail, CPF/CNPJ ou +55…"/></label>
   <div className="pa-fields"><label>Nome do recebedor<input name="merchant" defaultValue={data.settings?.merchant} maxLength={25} required placeholder="TRIBO DO CORPO"/></label><label>Cidade<input name="city" defaultValue={data.settings?.city} maxLength={15} required placeholder="MOCOCA"/></label></div>
   <label>Confirme sua senha atual<input type="password" name="currentPassword" autoComplete="current-password" required maxLength={128}/></label><div className="pa-actions"><button className="btn outline" type="button" onClick={()=>setForm(null)} disabled={busy}>Cancelar</button><button className="btn lime" disabled={busy}>Salvar recebedor</button></div>
  </form>}
  {form==="issue"&&<form className="card pa-panel pa-form" onSubmit={issue}>
   <h3>Emitir cobrança de renovação</h3><label>Aluno e vencimento<select value={selected} onChange={e=>setSelected(e.target.value)} required><option value="">Selecione</option>{available.map(s=><option key={s.id} value={s.id}>{s.name} · {prettyDate(s.due)} · {moneyCents(s.amountCents)}</option>)}</select></label>
   {student&&<div className="pa-callout"><b>{student.plan} · {moneyCents(student.amountCents)}</b><p>Vencimento: {prettyDate(student.due)} · Após conciliação: {prettyDate(student.nextDue)}</p></div>}
   <p>O valor e o próximo vencimento são obtidos do plano cadastrado. Para ajustar o plano, utilize Gestão ou Clube VIP.</p><div className="pa-actions"><button className="btn outline" type="button" disabled={busy} onClick={()=>setForm(null)}>Cancelar</button><button className="btn lime" disabled={busy||!student}>Gerar cobrança Pix</button></div>
  </form>}
  {error&&<p className="formerror" role="alert">{error}</p>}{notice&&<p className="club-success" role="status">{notice}</p>}
  <section className="card pa-panel"><div className="pa-between"><h3><Receipt size={19}/> Cobranças</h3><button className="btn outline compact" onClick={()=>void refresh()} disabled={busy}><RefreshCw size={16}/> Atualizar</button></div>
   <div className="pa-filters"><label><Search size={16}/><input placeholder="Buscar aluno" value={search} onChange={e=>setSearch(e.target.value)}/></label><select aria-label="Situação da cobrança" value={filter} onChange={e=>setFilter(e.target.value)}><option value="open">Em aberto</option><option value="late">Vencidas</option><option value="paid">Recebidas</option><option value="cancelled">Canceladas</option><option value="all">Todas</option></select></div>
   {!data?<p>Carregando cobranças…</p>:!visible.length?<div className="pa-empty">Nenhuma cobrança nesta visão.</div>:visible.map(i=><article key={i.id} className="pa-invoice-row"><div><strong>{i.studentName}</strong><small>Vencimento {prettyDate(i.due)} · {i.txid}</small>{i.paidOn&&<small>Recebido em {prettyDate(i.paidOn)} · {i.bankReference}</small>}{i.cancelReason&&<small>{i.cancelReason}</small>}{i.status==="open"&&!i.pixPayload&&<small className="negative">Plano alterado · confira ou cancele.</small>}</div><div><strong>{moneyCents(i.amountCents)}</strong><Badge invoice={i} day={day}/></div>{i.status==="open"&&<div className="pa-actions"><button className="btn outline compact" disabled={!i.pixPayload} onClick={()=>{setDetail({id:i.id,action:"pix"});setForm(null)}}><QrCode size={16}/> Pix</button><button className="btn lime compact" disabled={!i.pixPayload} onClick={()=>{setDetail({id:i.id,action:"settle"});setForm(null)}}><CheckCircle2 size={16}/> Conciliar</button><button className="btn outline compact" onClick={()=>{setDetail({id:i.id,action:"cancel"});setForm(null)}}>Cancelar</button></div>}</article>)}
  </section>
  {inv&&detail&&inv.status==="open"&&<section ref={panelRef} className="card pa-panel" key={inv.id+detail.action}><div className="pa-between"><h3>{detail.action==="pix"?"Cobrança Pix":detail.action==="settle"?"Conciliar recebimento":"Cancelar cobrança"} · {inv.studentName}</h3><button className="iconbtn" onClick={()=>setDetail(null)} aria-label="Fechar"><X size={20}/></button></div>
   {detail.action==="pix"?<PixCode invoice={inv}/>:detail.action==="settle"?<form className="pa-form" onSubmit={async e=>{e.preventDefault();const f=new FormData(e.currentTarget),val=String(f.get("amount")).replace(",",".");if(await act({action:"settle",id:inv.id,version:inv.version,paidOn:f.get("paidOn"),amountCents:Math.round(Number(val)*100),bankReference:f.get("ref"),confirmed:f.get("confirm")==="on"},"Pix conciliado. Recebimento e renovação registrados.")){setDetail(null);onChange?.()}}}>
    <div className="pa-callout"><b>{moneyCents(inv.amountCents)}</b><p>Confirme somente após localizar o crédito efetivo na sua conta. A data da próxima mensalidade será {prettyDate(inv.nextDue)}.</p></div>
    <div className="pa-fields"><label>Data do crédito<input type="date" name="paidOn" defaultValue={day} max={day} required/></label><label>Valor recebido (R$)<input name="amount" inputMode="decimal" defaultValue={(inv.amountCents/100).toFixed(2)} required pattern="[0-9]+([.,][0-9]{1,2})?"/></label></div>
    <label>ID End-to-End do Pix<input name="ref" autoComplete="off" placeholder="E… (32 caracteres do comprovante/extrato)" minLength={32} maxLength={32} required/></label><label className="pa-check"><input type="checkbox" name="confirm" required/> Conferi o crédito no extrato, o valor e o identificador. O pagamento corresponde a esta cobrança.</label><button className="btn lime" disabled={busy}>Confirmar recebimento e renovar</button>
   </form>:<form className="pa-form" onSubmit={async e=>{e.preventDefault();const f=new FormData(e.currentTarget);if(await act({action:"cancel",id:inv.id,version:inv.version,reason:f.get("reason")},"Cobrança cancelada no portal."))setDetail(null)}}><p>O cancelamento no portal não invalida um Pix estático já copiado. Confira o banco antes de cancelar e não faça reembolso automático.</p><label>Motivo<textarea name="reason" required minLength={5} maxLength={250}/></label><button className="btn outline" disabled={busy}>Confirmar cancelamento</button></form>}
  </section>}
 </div>
}
export function StudentPay(){
 const {data,error,refresh}=usePay(),[show,setShow]=useState("");
 return <div className="pa-layout"><section className="card pa-panel pa-between"><div><h3><Wallet size={21}/> Minhas mensalidades</h3><p>Pague pelo Pix e acompanhe a confirmação pela recepção.</p></div><button className="btn outline compact" onClick={()=>void refresh()}><RefreshCw size={16}/> Atualizar</button></section>{error&&<p className="formerror">{error}</p>}{!data?<p>Carregando…</p>:!data.invoices.length?<section className="card pa-panel pa-empty">Nenhuma cobrança emitida. Consulte a recepção.</section>:data.invoices.map(i=><section className="card pa-panel" key={i.id}><div className="pa-between"><div><small>Mensalidade · {prettyDate(i.due)}</small><h2>{moneyCents(i.amountCents)}</h2></div><Badge invoice={i} day={data.day}/></div>{i.status==="paid"?<p>Recebido em {prettyDate(i.paidOn!)} · Vencimento renovado para {prettyDate(i.nextDue)}.</p>:i.status==="open"?(i.pixPayload?<><button className="btn lime" onClick={()=>setShow(show===i.id?"":i.id)}><QrCode size={19}/> {show===i.id?"Ocultar Pix":"Pagar com Pix"}</button>{show===i.id&&<PixCode invoice={i}/>}<small>A confirmação depende da conferência pela academia. Não repita o pagamento se já pagou.</small></>:<p>Seu plano foi alterado. Consulte a recepção antes de pagar.</p>):<small>Cobrança cancelada; procure a recepção se já tiver pago.</small>}</section>)}</div>
}
