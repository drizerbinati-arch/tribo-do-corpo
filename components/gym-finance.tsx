"use client";
import {useEffect,useRef,useState,type FormEvent} from "react";
import {ArrowDownLeft,ArrowUpRight,Wallet,CalendarDays,Download,Plus,Search,RefreshCw,History,ChevronLeft,ChevronRight} from "lucide-react";
import {brl,type Payment} from "@/lib/club";
import {today,prettyDate,type Student} from "@/lib/gym";
import {categories,methods,monthlyDate,entryStatus,cents,parseMoney,type FinanceEntry,type Supplier,type Direction,type HistoryEvent} from "@/lib/finance";

type FinanceData={entries:FinanceEntry[];suppliers:Supplier[];payments:(Payment&{name:string})[];students:Pick<Student,"id"|"name"|"membership">[]};
type View="Resumo"|"Contas a pagar"|"Outras receitas"|"Mensalidades"|"Fornecedores";
type Edit={type:"entry";direction:Direction;id:string;entry?:FinanceEntry}|{type:"supplier";id:string;supplier?:Supplier}|{type:"settle";entry:FinanceEntry}|{type:"history";entry:FinanceEntry};
const money=(n:number)=>brl(n/100);
const sum=(rows:FinanceEntry[])=>rows.reduce((total,e)=>total+e.amount_cents,0);
const labelMonth=(m:string)=>new Date(m+"-01T12:00:00Z").toLocaleDateString("pt-BR",{month:"long",year:"numeric"});
const actionName={create:"Criado",edit:"Editado",settle:"Baixa registrada",reverse:"Baixa estornada",cancel:"Cancelado"};
function exportCsv(name:string,rows:(string|number)[][]){
 const csv=rows.map(row=>row.map(value=>{const v=String(value);return '"'+(/^\s*[=+@-]/.test(v)&&typeof value!=="number"?"'":"")+v.replaceAll('"','""')+'"'}).join(";")).join("\r\n");
 const a=document.createElement("a");a.href=URL.createObjectURL(new Blob(["\ufeff"+csv],{type:"text/csv;charset=utf-8"}));a.download=name+".csv";a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);
}
const csvMoney=(n:number)=>(n/100).toFixed(2).replace(".",",");
const isOpen=(e:FinanceEntry)=>!e.cancelled&&!e.settled_on;
const norm=(s:string)=>s.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();
export function Finance({openPlans}:{openPlans:()=>void}){
 const now=today();
 const [data,setData]=useState<FinanceData|null>(null),[tab,setTab]=useState<View>("Resumo"),
 [month,setMonth]=useState(now.slice(0,7)),[search,setSearch]=useState(""),[status,setStatus]=useState("Todos"),[all,setAll]=useState(false),
 [editing,setEditing]=useState<Edit|null>(null),[history,setHistory]=useState<HistoryEvent[]|null>(null),
 [error,setError]=useState(""),[notice,setNotice]=useState(""),[busy,setBusy]=useState(false),[loading,setLoading]=useState(false);
 const dialog=useRef<HTMLDialogElement>(null);
 useEffect(()=>{if(editing&&dialog.current&&!dialog.current.open)dialog.current.showModal()},[editing]);
 async function load(){
  setLoading(true);
  try{
   const r=await fetch("/api/finance",{cache:"no-store"}),j=await r.json();
   if(!r.ok)throw Error(j.error||"Falha na consulta.");
   setData(j);
  }catch(e){setData(null);setError((e as Error).message)}finally{setLoading(false)}
 }
 useEffect(()=>{void load()},[]);
 async function save(payload:object,message:string){
  if(busy)return;
  setBusy(true);setError("");setNotice("");
  try{
   const r=await fetch("/api/finance",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(payload)}),j=await r.json();
   if(!r.ok)throw Error(j.error||"Falha ao salvar.");
   setEditing(null);setNotice(message);await load();
  }catch(e){setError((e as Error).message)}finally{setBusy(false)}
 }
 function navigate(t:View){if(busy)return;setTab(t);setEditing(null);setStatus("Todos");setSearch("");setAll(false);setError("");setNotice("")}
 function addEntry(direction:Direction){setEditing({type:"entry",direction,id:crypto.randomUUID()});setError("");setNotice("")}
 function addSupplier(){setEditing({type:"supplier",id:crypto.randomUUID()});setError("");setNotice("")}
 async function showHistory(entry:FinanceEntry){
  setEditing({type:"history",entry});setHistory(null);setError("");
  try{const r=await fetch("/api/finance?history="+encodeURIComponent(entry.id),{cache:"no-store"}),j=await r.json();if(!r.ok)throw Error(j.error);setHistory(j.history)}
  catch(e){setError((e as Error).message);setHistory([])}
 }
 const entries=data?.entries||[], suppliers=data?.suppliers||[], payments=data?.payments||[],students=data?.students||[];
 const supplierName=(id:string|null)=>suppliers.find(s=>s.id===id)?.name||"—";
 const paid=entries.filter(e=>!e.cancelled&&e.settled_on?.startsWith(month));
 const expenses=paid.filter(e=>e.direction==="expense"),income=paid.filter(e=>e.direction==="income");
 const fees=payments.filter(p=>p.date.startsWith(month));
 const feesTotal=fees.reduce((n,p)=>n+cents(p.amount),0),inTotal=feesTotal+sum(income),outTotal=sum(expenses),net=inTotal-outTotal;
 const openExpenses=entries.filter(e=>e.direction==="expense"&&isOpen(e));
 const openIncome=entries.filter(e=>e.direction==="income"&&isOpen(e));
 const pendingExpenses=openExpenses.filter(e=>e.due.startsWith(month)),pendingIncome=openIncome.filter(e=>e.due.startsWith(month));
 const overdueExpenses=openExpenses.filter(e=>e.due<now);
 const dues=students.filter(s=>s.membership?.due&&s.membership.status!=="Pausado"&&s.membership.fee>0).map(s=>({id:s.id,name:s.name,due:s.membership!.due!,plan:s.membership!.plan,fee:cents(s.membership!.fee)}));
 const dueMonth=dues.filter(s=>s.due.startsWith(month)),overdueFees=dues.filter(s=>s.due<now);
 const dueTotal=dueMonth.reduce((n,s)=>n+s.fee,0);
 const chart=Array.from({length:6},(_,i)=>{const m=monthlyDate(month+"-01",i-5).slice(0,7);return {m,in:payments.filter(p=>p.date.startsWith(m)).reduce((n,p)=>n+cents(p.amount),0)+sum(entries.filter(e=>!e.cancelled&&e.direction==="income"&&e.settled_on?.startsWith(m))),out:sum(entries.filter(e=>!e.cancelled&&e.direction==="expense"&&e.settled_on?.startsWith(m)))}});
 const chartMax=Math.max(1,...chart.flatMap(c=>[c.in,c.out]));
 const expenseGroups=categories.expense.map(category=>({category,value:sum(expenses.filter(e=>e.category===category))})).filter(e=>e.value>0).sort((a,b)=>b.value-a.value);
 const visible=entries.filter(e=>e.direction===(tab==="Outras receitas"?"income":"expense")&&(all||e.due.startsWith(month))&&(status==="Todos"||(status==="Em aberto"?isOpen(e):entryStatus(e,now)===status))&&norm([e.description,e.category,supplierName(e.supplier_id),e.notes].join(" ")).includes(norm(search))).sort((a,b)=>a.due.localeCompare(b.due)||a.description.localeCompare(b.description));
 const matches=(s:string)=>norm(s).includes(norm(search));
 function exportCash(){
  exportCsv("tribo-fluxo-"+month,[["Data efetiva","Tipo","Descrição","Categoria","Forma","Valor (R$)"],...fees.map(p=>[p.date,"Entrada",p.name,"Mensalidade",p.method,csvMoney(cents(p.amount))]),...paid.map(e=>[e.settled_on!,e.direction==="expense"?"Saída":"Entrada",e.description,e.category,e.method||"",csvMoney(e.amount_cents)])]);
 }
 function exportEntries(){exportCsv("tribo-"+(tab==="Contas a pagar"?"contas-a-pagar":"outras-receitas")+"-"+(all?"todos":month),[["Descrição","Categoria","Fornecedor","Vencimento","Valor (R$)","Situação","Baixa","Forma","Parcela"],...visible.map(e=>[e.description,e.category,supplierName(e.supplier_id),e.due,csvMoney(e.amount_cents),entryStatus(e,now),e.settled_on||"",e.method||"",e.installment+"/"+e.installments])])}
 function submitEntry(e:FormEvent<HTMLFormElement>){
  e.preventDefault();if(editing?.type!=="entry")return;
  const f=new FormData(e.currentTarget),amount=parseMoney(String(f.get("amount")));
  if(!Number.isFinite(amount)||amount<1||amount>100000000){setError("Informe um valor válido entre R$ 0,01 e R$ 1.000.000,00, sem separador de milhar.");return}
  const updating=editing.entry;const fields={id:editing.id,direction:editing.direction,description:f.get("description"),category:f.get("category"),supplier_id:f.get("supplier")||null,amount_cents:amount,due:f.get("due"),notes:f.get("notes")};
  const installments=Number(f.get("installments")||1);
  if(!updating&&installments>1&&!confirm("Criar "+installments+" lançamentos mensais de "+money(amount)+" cada (total "+money(amount*installments)+")?"))return;
  void save(updating?{...fields,action:"edit",version:updating.version}:{...fields,action:"create",installments},updating?"Lançamento atualizado.":installments+" lançamento(s) criado(s).");
 }
 return <div className="finance desk">
  <section className="finance-header card">
   <div><h2>Controle financeiro</h2><p>Visão consolidada de todas as unidades · Regime de caixa</p></div>
   <div className="finance-period"><button className="btn outline compact" aria-label="Mês anterior" disabled={busy||month<="2000-01"} onClick={()=>setMonth(monthlyDate(month+"-01",-1).slice(0,7))}><ChevronLeft size={18}/></button><input type="month" aria-label="Mês de referência" min="2000-01" max="2099-12" value={month} disabled={busy} onChange={e=>{if(/^20\d{2}-(0[1-9]|1[0-2])$/.test(e.target.value))setMonth(e.target.value)}}/><button className="btn outline compact" aria-label="Próximo mês" disabled={busy||month>="2099-12"} onClick={()=>setMonth(monthlyDate(month+"-01",1).slice(0,7))}><ChevronRight size={18}/></button></div>
   <button className="btn outline compact" onClick={()=>{setError("");void load()}} disabled={busy||loading}><RefreshCw size={15}/> Atualizar</button>
  </section>
  <nav className="finance-nav" aria-label="Navegação financeira">{(["Resumo","Contas a pagar","Outras receitas","Mensalidades","Fornecedores"] as View[]).map(t=><button key={t} aria-pressed={t===tab} disabled={busy} onClick={()=>navigate(t)}>{t}</button>)}</nav>
  {error&&<p className="formerror finance-alert" role="alert">{error}</p>}{notice&&<p className="club-success finance-alert" role="status">{notice}</p>}
  {!data?<div className="card empty">{loading?"Carregando financeiro…":"Não foi possível carregar o financeiro. Clique em Atualizar."}</div>:<>
   {tab==="Resumo"&&<>
    <div className="finance-kpis">
     <article className="card"><ArrowDownLeft className="positive"/><small>Recebido no mês</small><strong className="positive">{money(inTotal)}</strong><span>Mensalidades {money(feesTotal)}</span></article>
     <article className="card"><ArrowUpRight className="negative"/><small>Pago no mês</small><strong className="negative">{money(outTotal)}</strong><span>{expenses.length} despesa(s) paga(s)</span></article>
     <article className="card"><Wallet/><small>Resultado de caixa</small><strong className={net<0?"negative":"positive"}>{money(net)}</strong><span>Entradas menos saídas realizadas</span></article>
     <article className="card"><CalendarDays/><small>Contas em aberto no mês</small><strong>{money(sum(pendingExpenses))}</strong><span>{pendingExpenses.length} lançamento(s)</span></article>
    </div>
    <div className="finance-grid">
     <section className="card finance-panel"><div className="finance-heading"><div><h3>Fluxo de caixa</h3><small>Últimos 6 meses até {labelMonth(month)}</small></div><button className="btn outline compact" onClick={exportCash}><Download size={15}/> CSV do mês</button></div><div className="finance-legend"><span><i className="income-dot"/>Entradas</span><span><i className="expense-dot"/>Saídas</span></div><div className="finance-chart" role="group" aria-label="Entradas e saídas mensais">{chart.map(c=><div key={c.m} className="finance-chart-row"><small>{c.m.slice(5)}/{c.m.slice(2,4)}</small><div><div className="finance-track"><i className="income-dot" style={{width:100*c.in/chartMax+"%"}}/></div><div className="finance-track"><i className="expense-dot" style={{width:100*c.out/chartMax+"%"}}/></div></div><div className="finance-chart-values"><small className="positive">{money(c.in)}</small><small className="negative">{money(c.out)}</small></div></div>)}</div></section>
     <section className="card finance-panel"><div className="finance-heading"><h3>Despesas pagas por categoria</h3><strong>{money(outTotal)}</strong></div>{expenseGroups.length?expenseGroups.map(g=><div className="finance-category" key={g.category}><div><span>{g.category}</span><b>{money(g.value)}</b></div><div className="finance-track"><i className="expense-dot" style={{width:100*g.value/outTotal+"%"}}/></div></div>):<div className="empty">Nenhuma despesa paga neste mês.</div>}<button className="btn outline" onClick={()=>navigate("Contas a pagar")}>Ver contas a pagar</button></section>
    </div>
    <section className="card finance-panel"><h3>Vencimentos e cobranças</h3><div className="finance-obligations"><button onClick={()=>{navigate("Contas a pagar");setAll(true);setStatus("Vencido")}}><small>Despesas vencidas · todos os meses</small><strong className="negative">{money(sum(overdueExpenses))}</strong><span>{overdueExpenses.length} conta(s) ›</span></button><button onClick={()=>{navigate("Outras receitas");setStatus("Em aberto")}}><small>Outras receitas previstas no mês</small><strong>{money(sum(pendingIncome))}</strong><span>{pendingIncome.length} lançamento(s) em aberto ›</span></button><button onClick={()=>navigate("Mensalidades")}><small>Vencimentos atuais de planos no mês</small><strong>{money(dueTotal)}</strong><span>Estimativa · {dueMonth.length} aluno(s) ›</span></button><button onClick={()=>{navigate("Mensalidades");setAll(true);setStatus("Vencido")}}><small>Planos vencidos · todos os meses</small><strong className="negative">{money(overdueFees.reduce((n,s)=>n+s.fee,0))}</strong><span>Estimativa · {overdueFees.length} aluno(s) ›</span></button></div><p className="helper">O resultado considera apenas baixas registradas. Não é saldo bancário nem lucro contábil. Mensalidades previstas usam o vencimento atual do cadastro, não uma carteira histórica de parcelas.</p></section>
   </>}
   {(tab==="Contas a pagar"||tab==="Outras receitas")&&<section className="card finance-panel">
    <div className="finance-heading"><div><h3>{tab}</h3><small>{tab==="Contas a pagar"?"Registre despesas e confirme pagamentos.":"Registre vendas e receitas avulsas, sem repetir mensalidades."}</small></div><button className="btn lime" disabled={busy} onClick={()=>addEntry(tab==="Contas a pagar"?"expense":"income")}><Plus size={16}/>{tab==="Contas a pagar"?"Nova despesa":"Nova receita"}</button></div>
    <div className="finance-toolbar"><label><Search size={16}/><input type="search" placeholder="Buscar lançamento ou categoria" aria-label="Buscar lançamento" value={search} onChange={e=>setSearch(e.target.value)}/></label><select aria-label="Situação" value={status} onChange={e=>setStatus(e.target.value)}>{["Todos","Em aberto","Vencido","Vence hoje",tab==="Contas a pagar"?"Pago":"Recebido","Cancelado"].map(s=><option key={s}>{s}</option>)}</select><label className="finance-check"><input type="checkbox" checked={all} onChange={e=>setAll(e.target.checked)}/> Todos os vencimentos</label><button className="btn outline compact" disabled={!visible.length} onClick={exportEntries}><Download size={15}/> CSV</button></div>
    <div className="finance-list-summary"><span>{visible.length} lançamento(s) · {all?"Todos os períodos":labelMonth(month)+" (vencimento)"}</span><b>Em aberto: {money(sum(visible.filter(isOpen)))}</b></div>
    {visible.length?visible.map(e=><div className="finance-record" key={e.id}>
     <div><strong>{e.description}</strong><small>{e.category}{e.supplier_id?" · "+supplierName(e.supplier_id):""}{e.installments>1?" · "+e.installment+"/"+e.installments:""}</small></div><div><b>{money(e.amount_cents)}</b><small>Vence {prettyDate(e.due,true)}</small></div><div><span className={"pill "+(isOpen(e)&&e.due<=now?"orange":"neutral")}>{entryStatus(e,now)}</span>{e.settled_on&&<small>{prettyDate(e.settled_on)} · {e.method}</small>}</div>
     <div className="finance-actions">{isOpen(e)&&<><button className="btn lime compact" disabled={busy} onClick={()=>{setEditing({type:"settle",entry:e});setError("")}}>{e.direction==="expense"?"Pagar":"Receber"}</button><button className="btn outline compact" disabled={busy} onClick={()=>{setEditing({type:"entry",direction:e.direction,id:e.id,entry:e});setError("")}}>Editar</button><button className="textbtn" disabled={busy} onClick={()=>{if(confirm("Cancelar "+e.description+"? O histórico será preservado."))void save({action:"cancel",id:e.id,version:e.version},"Lançamento cancelado.")}}>Cancelar</button></>}{e.settled_on&&!e.cancelled&&<button className="btn outline compact" disabled={busy} onClick={()=>{if(confirm("Estornar a baixa de "+money(e.amount_cents)+"? O lançamento voltará a ficar em aberto e sairá do caixa."))void save({action:"reverse",id:e.id,version:e.version},"Baixa estornada.")}}>Estornar baixa</button>}<button className="btn outline compact" disabled={busy} onClick={()=>void showHistory(e)} aria-label={"Histórico de "+e.description}><History size={15}/> Histórico</button></div>
    </div>):<div className="empty">Nenhum lançamento neste filtro.</div>}
   </section>}
   {tab==="Mensalidades"&&<section className="card finance-panel">
    <div className="finance-heading"><div><h3>Mensalidades e planos</h3><small>Histórico de recebimentos integrado ao cadastro de alunos.</small></div><button className="btn lime" onClick={openPlans}>Registrar renovação</button></div>
    <div className="finance-kpis"><article className="card"><small>Recebido no mês</small><strong className="positive">{money(feesTotal)}</strong></article><article className="card"><small>Planos com vencimento no mês</small><strong>{money(dueTotal)}</strong></article><article className="card"><small>Planos vencidos</small><strong className="negative">{money(overdueFees.reduce((n,s)=>n+s.fee,0))}</strong></article></div>
    <div className="finance-toolbar"><label><Search size={16}/><input aria-label="Buscar aluno" type="search" placeholder="Buscar aluno" value={search} onChange={e=>setSearch(e.target.value)}/></label><select aria-label="Filtrar vencimentos" value={status} onChange={e=>{setStatus(e.target.value);if(e.target.value==="Vencido")setAll(true)}}><option>Todos</option><option>Vencido</option></select><label className="finance-check"><input type="checkbox" checked={all} onChange={e=>setAll(e.target.checked)}/> Todos os vencimentos</label></div>
    <h3>Próximos vencimentos e atrasos</h3><p className="helper">Estimativa pelo vencimento atual do plano, excluindo planos pausados e dados de demonstração.</p>
    {dues.filter(s=>(all||s.due.startsWith(month))&&(status!=="Vencido"||s.due<now)&&matches(s.name)).sort((a,b)=>a.due.localeCompare(b.due)).map(s=><div className="finance-record simple" key={s.id}><div><strong>{s.name}</strong><small>{s.plan}</small></div><div><strong>{money(s.fee)}</strong><small>{prettyDate(s.due,true)}</small></div><span className={"pill "+(s.due<now?"orange":"neutral")}>{s.due<now?"Vencido":s.due===now?"Vence hoje":"Previsto"}</span></div>)}
    {!dues.some(s=>(all||s.due.startsWith(month))&&(status!=="Vencido"||s.due<now)&&matches(s.name))&&<div className="empty">Nenhum vencimento neste filtro.</div>}
    <div className="finance-heading"><h3>Recebimentos de {labelMonth(month)}</h3><button className="btn outline compact" onClick={()=>exportCsv("tribo-mensalidades-"+month,[["Aluno","Data","Forma","Valor (R$)","Referência"],...fees.filter(p=>matches(p.name)).map(p=>[p.name,p.date,p.method,csvMoney(cents(p.amount)),p.reference])])}><Download size={15}/> CSV</button></div>
    {fees.filter(p=>matches(p.name)).sort((a,b)=>b.date.localeCompare(a.date)).map(p=><div className="finance-record simple" key={p.id}><div><strong>{p.name}</strong><small>{p.reference}</small></div><div><small>{prettyDate(p.date,true)} · {p.method}</small></div><b>{money(cents(p.amount))}</b></div>)}{!fees.some(p=>matches(p.name))&&<div className="empty">Nenhum recebimento neste mês.</div>}
   </section>}
   {tab==="Fornecedores"&&<section className="card finance-panel"><div className="finance-heading"><div><h3>Fornecedores</h3><small>Cadastro de contatos e vinculação às despesas.</small></div><button className="btn lime" disabled={busy} onClick={addSupplier}><Plus size={16}/> Novo fornecedor</button></div><div className="finance-toolbar"><label><Search size={16}/><input type="search" aria-label="Buscar fornecedor" placeholder="Nome ou documento" value={search} onChange={e=>setSearch(e.target.value)}/></label></div>{suppliers.filter(s=>matches(s.name+" "+s.document)).map(s=><div key={s.id} className="finance-record simple"><div><strong>{s.name}</strong><small>{s.document||"Sem documento"} · {s.contact||"Sem contato"}</small></div><div><b>{money(sum(openExpenses.filter(e=>e.supplier_id===s.id)))}</b><small>Total em aberto</small></div><button className="btn outline compact" disabled={busy} onClick={()=>{setEditing({type:"supplier",id:s.id,supplier:s});setError("")}}>Editar</button></div>)}{!suppliers.some(s=>matches(s.name+" "+s.document))&&<div className="empty">Nenhum fornecedor encontrado.</div>}</section>}
  </>}
  {editing&&<dialog ref={dialog} aria-labelledby="finance-dialog-title" className="card finance-dialog" onCancel={e=>{e.preventDefault();if(!busy)setEditing(null)}}><div className="finance-heading"><h2 id="finance-dialog-title">{editing.type==="entry"?(editing.entry?"Editar lançamento":editing.direction==="expense"?"Nova despesa":"Nova receita"):editing.type==="supplier"?(editing.supplier?"Editar fornecedor":"Novo fornecedor"):editing.type==="settle"?(editing.entry.direction==="expense"?"Confirmar pagamento":"Confirmar recebimento"):"Histórico do lançamento"}</h2><button type="button" className="btn outline compact" disabled={busy} onClick={()=>setEditing(null)}>Fechar</button></div>
   {error&&<p className="formerror" role="alert">{error}</p>}
   {editing.type==="entry"&&<form className="finance-form" key={editing.id} onSubmit={submitEntry}>
    <label className="wide">Descrição<input autoFocus name="description" required maxLength={160} defaultValue={editing.entry?.description||""} placeholder="Ex.: Aluguel da academia"/></label>
    <label>Categoria<select name="category" required defaultValue={editing.entry?.category||""}><option value="" disabled>Selecionar</option>{categories[editing.direction].map(c=><option key={c}>{c}</option>)}</select></label>
    {editing.direction==="expense"&&<label>Fornecedor<select name="supplier" defaultValue={editing.entry?.supplier_id||""}><option value="">Sem fornecedor</option>{suppliers.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></label>}
    <label>Valor por lançamento (R$)<input name="amount" required inputMode="decimal" placeholder="150,00" defaultValue={editing.entry?csvMoney(editing.entry.amount_cents):""}/></label>
    <label>Vencimento<input type="date" name="due" required min="2000-01-01" max="2099-12-31" defaultValue={editing.entry?.due||now}/></label>
    {!editing.entry&&<label>Repetição mensal<select name="installments" defaultValue="1">{[1,2,3,4,5,6,7,8,9,10,11,12,18,24].map(n=><option value={n} key={n}>{n===1?"Única":n+" lançamentos mensais"}</option>)}</select></label>}
    <label className="wide">Observações<textarea name="notes" rows={3} maxLength={1500} defaultValue={editing.entry?.notes||""}/></label>
    <p className="helper wide">{editing.entry?"A edição altera apenas esta parcela.":"A repetição cria lançamentos futuros com o mesmo valor; não efetua pagamentos."}</p>
    <button className="btn lime wide" disabled={busy}>{busy?"Salvando…":"Salvar lançamento"}</button>
   </form>}
   {editing.type==="supplier"&&<form className="finance-form" key={editing.id} onSubmit={e=>{e.preventDefault();const f=new FormData(e.currentTarget);void save({action:editing.supplier?"supplierEdit":"supplierCreate",id:editing.id,version:editing.supplier?.version,name:f.get("name"),document:f.get("document"),contact:f.get("contact"),notes:f.get("notes")},"Fornecedor salvo.")}}><label className="wide">Nome<input autoFocus required name="name" maxLength={120} defaultValue={editing.supplier?.name}/></label><label>CPF/CNPJ ou referência<input name="document" maxLength={100} defaultValue={editing.supplier?.document}/></label><label>Telefone ou e-mail<input name="contact" maxLength={180} defaultValue={editing.supplier?.contact}/></label><label className="wide">Observações<textarea name="notes" rows={3} maxLength={1500} defaultValue={editing.supplier?.notes}/></label><button className="btn lime wide" disabled={busy}>{busy?"Salvando…":"Salvar fornecedor"}</button></form>}
   {editing.type==="settle"&&<form className="finance-form" onSubmit={e=>{e.preventDefault();const f=new FormData(e.currentTarget);void save({action:"settle",id:editing.entry.id,version:editing.entry.version,date:f.get("date"),method:f.get("method")},"Baixa registrada no caixa.")}}><div className="finance-settle wide"><h3>{editing.entry.description}</h3><strong>{money(editing.entry.amount_cents)}</strong></div><label>Data efetiva<input autoFocus name="date" type="date" required min="2000-01-01" max={now} defaultValue={now}/></label><label>Forma de pagamento<select name="method" required defaultValue=""><option value="" disabled>Selecionar</option>{methods.map(m=><option key={m}>{m}</option>)}</select></label><p className="helper wide">Confirme apenas valores efetivamente pagos ou recebidos. Nenhuma transação bancária será realizada.</p><button className="btn lime wide" disabled={busy}>{busy?"Salvando…":"Confirmar baixa"}</button></form>}
   {editing.type==="history"&&<><h3>{editing.entry.description}</h3>{history===null?<p>Carregando histórico…</p>:history.length?history.map((h,i)=><div className="finance-history" key={i}><strong>{actionName[h.action]}</strong><small>{new Date(h.created_at).toLocaleString("pt-BR",{timeZone:"America/Sao_Paulo"})}</small><span>{money(h.snapshot.amount_cents)} · Vencimento {prettyDate(h.snapshot.due,true)}{h.snapshot.settled_on?" · Baixa "+prettyDate(h.snapshot.settled_on,true):""}</span></div>):<p>Sem eventos disponíveis.</p>}</>}
  </dialog>}
 </div>
}
