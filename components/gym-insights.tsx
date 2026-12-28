"use client";
import {useEffect,useState} from "react";
import {CalendarDays, Check, Clock3, Dumbbell, Users, Wallet, TrendingUp} from "lucide-react";
import {type Entry,type Student,type Assessment,type Session,type Checkin,prettyDate,fmt,shift,today} from "@/lib/gym";

export function TrainingProgress({sessions}:{sessions:Session[]}) {
  const done=sessions.flatMap(s=>s.items.filter(e=>e.done).map(e=>({...e,date:s.date})));
  const names=[...new Set(done.map(e=>e.name))].sort((a,b)=>a.localeCompare(b,"pt-BR"));
  const [chosen,setChosen]=useState("");
  const name=names.includes(chosen)?chosen:names[0]??"";
  const history=done.filter(e=>e.name===name).sort((a,b)=>b.date.localeCompare(a.date));
  const max=history.length?Math.max(...history.map(e=>e.kg)):0;
  const currency=(n:number)=>fmt(n,1)+" kg";
  return <section className="card load-card"><div className="cardhead"><h2>Histórico de cargas</h2><TrendingUp size={19}/></div>{names.length?<><label className="chart-indicator">Exercício<select value={name} onChange={e=>setChosen(e.target.value)} aria-label="Exercício do histórico">{names.map(n=><option key={n}>{n}</option>)}</select></label><div className="insight-kpis"><div><small>Maior carga registrada</small><strong>{currency(max)}</strong></div><div><small>Última carga</small><strong>{currency(history[0].kg)}</strong></div><div><small>Registros</small><strong>{history.length}</strong></div></div><div className="load-history">{history.slice(0,12).map((e,i)=><div key={e.date+"-"+i}><span>{prettyDate(e.date)}</span><div className="track"><i style={{width:(max?100*e.kg/max:0)+"%"}}/></div><strong>{currency(e.kg)}</strong><small>{e.sets} × {e.reps}</small></div>)}</div></>:<p className="helper">Conclua e salve uma sessão para acompanhar as cargas por exercício.</p>}</section>
}
import {brl,type Payment,type ClubRecord} from "@/lib/club";
import {clubRequest} from "./club";
import {Download,Search,ChevronRight,ReceiptText} from "lucide-react";

const normalize=(s:string)=>s.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().trim();
function nextDue(due:string,months:number){
 const d=new Date(due+"T12:00:00Z"),day=d.getUTCDate()
 d.setUTCDate(1)
 d.setUTCMonth(d.getUTCMonth()+months)
 const last=new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth()+1,0)).getUTCDate()
 d.setUTCDate(Math.min(day,last))
 return d.toISOString().slice(0,10)
}
function download(rows:string[][]){
 const csv=rows.map(row=>row.map(v=>'"'+(/^[\s]*[=+@-]/.test(v)?"'":"")+v.replaceAll('"','""')+'"').join(";")).join("\r\n")
 const link=document.createElement("a")
 link.href=URL.createObjectURL(new Blob(["\ufeff"+csv],{type:"text/csv;charset=utf-8"}))
 link.download="tribo-gestao-"+today()+".csv"
 link.click()
 setTimeout(()=>URL.revokeObjectURL(link.href),1000)
}
export function Management({data,students,openStudent,reload,onFrequency}:{onFrequency?:()=>void;data:Entry[];students:Student[];openStudent:(id:string,mode:"agenda"|"membership"|"presence")=>void;reload:()=>Promise<boolean>}) {
 const date=today()
 const [unit,setUnit]=useState(""),[search,setSearch]=useState(""),[tab,setTab]=useState("Planos"),[filter,setFilter]=useState("Todos"),[month,setMonth]=useState(date.slice(0,7))
 const [records,setRecords]=useState<ClubRecord[]|null>(null),[editing,setEditing]=useState(""),[busy,setBusy]=useState(false),[error,setError]=useState(""),[note,setNote]=useState("")
 const [showDemo,setDemo]=useState(false)
 async function load(){
   try{
     const r=await fetch("/api/club",{cache:"no-store"})
     if(!r.ok)throw Error()
     const json=await r.json()
     if(!json.admin||!Array.isArray(json.records))throw Error()
     setRecords(json.records)
   }catch{setRecords(null);setError("Não foi possível atualizar os recebimentos. Recarregue a página.")}
 }
 useEffect(()=>{void load()},[])
 const units=[...new Set(students.map(s=>s.unit).filter(Boolean))]
 const byStudent=new Map<string,Set<string>>(),agenda=new Map<string,Assessment>()
 for(const e of data){
   if(e.kind==="checkin"&&e.date<=date){
     const days=byStudent.get(e.studentId)??new Set<string>()
     days.add(e.date);byStudent.set(e.studentId,days)
   }
   if(e.kind==="assessment"&&e.date>=(agenda.get(e.studentId)?.date||""))agenda.set(e.studentId,e)
 }
 const group=students.filter(s=>(showDemo||!s.demo)&&(!unit||s.unit===unit)&&normalize([s.name,s.instructor,s.membership?.plan].join(" ")).includes(normalize(search)))
 const ids=new Set(group.map(s=>s.id))
 const payments=(records||[]).filter((p):p is Payment=>p.kind==="payment"&&ids.has(p.studentId)).sort((a,b)=>b.date.localeCompare(a.date))
 const cash=payments.filter(p=>p.date.slice(0,7)===month)
 const total=cash.reduce((n,p)=>n+Math.round(p.amount*100),0)/100
 const rows=group.map(s=>{
   const m=s.membership,due=m?.due||"",next=agenda.get(s.id)?.nextDate||""
   const days=Array.from(byStudent.get(s.id)||[]).sort().reverse(),last=days[0]||""
   const billing=m?.status==="Pausado"?"Pausado":due&&due<date?"Vencido":due===date?"Hoje":m?.status==="Pendente"?"Pendente":!due?"Sem data":due<=shift(date,7)?"Em 7 dias":"Em dia"
   const evaluation=!next?"Sem data":next<date?"Em atraso":next===date?"Hoje":next<=shift(date,7)?"Em 7 dias":"Agendada"
   const frequency=!last?"Sem registro":last===date?"Hoje":last<=shift(date,-14)?"14+ dias sem vir":"Recente"
   return {s,due,next,last,billing,evaluation,frequency,count:days.filter(d=>d>=shift(date,-29)).length}
 })
 const plans=tab==="Planos",schedule=tab==="Reavaliações",ledger=tab==="Caixa"
 const category=(r:typeof rows[number])=>plans?r.billing:schedule?r.evaluation:r.frequency
 const options=plans?["Vencido","Hoje","Em 7 dias","Pendente","Em dia","Pausado","Sem data"]:schedule?["Em atraso","Hoje","Em 7 dias","Agendada","Sem data"]:["Hoje","Recente","14+ dias sem vir","Sem registro"]
 const visible=rows.filter(r=>filter==="Todos"||category(r)===filter).sort((a,b)=>{
   const key=(r:typeof a)=>(plans?r.due:schedule?r.next:r.last)||"9999"
   return key(a).localeCompare(key(b))||a.s.name.localeCompare(b.s.name)
 })
 function navigate(t:string,f="Todos"){setTab(t);setFilter(f);setEditing("");setNote("")}
 const overdue=rows.filter(r=>r.billing==="Vencido")
 const attendance=rows.filter(r=>r.last===date).length
 const tasks=rows.filter(r=>r.evaluation==="Em atraso").length
 const name=(id:string)=>group.find(s=>s.id===id)?.name||""
 function exportView(){
   if(ledger)download([["Aluno","Data","Forma","Valor (R$)","Referência"],...cash.map(p=>[name(p.studentId),p.date,p.method,p.amount.toFixed(2).replace(".",","),p.reference])])
   else download([["Aluno","Unidade","Situação",...(plans?["Plano","Vencimento","Valor (R$)"]:schedule?["Reavaliação","Professor"]:["Última presença","Dias em 30"])],...visible.map(r=>[r.s.name,r.s.unit||"",category(r),...(plans?[r.s.membership?.plan||"",r.due,r.s.membership?.fee.toFixed(2).replace(".",",")||""]:schedule?[r.next,r.s.instructor||""]:[r.last,String(r.count)])])])
 }
 return <div className="management desk">
 <section className="desk-bar">
 <label><Search size={17}/><input type="search" aria-label="Buscar aluno, professor ou plano" placeholder="Aluno, professor ou plano" value={search} onChange={e=>setSearch(e.target.value)}/></label>
 <select aria-label="Unidade" value={unit} onChange={e=>setUnit(e.target.value)}><option value="">Todas as unidades</option>{units.map(u=><option key={u}>{u}</option>)}</select>
 <button className="btn outline" disabled={ledger?!cash.length:!visible.length} onClick={exportView}><Download size={16}/> Exportar CSV</button>
 </section>
 <div className="fit-between"><b>{group.length} aluno(s) · {prettyDate(date,true)}</b>{students.some(s=>s.demo)&&<label><input type="checkbox" checked={showDemo} onChange={e=>setDemo(e.target.checked)}/> Incluir demonstração</label>}</div>
 <div className="management-kpis">
 <button className="card" onClick={()=>navigate("Caixa")}><Wallet/><small>Recebido · {month.split("-").reverse().join("/")}</small><strong>{records?brl(total):"—"}</strong></button>
 <button className="card" onClick={()=>navigate("Planos","Vencido")}><ReceiptText/><small>Planos vencidos</small><strong>{overdue.length}</strong></button>
 <button className="card" onClick={()=>navigate("Reavaliações","Em atraso")}><CalendarDays/><small>Reavaliações atrasadas</small><strong>{tasks}</strong></button>
 <button className="card" onClick={()=>navigate("Frequência","Hoje")}><Users/><small>Presentes hoje</small><strong>{attendance}</strong></button>
 </div>
 <section className="card">
 <nav className="desk-tabs" aria-label="Gestão">{["Planos","Caixa","Reavaliações","Frequência"].map(t=><button key={t} aria-pressed={tab===t} onClick={()=>navigate(t)}>{t}</button>)}</nav>
 {tab==="Frequência"&&onFrequency&&<div className="desk-tools"><button className="btn outline compact" onClick={onFrequency}>Abrir frequência inteligente <ChevronRight size={16}/></button></div>}
 {error&&<p role="alert" className="formerror">{error}</p>}{note&&<p className="club-success" role="status">{note}</p>}
 {ledger?<><div className="desk-tools"><label>Mês de recebimento <input type="month" value={month} onChange={e=>{if(e.target.value)setMonth(e.target.value)}}/></label><b>{records?brl(total):"—"}</b></div>
 {records&&[...new Set(cash.map(p=>p.method))].length>0&&<div className="desk-tools">{[...new Set(cash.map(p=>p.method))].map(m=><span key={m}>{m} · {brl(cash.filter(p=>p.method===m).reduce((a,p)=>a+p.amount,0))}</span>)}</div>}
 {cash.map(p=><div key={p.id} className="desk-row"><div><strong>{name(p.studentId)}</strong><small>{prettyDate(p.date,true)} · {p.method}</small></div><small>{p.reference}</small><b>{brl(p.amount)}</b></div>)}
 {records&&!cash.length&&<div className="empty">Nenhum recebimento neste mês para os filtros selecionados.</div>}</>:<>
 <div className="desk-tools"><select aria-label="Filtrar situação" value={filter} onChange={e=>{setFilter(e.target.value);setEditing("")}}>{["Todos",...options].map(o=><option value={o} key={o}>{o} ({o==="Todos"?rows.length:rows.filter(r=>category(r)===o).length})</option>)}</select>
 <small>{plans?"Confira o histórico antes de registrar um pagamento.":schedule?"Próxima data da avaliação mais recente.":"Dias com presença nos últimos 30 dias."}</small></div>
 {!visible.length&&<div className="empty">Nenhum aluno neste filtro. Ajuste a busca ou a situação.</div>}
 {visible.map(r=>{
 const {s,due,next,last,count}=r,m=s.membership
 const sub=records?.find(x=>x.kind==="subscription"&&x.studentId===s.id)
 const offer=sub?.kind==="subscription"?records?.find(x=>x.kind==="offer"&&x.id===sub.offerId):undefined
 const months=offer?.kind==="offer"&&offer.period==="Anual"?12:offer?.kind==="offer"&&offer.period==="Trimestral"?3:1
 const previous=payments.find(p=>p.studentId===s.id)
 return <div key={s.id}>
 <div className="desk-row"><div><strong>{s.name}{s.demo?" · Demo":""}</strong><small>{plans?m?.plan||"Sem plano":schedule?s.instructor||"Sem professor":s.unit||"Sem unidade"}</small></div>
 <div><span className={"pill "+(["Vencido","Pendente","Em atraso","14+ dias sem vir"].includes(category(r))?"orange":"neutral")}>{category(r)}</span>
 <small>{plans?[due&&prettyDate(due,true),m&&brl(m.fee)].filter(Boolean).join(" · "):schedule?next&&prettyDate(next,true):count+" dias"+(last?" · Última em "+prettyDate(last,true):"")}</small></div>
 <div className="desk-actions">
 {plans&&due&&m&&m.fee>0&&m.status!=="Pausado"&&!s.demo&&<button className="btn outline compact" disabled={busy||!records} onClick={()=>{setEditing(editing===s.id?"":s.id);setError("");setNote("")}}>{editing===s.id?"Fechar":"Receber"}</button>}
 <button className="textbtn" disabled={busy} onClick={()=>openStudent(s.id,plans?"membership":schedule?"agenda":"presence")}>{plans?"Editar":schedule?"Avaliar":"Conferir presença"}<ChevronRight size={15}/></button></div></div>
 {editing===s.id&&plans&&m&&due&&<form className="desk-renew" key={due} onSubmit={async e=>{
 e.preventDefault()
 const f=new FormData(e.currentTarget)
 if(!confirm("Confirmar recebimento de "+brl(m.fee)+" de "+s.name+" via "+f.get("method")+"?"))return
 setBusy(true);setError("")
 try{
 await clubRequest({action:"renew",studentId:s.id,due,amount:m.fee,next:f.get("next"),method:f.get("method")})
 setEditing("");setNote("Recebimento de "+s.name+" registrado. Próximo vencimento em "+prettyDate(String(f.get("next")),true)+".")
 const ok=await reload();await load()
 if(!ok)setError("Pagamento salvo. Recarregue a página para atualizar os planos.")
 }catch(err){setError((err as Error).message);setEditing("");await reload();await load()}finally{setBusy(false)}
 }}>
 <strong>Renovar · {brl(m.fee)}</strong>
 <small>{previous?"Último lançamento em "+prettyDate(previous.date,true)+" · "+brl(previous.amount)+" · "+previous.reference:"Sem recebimentos anteriores."} Registre apenas valores já recebidos. A confirmação ativa o plano e altera o vencimento.</small>
 <label>Forma de pagamento<select name="method" required defaultValue=""><option value="" disabled>Selecionar</option>{["Pix","Dinheiro","Débito","Crédito","Transferência"].map(v=><option key={v}>{v}</option>)}</select></label>
 <label>Próximo vencimento<input type="date" name="next" required min={shift(due,1)} defaultValue={nextDue(due,months)}/></label>
 <button className="btn lime" disabled={busy}>{busy?"Salvando…":"Confirmar recebimento"}</button>
 </form>}
 </div>})}</>}
 </section></div>
}
