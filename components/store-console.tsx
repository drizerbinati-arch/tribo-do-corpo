"use client";
import {useEffect,useRef,useState,type ReactNode,type FormEvent} from "react";
import {ArrowLeft,ArrowRight,Plus,Minus,ShoppingBag,ShoppingCart,Tags,Heart,Boxes,ChartColumn,Store,ReceiptText,ScanBarcode,Search,ScanLine,Wallet,PackageCheck,RefreshCw,Star,Download,Copy,AlertTriangle,CircleCheck,ChevronRight,Trash2,UserRound} from "lucide-react";
import {benefit,discounted,labels,channelLabels,quote,tenderMethods,type Customer,type Product,type Order,type Channel,type Shop,type Line,type Rules,type Payment} from "@/lib/store";
import {levelLabels} from "@/lib/evolution";
import {matchesSearch} from "@/lib/workspace";
import {moneyCents as brl} from "@/lib/tribo-pay";
import {shift} from "@/lib/gym";
import {CardScanner} from "./student-card";
import {Illustration} from "./smart-ui";
const read=(f:FormData,n:string)=>String(f.get(n)||"").trim();
const cents=(n:string)=>Math.round(Number(n.replace(",","."))*100);
const day=(d:string)=>d.substring(0,10).split("-").reverse().join("/");
const short=(id:string)=>id.slice(0,8).toUpperCase();
const now=(date:string)=>new Date(date).toLocaleString("pt-BR",{timeZone:"America/Sao_Paulo",dateStyle:"short",timeStyle:"short"});
const uid=()=>crypto.randomUUID();
type Method=Payment["method"];
type Task=Record<string,unknown>;
type Send=(v:Task,msg:string,done?:()=>void)=>Promise<void>;
type Unit={id:string;name:string;active:boolean};
const captions={vip:"Plano VIP",birthday:"Aniversário",beginner:"Iniciante",junior:"Júnior",experienced:"Experiente",master:"Master",points:"Pontos por R$ 1"};
function Box({children,title,action}:{children:ReactNode;title:string;action?:ReactNode}){
 return <section className="po-box"><div className="po-line"><h3>{title}</h3>{action}</div>{children}</section>
}
function Amount({name,label,value=0,required=true}:{name:string;label:string;value?:number;required?:boolean}){
 return <label>{label}<input type="number" inputMode="decimal" name={name} step=".01" min="0" defaultValue={(value/100).toFixed(2)} required={required}/></label>
}
function Form({submit,children,button,busy=false}:{submit:(f:FormData)=>void;children:ReactNode;button:string;busy?:boolean}){
 return <form className="po-form" onSubmit={e=>{e.preventDefault();submit(new FormData(e.currentTarget))}}>{children}<button className="po-primary" disabled={busy}>{button}<ArrowRight/></button></form>
}
function Find({value,set,label}:{value:string;set:(v:string)=>void;label:string}){
 return <label className="po-find"><Search/><input aria-label={label} type="search" placeholder={label} value={value} onChange={e=>set(e.target.value)}/></label>
}
function Payments({total,pixOnly,submit,label,busy,refund=false}:{total:number;pixOnly?:boolean;submit:(values:Task)=>void;label:string;busy:boolean;refund?:boolean}){
 const [m,method]=useState<Method>(pixOnly?"Pix":"Dinheiro"),[other,pair]=useState<Method|"">(""),[part,split]=useState(""),[cash,tender]=useState("");
 const first=other?cents(part):total,second=total-first,money=m==="Dinheiro"?first:other==="Dinheiro"?second:0;
 const hasPix=m==="Pix"||other==="Pix",bad=!!other&&(first<=0||second<=0||!Number.isFinite(first));
 const insufficient=!!money&&!!cash&&cents(cash)<money;
 function onPay(e:FormEvent<HTMLFormElement>){
  e.preventDefault();
  if(bad||insufficient)return;
  const payments:Payment[]=total?[{method:m,amount:first}]:[];
  if(other)payments.push({method:other,amount:second});
  submit({confirmed:true,payments,reference:read(new FormData(e.currentTarget),"reference")});
 }
 return <form className="po-form po-pay" onSubmit={onPay}>
  {total>0&&<><div className="po-pair">
   <label>{refund?"Devolução":"Pagamento"}<select value={m} disabled={pixOnly} onChange={e=>{method(e.target.value as Method);pair("");tender("")}}>{tenderMethods.map(t=><option key={t}>{t}</option>)}</select></label>
   {!pixOnly&&<label>Combinar com<select value={other} onChange={e=>{pair(e.target.value as Method|"");tender("")}}><option value="">Um meio só</option>{tenderMethods.filter(t=>t!==m).map(t=><option key={t}>{t}</option>)}</select></label>}
  </div>
  {other&&<div className="po-pair"><label>{m} (R$)<input type="number" min=".01" step=".01" required inputMode="decimal" value={part} onChange={e=>split(e.target.value)}/></label><b>{other} · {bad?"Confira o valor":brl(second)}</b></div>}
  {money>0&&!refund&&<div className="po-pair"><label>Em mãos (R$)<input type="number" inputMode="decimal" placeholder={(money/100).toFixed(2)} value={cash} onChange={e=>tender(e.target.value)} min={money/100} step=".01"/></label><b>{insufficient?"Valor insuficiente":"Troco · "+brl(cash?Math.max(0,cents(cash)-money):0)}</b></div>}
  {hasPix&&<label>Identificador Pix do banco (E2E)<input name="reference" required autoComplete="off" minLength={32} maxLength={32} placeholder="E + 31 caracteres"/><small>Confira o extrato, o valor e a referência única da transação.</small></label>}</>}
  <label className="po-tick"><input type="checkbox" required/>{refund?"Confirmo que já devolvi o valor.":total?"Conferi o valor recebido na íntegra.":"Conferi o resgate de pontos."}</label>
  <button className="po-primary" disabled={busy||bad||insufficient}>{label} · {brl(total)}</button>
 </form>
}
function Pix({value}:{value:string}){
 const [src,set]=useState(""),[status,say]=useState("");
 useEffect(()=>{let live=true;void import("qrcode").then(q=>q.default.toDataURL(value,{width:320,margin:4})).then(url=>{if(live)set(url)}).catch(()=>say("Use o código copia e cola."));return()=>{live=false}},[value]);
 return <section className="po-pix"><b>Tribo Pay · Pix</b>{src&&<img alt="QR Pix para pagamento do pedido" src={src}/>}<textarea readOnly aria-label="Pix copia e cola" value={value} onFocus={e=>e.target.select()}/><button onClick={async()=>{try{await navigator.clipboard.writeText(value);say("Código copiado.")}catch{say("Selecione o texto e copie o código.")}}}><Copy/> Copiar Pix</button>
 <small>{status} Se você já pagou, aguarde a confirmação da recepção. Não pague novamente.</small></section>
}
function receipt(x:Order){
 const link=document.createElement("a");
 const text=["TRIBO DO CORPO · COMPROVANTE INTERNO","Documento sem valor fiscal",x.id,day(x.day)+" · "+channelLabels[x.channel],x.name,...x.items.map(i=>i.qty+" × "+i.name+"   "+(i.points?i.points+" pts":brl(i.sum))),"Descontos   "+brl(x.discount),"Total   "+brl(x.total)+"   "+x.spent+" pts",labels[x.stage],x.paid?"Pagamento registrado em "+day(x.paid):"",...(x.group===x.id?(x.tender||[]).map(p=>p.method+" · "+brl(p.amount)):["Liquidação em grupo · "+x.group])].join("\n");
 link.href=URL.createObjectURL(new Blob(["\uFEFF"+text],{type:"text/plain;charset=utf-8"}));link.download="Tribo-"+short(x.id)+".txt";link.click();setTimeout(()=>URL.revokeObjectURL(link.href),2500)
}
function Ticket({x,d,send,busy,showTill}:{x:Order;d:Shop;send:Send;busy:boolean;showTill:()=>void}){
 const [reverse,toggle]=useState(false),[reason,why]=useState(""),[restock,stock]=useState(false);
 const admin=d.admin,paid=["paid","ready","done"].includes(x.stage),pending=x.stage==="pending";
 const canReturn=admin&&(paid||pending||x.stage==="open")||(!admin&&pending&&x.channel==="pickup");
 const stage=(stage:string)=>send({action:"status",order:x.id,stage},"Pedido atualizado.");
 const refund=(v:Task)=>send({action:"status",order:x.id,stage:paid?"returned":"cancelled",reason,restock,...v},"Operação registrada.",()=>toggle(false));
 return <details className="po-ticket"><summary><div><strong>#{short(x.id)} · {x.name}</strong><small>{day(x.day)} · {channelLabels[x.channel]}</small></div><div><b>{brl(x.total)}{x.spent>0&&" + "+x.spent+" pts"}</b><small>{labels[x.stage]}</small></div><ChevronRight/></summary>
  <div className="po-sub">
   {x.items.map(i=><div className="po-line" key={i.product}><span>{i.qty} × {i.name}
    {admin&&x.allocations?.filter(batch=>batch.id===i.product&&batch.code).map(batch=><small key={batch.code}>Lote {batch.code} · {batch.qty} un.</small>)}
   </span><b>{i.points?i.points+" pts":brl(i.sum)}</b></div>)}
   {!!x.discount&&<small>Economia de {brl(x.discount)}</small>}
   {x.reason&&<small>{x.reason}</small>}
   {x.pix&&!admin&&<Pix value={x.pix}/>}
   {paid&&<button onClick={()=>receipt(x)}><Download/> Comprovante digital</button>}
   {admin&&pending&&(d.shift?<Payments key={x.id} total={x.total} pixOnly={x.channel==="pix"} submit={p=>send({action:"settle",orders:[x.id],...p},"Recebimento confirmado.")} label="Confirmar recebimento" busy={busy}/>:<button onClick={showTill}>Abrir caixa para receber</button>)}
   {x.stage==="paid"&&admin&&<button className="po-primary" onClick={()=>stage("ready")}>Pronto para retirada</button>}
   {x.stage==="ready"&&admin&&<button className="po-primary" onClick={()=>stage("done")}>Confirmar entrega</button>}
   {canReturn&&<button onClick={()=>toggle(!reverse)}>{reverse?"Voltar":paid?"Registrar devolução integral":"Cancelar pedido"}</button>}
   {canReturn&&reverse&&<>
    <label>Motivo<input value={reason} maxLength={160} onChange={e=>why(e.target.value)}/></label>
    {!pending&&<label className="po-tick"><input type="checkbox" checked={restock} onChange={e=>stock(e.target.checked)}/>Os itens voltaram ao estoque em condição de venda.</label>}
    {paid?(x.total&&!d.shift?<button onClick={showTill}>Abrir caixa para devolver</button>:<Payments total={x.total} refund submit={refund} label="Registrar devolução" busy={busy||reason.trim().length<3}/>):<button disabled={busy||reason.trim().length<3} onClick={()=>{if(confirm("Confirmar cancelamento após verificar que o pedido não foi pago?"))void refund({confirmed:true})}}>Confirmar cancelamento</button>}
   </>}
  </div></details>
}
function Stockroom({d,send,busy,vendors}:{d:Shop;send:Send;busy:boolean;vendors?:()=>void}){
 const [q,search]=useState(""),[view,tab]=useState("Todos"),limit=shift(d.day,30);
 const data=d.products.map(p=>({p,lots:d.lots.filter(l=>l.id===p.id)})),warn=data.filter(x=>x.lots.some(l=>l.expires<=limit)),low=data.filter(x=>x.p.available<=(x.p.min||0));
 return <Box title="Inventário e validade" action={vendors&&<button onClick={vendors}>Fornecedores</button>}>
  <Find value={q} set={search} label="Buscar por nome, categoria ou código"/>
  <div className="po-nav">{["Todos","Estoque baixo","Validade"].map((s,i)=><button key={s} onClick={()=>tab(s)} aria-pressed={s===view}>{s} · {[data,low,warn][i].length}</button>)}</div>
  <small>Avisos de validade incluem os próximos 30 dias e lotes vencidos. Estes ficam bloqueados para venda.</small>
  {(view==="Todos"?data:view==="Validade"?warn:low).filter(({p})=>matchesSearch(p.name+" "+p.sku+" "+p.category,q)).map(({p,lots})=>
  <details key={p.id+p.version} className="po-ticket"><summary><div><strong>{p.name}</strong><small>{p.category} · {p.sku} · {p.available} à venda</small></div><div><b>{p.stock} un.</b><small>{p.available<=(p.min||0)?"Repor":"Em estoque"}</small></div><ChevronRight/></summary>
   <div className="po-sub"><h4>Preços e fornecedor</h4><small>Venda {brl(p.price)} · {p.cost?"Margem de tabela "+((1-p.cost/p.price)*100).toFixed(1)+"%":"Custo não informado"}</small>
   <Form busy={busy} button="Salvar dados comerciais" submit={f=>send({action:"details",product:p.id,version:p.version,category:read(f,"category"),promo:Number(f.get("promo")),cost:cents(read(f,"cost")),points:Number(f.get("points")),vendor:read(f,"vendor")||null},"Dados comerciais salvos.")}>
    <div className="po-pair"><label>Categoria<input name="category" required defaultValue={p.category} maxLength={48}/></label><Amount name="cost" label="Custo por unidade (R$)" value={p.cost}/></div>
    <div className="po-pair"><label>Promoção (%)<input name="promo" type="number" min="0" max="90" required defaultValue={p.promo}/></label><label>Resgate (pontos)<input name="points" type="number" min="0" max="1000000" required defaultValue={p.points}/></label></div>
    <label>Fornecedor<select name="vendor" defaultValue={p.vendor||""}><option value="">Sem fornecedor</option>{d.vendors.map(v=><option key={v.id} value={v.id}>{v.name}</option>)}</select></label>
   </Form>
   <h4>Entradas e saídas</h4>
   {lots.map(l=><div key={l.code} className="po-line"><span>Lote {l.code} · {l.qty} un.</span><b>{l.expires<d.day?"Vencido":l.expires<=limit?"Vence em breve":""} {day(l.expires)}</b></div>)}
   <small>Sem lote · {(p.stock||0)-lots.reduce((sum,l)=>sum+l.qty,0)} un. O sistema vende primeiro o lote válido mais próximo do vencimento.</small>
   <Form button="Registrar movimento" busy={busy} submit={f=>send({action:"inventory",product:p.id,version:p.version,qty:Number(f.get("qty")),code:read(f,"code")||undefined,expires:read(f,"expires")||undefined,reason:read(f,"reason")},"Saldo atualizado.")}>
    <div className="po-pair"><label>Código do lote<input name="code" maxLength={50} placeholder="Opcional"/></label><label>Validade<input type="date" name="expires"/></label></div>
    <label>Quantidade com sinal<input type="number" name="qty" required placeholder="10 para entrar ou -2 para retirar"/></label>
    <label>Motivo<input minLength={3} name="reason" required maxLength={160}/></label>
   </Form>
   </div>
  </details>)}
 </Box>
}
function Till({d,busy,send}:{d:Shop;busy:boolean;send:Send}){
 const s=d.shift,stats=d.stats!;
 return <div className="po-cols"><div className="po-col">
  <Box title="Meu caixa">
   {s?<><small>Aberto em {now(s.opened)}</small>
   <div className="po-line">Recebimentos líquidos<b>{brl(s.net)}</b></div>
   <div className="po-line">Dinheiro esperado<b>{brl(s.opening+s.cash)}</b></div>
   <Form button="Encerrar caixa" busy={busy} submit={f=>{if(confirm("Encerrar o caixa com o valor contado?"))void send({action:"close",shift:s.id,counted:cents(read(f,"counted"))},"Caixa encerrado.")}}><Amount label="Dinheiro contado (R$)" name="counted" value={Math.max(0,s.opening+s.cash)}/></Form></>:<Form button="Abrir caixa" busy={busy} submit={f=>send({action:"open",opening:cents(read(f,"opening"))},"Caixa aberto.")}><Amount label="Fundo inicial em dinheiro (R$)" name="opening"/></Form>}
   {d.history.map(h=><div key={h.id} className="po-line"><span>{h.name}<small>{now(h.opened)}</small></span><b>{h.closed?"Diferença "+brl(h.counted-h.expected):"Aberto"}</b></div>)}
  </Box>
  <Box title="Resultados do PDV"><small>Vendas líquidas desde a implantação · devoluções descontadas do período original.</small>
   <div className="po-stats">{[["Hoje",stats.today],["Neste mês",stats.month],["Lucro bruto",stats.profit],["Ticket médio",stats.orders?stats.month/stats.orders:0]].map(([k,v])=><div key={k}><small>{k}</small><strong>{brl(Number(v))}</strong></div>)}</div>
   <small>O lucro usa o custo informado no momento da venda. Produtos sem custo cadastrado entram com custo zero.</small>
   <h4>Mais vendidos no mês</h4>{!stats.best.length&&<small>Ainda não há vendas.</small>}
   {stats.best.map((b,i)=><div className="po-line" key={b.name}><span>{i+1}. {b.name}</span><b>{b.qty} un.</b></div>)}
  </Box></div>
  <Box title="Descontos e fidelidade"><small>Vale o maior desconto por produto. O cupom de aniversário aparece no dia cadastrado, uma vez por ano. VIP e nível exigem plano ativo. Pontos são creditados com o programa Rewards ativo.</small>
  <Form button="Salvar regras" busy={busy||!d.owner} submit={f=>send({action:"rules",version:d.version,rules:Object.fromEntries(Object.keys(captions).map(n=>[n,Number(f.get(n))]))},"Regras atualizadas.")}>
   {Object.entries(captions).map(([name,label])=><label key={name}>{label}{name==="points"?"":" (%)"}<input name={name} defaultValue={d.rules[name as keyof Rules]} disabled={!d.owner} type="number" min="0" max={name==="points"?10:90} required/></label>)}
   {!d.owner&&<small>O titular da academia configura os benefícios.</small>}
  </Form></Box>
 </div>
}
const navs=[
 ["Vitrine",Store],["Carrinho",ShoppingCart],["Pedidos",ReceiptText],["Comandas",Wallet],
 ["Produtos",Tags],["Inventário",Boxes],["Caixa",ChartColumn]
] as const;
type Tab=typeof navs[number][0];
export function StoreConsole({children,units=[],rev,reload,vendors}:{children:ReactNode;units?:Unit[];rev:unknown;reload:()=>void;vendors?:()=>void}){
 const [info,set]=useState<Shop>(),[page,tab]=useState<Tab>("Vitrine"),[busy,working]=useState(false),[note,say]=useState(""),[error,fail]=useState("");
 const [filter,search]=useState(""),[category,choose]=useState("Todos"),[favorites,save]=useState(false),[sid,identify]=useState(""),[unit,changeUnit]=useState(""),[qr,scan]=useState(false),[mode,switchMode]=useState<Channel>("counter"),[lines,cart]=useState<Line[]>([]),[term,find]=useState(""),[stage,pick]=useState("all");
 const root=useRef<HTMLDivElement>(null),lock=useRef(false),generation=useRef(0),token=useRef(""),last=useRef(""),photo=useRef<HTMLInputElement>(null);
 function go(next:Tab){tab(next);fail("");say("");requestAnimationFrame(()=>root.current?.scrollIntoView({block:"start"}))}
 async function load(){
  const gen=++generation.current;
  try{const r=await fetch("/api/store",{cache:"no-store"}),body=await r.json();
   if(gen!==generation.current)return;if(!r.ok)throw Error(body.error);
   set(body);fail("");
  }catch(e){if(gen===generation.current)fail((e as Error).message||"Sem conexão. Atualize a loja.")}
 }
 useEffect(()=>{void load();return()=>{generation.current++}},[rev]);
 useEffect(()=>{if(!lines.length)return;const leave=(e:BeforeUnloadEvent)=>{e.preventDefault();e.returnValue=""};window.addEventListener("beforeunload",leave);return()=>window.removeEventListener("beforeunload",leave)},[lines.length]);
 const send:Send=async(payload,msg,done)=>{
  if(lock.current)return;lock.current=true;working(true);say("");fail("");
  const fingerprint=JSON.stringify(payload);
  if(!token.current||last.current!==fingerprint){token.current=uid();last.current=fingerprint}
  try{
   const r=await fetch("/api/store",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({...payload,id:token.current})});
   const j=await r.json();
   if(!r.ok){if(r.status===409)await load();throw Error(j.error)}
   token.current="";last.current="";
   if(j.student){identify(j.student);switchMode("counter")}
   done?.();say(msg);await load();
   if(["order","status","inventory","details","settle"].includes(String(payload.action)))reload();
  }catch(e){fail(e instanceof TypeError?"Conexão interrompida. Confira os pedidos antes de repetir.":(e as Error).message)}
  finally{lock.current=false;working(false);requestAnimationFrame(()=>root.current?.querySelector(".po-note")?.scrollIntoView({block:"nearest"}))}
 };
 if(!info)return <div className="po"><section className="po-box">{error||"Abrindo a loja…"}{error&&<button onClick={load}>Atualizar</button>}</section></div>;
 const d=info,admin=d.admin,c=admin?d.customers.find(x=>x.id===sid):d.customers[0],benefits=benefit(c,d.rules);
 const pending=d.orders.filter(x=>x.stage==="pending"||x.stage==="paid"||x.stage==="ready").length;
 const catalog=d.products.filter(x=>x.active),shown=catalog.filter(p=>matchesSearch(p.name+" "+p.sku+" "+p.category,filter)&&(category==="Todos"||p.category===category)&&(!favorites||d.favorites.includes(p.id)));
 const totalItems=lines.reduce((n,l)=>n+l.qty,0),active=d.orders.filter(o=>o.student===c?.id&&o.stage==="open");
 let q:ReturnType<typeof quote>|undefined,issue="";
 try{q=quote(catalog,c,d.rules,lines,d.rewards)}catch(e){issue=(e as Error).message}
 function adjust(id:string,delta:number){
  const item=lines.find(x=>x.product===id),qty=(item?.qty||0)+delta;
  if(qty>Math.min(1000,catalog.find(x=>x.id===id)?.available||0)){fail("Limite de estoque atingido.");return}
  fail("");say("");cart(qty<=0?lines.filter(x=>x.product!==id):item?lines.map(x=>x===item?{...x,qty}:x):[...lines,{product:id,qty,redeem:false}])
 }
 function addCode(value:string){
  const p=catalog.find(x=>x.sku.toLowerCase()===value.toLowerCase().trim());
  if(p){adjust(p.id,1);search("");choose("Todos");save(false)}
  else fail("Código não encontrado. Procure pelo nome ou SKU.");
 }
 async function barcode(file?:File){
  if(!file)return;
  type Detector=new()=>{detect:(b:ImageBitmap)=>Promise<{rawValue:string}[]>};
  const Detect=(window as Window&{BarcodeDetector?:Detector}).BarcodeDetector;
  if(!Detect){fail("Leitor indisponível neste navegador. Digite o SKU ou use um leitor USB.");return}
  try{const image=await createImageBitmap(file);
   try{const codes=await new Detect().detect(image);if(codes.length!==1)throw Error();addCode(codes[0].rawValue)}finally{image.close()}
  }catch{fail("Fotografe só um código, com boa iluminação, ou digite o SKU.")}
 }
 const sendOrder=(channel:Channel,v:Task)=>{if(!q||!lines.length||busy)return;
  void send({action:"order",channel,student:c?.id||null,unit:unit||null,lines,spent:q.spent,total:q.total,earned:q.earned,...v},channel==="pix"?"Pedido criado. Abra o primeiro pedido para pagar com Pix.":channel==="tab"?"Anotado na comanda.":"Pedido registrado.",()=>{
   cart([]);identify("");switchMode("counter");find("");pick("all");go(channel==="tab"?"Comandas":"Pedidos")
  })
 };
 const select=admin&&<div className="po-customer"><label>Aluno<select value={sid} onChange={e=>{identify(e.target.value);switchMode("counter")}}>
 <option value="">{page==="Comandas"?"Escolha o aluno":"Venda avulsa"}</option>{d.customers.map(v=><option key={v.id} value={v.id}>{v.name} · {v.id.slice(-5)}</option>)}</select></label><button onClick={()=>scan(true)}><ScanLine/> Ler QR</button></div>;
 const hint=c&&<small>{c.name} · {levelLabels[c.level]}{c.vip&&c.active?" · VIP":""}{benefits[1]?" · "+benefits[0]+" −"+benefits[1]+"%":""}{d.rewards?" · "+c.balance+" pts":""}</small>;
 const tools=(id:string,n:number)=><div className="po-count"><button aria-label="Retirar uma unidade" onClick={()=>adjust(id,-1)}>{n===1?<Trash2/>:<Minus/>}</button><b>{n}</b><button aria-label="Adicionar uma unidade" onClick={()=>adjust(id,1)}><Plus/></button></div>;
 const till=()=>go("Caixa");
 return <div className="po" ref={root}>
  <header className="po-banner">
   <div><small>TRIBO STORE {admin?" · RECEPÇÃO":""}</small><h2>{page==="Vitrine"?(admin?"Ponto de venda":"Loja da academia"):page}</h2>
   <span>{admin?(d.shift?"Caixa aberto · "+brl(d.shift.net):"Caixa fechado"):(c?.used?"Na comanda · "+brl(c.used):"Escolha seus produtos e retire na recepção.")}</span></div>
   <div><button onClick={()=>void load()} aria-label="Atualizar loja"><RefreshCw/></button>{admin&&!d.shift?<button className="po-primary" onClick={till}><Wallet/> Abrir caixa</button>:<button onClick={()=>go("Carrinho")}><ShoppingCart/> {totalItems} · {q?brl(q.total):"Revisar"}</button>}</div>
  </header>
  <div className="po-nav" role="group" aria-label="Seções da loja">{navs.filter((_,i)=>admin||i<3).map(([n,I])=><button key={n} onClick={()=>go(n)} aria-pressed={page===n}><I/>{n}{n==="Carrinho"&&!!totalItems&&<b>{totalItems}</b>}{n==="Pedidos"&&!!pending&&<b>{pending}</b>}</button>)}</div>
  {qr&&<CardScanner onCode={code=>void send({action:"lookup",code},"Aluno identificado.")} onClose={()=>scan(false)}/>}
  {(error||note)&&<div className="po-note" role={error?"alert":"status"}>{error?<AlertTriangle/>:<CircleCheck/>}{error||note}<button onClick={()=>{say("");fail("")}}>Fechar</button></div>}
  <fieldset disabled={busy} className="po-body">
   {page==="Vitrine"&&<>
    <div className="po-box">
     {select}{hint}
     <div className="po-line"><div className="po-grow" onKeyDown={e=>{if(admin&&e.key==="Enter"){e.preventDefault();addCode(filter)}}}><Find value={filter} set={search} label={admin?"Nome ou SKU · Enter adiciona":"Buscar produto"}/></div>
      {admin?<><input type="file" hidden accept="image/*" capture="environment" ref={photo} onChange={e=>{void barcode(e.target.files?.[0]);e.target.value=""}}/><button onClick={()=>photo.current?.click()}><ScanBarcode/>Código</button></>:<button aria-pressed={favorites} onClick={()=>save(!favorites)}><Heart/>Favoritos</button>}
     </div>
     <div className="po-nav">{["Todos",...new Set(catalog.map(p=>p.category))].map(name=><button key={name} aria-pressed={category===name} onClick={()=>choose(name)}>{name}</button>)}</div>
    </div>
    {!shown.length&&<Box title={catalog.length?"Nenhum produto encontrado":"Catálogo vazio"}>{admin?<button onClick={()=>go("Produtos")}><Plus/> Cadastrar produto</button>:<button onClick={()=>{save(false);search("");choose("Todos")}}>Mostrar todos</button>}</Box>}
    <div className="po-grid">{shown.map(p=>{
     const n=lines.find(x=>x.product===p.id)?.qty||0,off=Math.max(p.promo,benefits[1]),fav=d.favorites.includes(p.id);
     return <article key={p.id} className="po-item"><div className="po-photo">
      <Illustration rev={p.image} alt={p.name}><ShoppingBag/></Illustration>
      {off>0&&<span>−{off}%</span>}
      {!admin&&<button aria-label={(fav?"Remover dos favoritos · ":"Favoritar · ")+p.name} aria-pressed={fav} onClick={()=>void send({action:"favorite",product:p.id,enabled:!fav},fav?"Favorito removido.":"Produto favoritado.")}><Heart fill={fav?"currentColor":"none"}/></button>}
     </div>
     <div className="po-caption"><small>{p.category}{admin?" · "+p.sku:""}</small><h3>{p.name}</h3></div>
     <div><b>{brl(discounted(p.price,off))}</b>{off>0&&<s>{brl(p.price)}</s>}<small>{admin?p.available+" em estoque":p.available?"Disponível":"Indisponível"}{p.points>0&&d.rewards?" · "+p.points+" pts":""}</small></div>
     {n?tools(p.id,n):<button disabled={!p.available} onClick={()=>adjust(p.id,1)}><Plus/>{p.available?"Adicionar":"Esgotado"}</button>}</article>
    })}</div>
    {totalItems>0&&<button className="po-cartbar" onClick={()=>go("Carrinho")}><ShoppingBag/> Ver carrinho · {totalItems}<strong>{q?brl(q.total):"Revisar"}</strong><ArrowRight/></button>}
   </>}
   {page==="Carrinho"&&<div className="po-cols">
    <Box title="Itens da compra" action={<button onClick={()=>go("Vitrine")}><ArrowLeft/> Vitrine</button>}>
     {select}{hint}
     {admin&&units.some(x=>x.active)&&<label>Unidade<select value={unit} onChange={e=>changeUnit(e.target.value)}><option value="">Sem unidade</option>{units.filter(x=>x.active).map(x=><option key={x.id} value={x.id}>{x.name}</option>)}</select></label>}
     {!lines.length&&<p>Adicione um produto da vitrine para começar.</p>}
     {lines.map(l=>{const p=d.products.find(x=>x.id===l.product),line=q?.items.find(i=>i.product===l.product);return <div className="po-row" key={l.product}>
      <div className="po-line"><div><strong>{p?.name||"Indisponível"}</strong><small>{line?(line.points?line.points+" pts":brl(line.sum)):"Confira este item"}</small></div>{tools(l.product,l.qty)}</div>
      {((p?.points&&c&&d.rewards)||l.redeem)?<label className="po-tick"><input type="checkbox" checked={l.redeem} onChange={()=>cart(lines.map(x=>x===l?{...x,redeem:!l.redeem}:x))}/>Usar {l.qty*(p?.points||0)} pontos</label>:null}
     </div>})}
     {lines.length>0&&<button onClick={()=>{if(confirm("Esvaziar carrinho?"))cart([])}}>Esvaziar carrinho</button>}
    </Box>
    {lines.length>0&&<Box title="Resumo">
     {issue&&<p role="alert">{issue}</p>}
     {q&&<>
      <div className="po-line">Desconto<b>{brl(q.discount)}</b></div>
      {!!q.earned&&<div className="po-line">Após pagamento<b>+{q.earned} pontos</b></div>}
      <div className="po-line po-total">Total<strong>{brl(q.total)}{!!q.spent&&" + "+q.spent+" pts"}</strong></div>
      {admin?<>{c&&q.total>0&&<div className="po-nav"><button aria-pressed={mode==="counter"} onClick={()=>switchMode("counter")}>Receber agora</button><button aria-pressed={mode==="tab"} onClick={()=>switchMode("tab")}>Comanda</button></div>}
       {mode==="tab"&&c&&q.total>0?<><small>Crédito disponível · {brl(Math.max(0,c.credit-c.used))}</small><button className="po-primary" disabled={q.total>c.credit-c.used} onClick={()=>{if(confirm("Lançar o consumo na comanda de "+c.name+"?"))sendOrder("tab",{confirmed:true})}}>Lançar na comanda</button><button onClick={()=>go("Comandas")}>Gerenciar limite</button></>:
       !d.shift&&q.total>0?<button className="po-primary" onClick={till}>Abrir caixa para vender</button>:
       <Payments key={q.total+"-"+sid} total={q.total} submit={p=>sendOrder("counter",p)} busy={busy} label="Concluir venda"/>}</>:<>
        <small>Retire na recepção. Seu pedido reserva o estoque. A equipe confirma o pagamento.</small>
        {q.total>0&&d.pix&&<button className="po-primary" onClick={()=>sendOrder("pix",{confirmed:true})}>Gerar Pix e reservar</button>}
        <button onClick={()=>sendOrder("pickup",{confirmed:true})}>{q.total?"Pagar na retirada":"Confirmar resgate"}</button>
       </>}
     </>}
    </Box>}
   </div>}
   {page==="Pedidos"&&<Box title={admin?"Histórico de pedidos":"Meus pedidos"}>
    <div className="po-pair"><Find value={term} set={find} label="Buscar pedido, nome ou produto"/><select aria-label="Filtrar situação" value={stage} onChange={e=>pick(e.target.value)}><option value="all">Todas as situações</option>{Object.entries(labels).map(([k,l])=><option key={k} value={k}>{l}</option>)}</select></div>
    {!d.orders.length&&<p>Os pedidos aparecerão aqui após a primeira compra.</p>}
    {d.orders.filter(x=>(stage==="all"||stage===x.stage)&&matchesSearch(x.name+" "+x.id+" "+x.items.map(i=>i.name).join(" "),term)).map(x=><Ticket key={x.id+x.stage} x={x} d={d} busy={busy} send={send} showTill={till}/>)}
   </Box>}
   {admin&&page==="Produtos"&&children}
   {admin&&page==="Inventário"&&<Stockroom d={d} send={send} busy={busy} vendors={vendors}/>}
   {admin&&page==="Caixa"&&<Till d={d} busy={busy} send={send}/>}
   {admin&&page==="Comandas"&&<div className="po-cols">
    <Box title="Comandas em aberto">{select}
     {!d.customers.some(x=>x.used>0)&&<small>Não há comandas em aberto.</small>}
     {d.customers.filter(v=>v.used>0).map(v=><button key={v.id} className="po-line" aria-pressed={v.id===c?.id} onClick={()=>identify(v.id)}>{v.name} · {brl(v.used)}<ChevronRight/></button>)}
    </Box>
    <Box title={c?.name||"Limite de consumo"}>{!c?<p>Escolha um aluno ou leia o cartão. O limite inicial é zero.</p>:<>
     <Form key={c.id+c.credit} busy={busy} button="Confirmar limite" submit={f=>{if(confirm("Alterar a autorização de consumo de "+c.name+"?"))void send({action:"limit",student:c.id,credit:cents(read(f,"limit"))},"Limite atualizado.")}}>
      <Amount name="limit" label="Limite autorizado (R$) · zero desativa" value={c.credit}/>
     </Form>
     {active.map(x=><Ticket key={x.id} d={d} x={x} send={send} busy={busy} showTill={till}/>)}
     {c.used>0&&(d.shift?<Payments key={c.id+"-"+c.used} total={c.used} busy={busy} submit={p=>send({action:"settle",orders:active.map(x=>x.id),...p},"Comanda liquidada.")} label="Receber comanda"/>:<button onClick={till}>Abrir caixa para receber</button>)}
    </>}</Box>
   </div>}
  </fieldset>
 </div>
}
