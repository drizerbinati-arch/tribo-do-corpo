import {randomUUID} from "node:crypto";
import {memberStudent,type Q} from "./academy-account";
import {hashToken,type User} from "./portable-auth";
import {lockRewards,rewardConfig} from "./rewards-server";
import {today} from "./gym";
import {pixPayload} from "./tribo-pay";
import {defaults,quote,type Action,type Rules,type Customer,type Product,type Payment,type Item} from "./store";
type Allocation={id:string;code:string|null;qty:number};
export class StoreIssue extends Error{constructor(msg:string,readonly status=409){super(msg)}}
function check(v:unknown,msg:string,status=409):asserts v{if(!v)throw new StoreIssue(msg,status)}
const rows=async(c:Q,sql:string,...args:unknown[])=>(await c.query(sql,args)).rows;
const one=async(c:Q,sql:string,...args:unknown[])=>(await rows(c,sql,...args))[0];
const settings=async(c:Q,o:string)=>{
 const r=await one(c,"SELECT rules,version FROM store_rules WHERE owner=$1",o);
 return {rules:(r?.rules||defaults) as Rules,version:r?.version||0};
};
const pixSettings=(c:Q,o:string)=>one(c,'SELECT pix_key AS "pixKey",merchant,city FROM pay_settings WHERE owner=$1',o);
async function catalog(c:Q,o:string,admin:boolean,ids?:string[]){
 const products=await rows(c,`SELECT p.id::text,p.sku,p.name,p.category,p.price_cents AS price,p.promo,p.active,p.reward_cost AS points,
 p.stock-COALESCE((SELECT SUM(qty)::int FROM store_lots WHERE owner=p.owner AND product=p.id AND expires<$2),0) AS available,
 h.revision AS image${admin?",p.stock,p.cost,p.min_stock AS min,p.vendor,p.version":""}
 FROM suite_products p LEFT JOIN catalog_photos h ON h.owner=p.owner AND h.category='product' AND h.item=p.id::text
 WHERE p.owner=$1 AND (p.active OR $3) AND ($4::uuid[] IS NULL OR p.id=ANY($4::uuid[])) ORDER BY p.name,p.id`,o,today(),admin,ids||null);
 return products as Product[];
}
async function people(c:Q,o:string,sid?:string){
 const d=today(),[year,month,day]=d.split("-");
 return (await rows(c,`SELECT g.id,g.payload::jsonb->>'name' AS name,
 COALESCE(e.level,'beginner') AS level,COALESCE((offer.payload::jsonb->>'vip')::boolean,false) AS vip,
 COALESCE(COALESCE(sub.payload::jsonb,g.payload::jsonb->'membership')->>'status'='Ativo' AND COALESCE(sub.payload::jsonb,g.payload::jsonb->'membership')->>'due'>=$2,false) AS active,
 COALESCE(ct.birth_day=$3 AND ct.birth_month=$4 AND NOT EXISTS (SELECT 1 FROM store_orders WHERE owner=g.owner AND student_id=g.id AND coupon=$5 AND stage NOT IN ('returned','cancelled')),false) AS birthday,
 COALESCE((SELECT SUM(amount) FROM rewards_ledger WHERE owner=g.owner AND student_id=g.id),0)::float8 AS balance,
 COALESCE(l.credit,0) AS credit,COALESCE((SELECT SUM(total) FROM store_orders WHERE owner=g.owner AND student_id=g.id AND stage='open'),0)::int AS used
 FROM gym_entries g LEFT JOIN evolution_students e ON e.owner=g.owner AND e.student_id=g.id
 LEFT JOIN relationship_contacts ct ON ct.owner=g.owner AND ct.student_id=g.id
 LEFT JOIN store_limits l ON l.owner=g.owner AND l.student_id=g.id
 LEFT JOIN club_records sub ON sub.owner=g.owner AND sub.id='sub:'||g.id
 LEFT JOIN club_records offer ON offer.owner=g.owner AND offer.id=sub.payload::jsonb->>'offerId'
 WHERE g.owner=$1 AND g.payload::jsonb->>'kind'='student' AND COALESCE(g.payload::jsonb->>'demo','false')='false'
 AND ($6::text IS NULL OR g.id=$6) ORDER BY name`,o,d,+day,+month,year,sid||null)) as Customer[];
}
async function getShift(c:Q,u:User){
 return one(c,`SELECT s.id,s.opened,s.opening,COALESCE(SUM(t.amount) FILTER(WHERE t.method='Dinheiro'),0)::float8 AS cash,
 COALESCE(SUM(t.amount),0)::float8 AS net FROM store_shifts s LEFT JOIN store_tenders t ON t.owner=s.owner AND t.shift_id=s.id
 WHERE s.owner=$1 AND s.actor=$2 AND s.closed IS NULL GROUP BY s.owner,s.id,s.opened,s.opening`,u.owner,u.id);
}
async function stats(c:Q,o:string){
 const d=today(),month=d.slice(0,7)+"-01";
 const stat=await one(c,`SELECT COALESCE(SUM(total) FILTER (WHERE paid=$3),0)::float8 AS today,COALESCE(SUM(total),0)::float8 AS month,
 COALESCE(SUM(total-cost),0)::float8 AS profit,COUNT(*) FILTER(WHERE total>0)::int AS orders
 FROM store_orders WHERE owner=$1 AND stage IN ('paid','ready','done') AND paid BETWEEN $2 AND $3`,o,month,d);
 const best=await rows(c,`SELECT i->>'name' AS name,SUM((i->>'qty')::int)::int AS qty FROM store_orders s CROSS JOIN LATERAL jsonb_array_elements(s.items) i
 WHERE owner=$1 AND stage IN ('paid','ready','done') AND paid BETWEEN $2 AND $3 AND i->>'redeem'='false' GROUP BY i->>'name' ORDER BY qty DESC, name LIMIT 6`,o,month,d);
 return {...stat,best};
}
export async function shop(c:Q,u:User){
 const o=u.owner,admin=u.role==="admin",sid=admin?undefined:await memberStudent(c,u);
 check(admin||sid,"Conta sem vínculo ativo.",403);
 const products=await catalog(c,o,admin),customers=await people(c,o,sid);
 const orders=await rows(c,`SELECT s.id,s.student_id AS student,COALESCE(g.payload::jsonb->>'name','Avulsa') AS name,
  stage,channel,day::text,paid::text,items,total,spent,earned,discount,pix,tender,payment_group AS "group"${admin?",reason,allocations":""}
  FROM store_orders s LEFT JOIN gym_entries g ON g.owner=s.owner AND g.id=s.student_id
  WHERE s.owner=$1 AND ($2::text IS NULL OR s.student_id=$2) ORDER BY created_at DESC`,o,sid||null);
 const cfg=await rewardConfig(o,c);
 const common={admin,day:today(),products,customers,orders,...await settings(c,o),rewards:cfg.active&&!!cfg.startDay&&cfg.startDay<=today(),pix:!!await pixSettings(c,o)};
 if(!admin)return {...common,favorites:(await rows(c,"SELECT product FROM store_favorites WHERE owner=$1 AND student_id=$2",o,sid)).map(x=>x.product)};
 const lots=await rows(c,"SELECT product AS id,code,qty,expires::text FROM store_lots WHERE owner=$1 AND qty>0 ORDER BY expires,code",o);
 const vendors=await rows(c,"SELECT id,name FROM finance_suppliers WHERE owner=$1 ORDER BY name",o);
 const history=await rows(c,`SELECT s.id,COALESCE(u.display_name,'Equipe') AS name,s.opened,s.closed,s.counted,s.expected::float8 FROM store_shifts s JOIN auth_users u ON u.id=s.actor WHERE s.owner=$1 AND ($2 OR s.actor=$3) ORDER BY s.opened DESC LIMIT 40`,o,u.isOwner,u.id);
 return {...common,owner:u.isOwner,favorites:[],lots,vendors,shift:await getShift(c,u),history,stats:await stats(c,o)};
}
type Collection={confirmed:boolean;payments:Payment[];reference:string};
async function receive(c:Q,u:User,op:string,total:number,t:Collection,refund=false){
 const o=u.owner;
 check(t.confirmed,"Confirme o recebimento ou devolução do valor.");
 check(t.payments.reduce((s,x)=>s+x.amount,0)===total&&new Set(t.payments.map(x=>x.method)).size===t.payments.length,"Confira a soma e os meios de pagamento.");
 if(!total)return;
 const shift=await getShift(c,u);
 check(shift,"Abra seu caixa antes de movimentar valores.");
 for(const pay of t.payments){
  const id=randomUUID(),date=today(),ref=pay.method==="Pix"?t.reference:null;
  if(ref!==null){
   check(/^E[0-9]{8}[0-9A-Z]{23}$/.test(ref),"Informe o identificador E2E do Pix recebido no banco.");
   check(!await one(c,"SELECT 1 FROM pay_invoices WHERE owner=$1 AND bank_reference=$2 UNION ALL SELECT 1 FROM store_tenders WHERE owner=$1 AND reference=$2",o,ref),"Pix já registrado.");
  }
  const name=(refund?"Devolução":"Venda")+" · Tribo Store · "+op.slice(0,8).toUpperCase();
  await c.query(`INSERT INTO finance_entries(owner,id,direction,description,category,amount_cents,due,settled_on,method,notes,series_id,installment,installments)
    VALUES($1,$2,$3,$4,$5,$6,$7,$7,$8,$9,$10,1,1)`,[o,id+":1",refund?"expense":"income",name,refund?"Devolução de produtos":"Venda de produtos",pay.amount,date,pay.method,"Tribo Store "+op,id]);
  await c.query("INSERT INTO finance_events(owner,entry_id,action,snapshot) SELECT owner,id,'create',to_jsonb(f)-'owner' FROM finance_entries f WHERE owner=$1 AND id=$2",[o,id+":1"]);
  await c.query("INSERT INTO store_tenders(owner,id,payment_group,shift_id,finance_id,method,amount,reference,day) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9)",[o,id,op,shift.id,id+":1",pay.method,refund?-pay.amount:pay.amount,ref,date]);
 }
}
async function points(c:Q,u:User,sid:string|null,key:string,n:number,label:string){
 if(!sid||!n)return;
 await c.query("INSERT INTO rewards_ledger(owner,student_id,source_key,kind,amount,label,day,actor_id) VALUES($1,$2,$3,$4,$5,$6,$7,$8)",
 [u.owner,sid,"store:"+key,n>0&&label.startsWith("Estorno de resgate")?"refund":n<0&&label.startsWith("Resgate")?"redeem":"adjustment",n,label,today(),u.id]);
}
async function change(c:Q,u:User,id:string,qty:number,reason:string){
 const updated=await c.query("UPDATE suite_products SET stock=stock+$3,version=version+1 WHERE owner=$1 AND id=$2 AND stock+$3 BETWEEN 0 AND 1000000",[u.owner,id,qty]);
 check(updated.rowCount,"Estoque insuficiente ou acima do limite.");
 await c.query("INSERT INTO suite_stock(owner,id,product_id,quantity,reason,actor_id) VALUES($1,$2,$3,$4,$5,$6)",[u.owner,randomUUID(),id,qty,reason,u.id]);
}
async function verifyLots(c:Q,o:string,batches:Allocation[]){
 for(const batch of batches){
  if(!batch.code)continue;
  const valid=await one(c,"SELECT 1 FROM store_lots WHERE owner=$1 AND product=$2 AND code=$3 AND expires>=$4",o,batch.id,batch.code,today());
  check(valid,"Lote "+batch.code+" vencido ou indisponível. Não entregue. Confira o pagamento antes de cancelar ou registrar uma devolução.");
 }
}
async function allocate(c:Q,u:User,items:Item[],op:string){
 const allocations:Allocation[]=[];
 for(const i of items){
  let n=i.qty;
  const lots=await rows(c,"SELECT code,qty FROM store_lots WHERE owner=$1 AND product=$2 AND expires>=$3 AND qty>0 ORDER BY expires,code FOR UPDATE",u.owner,i.product,today());
  for(const lot of lots){
   const qty=Math.min(n,lot.qty);
   await c.query("UPDATE store_lots SET qty=qty-$4 WHERE owner=$1 AND product=$2 AND code=$3",[u.owner,i.product,lot.code,qty]);
   allocations.push({id:i.product,code:lot.code,qty});n-=qty;if(!n)break;
  }
  if(n)allocations.push({id:i.product,code:null,qty:n});
  await change(c,u,i.product,-i.qty,"Pedido "+op.slice(0,8));
 }
 return allocations;
}
async function order(c:Q,u:User,a:Extract<Action,{action:"order"}>,admin:boolean,sid?:string){
 const o=u.owner,counter=a.channel==="counter",tab=a.channel==="tab";
 check(admin?counter||tab:!counter&&!tab&&a.student===sid,"Operação indisponível neste perfil.",403);
 check(!a.unit||admin&&await one(c,"SELECT 1 FROM suite_units WHERE owner=$1 AND id=$2 AND active",o,a.unit),"Unidade indisponível.");
 if(!admin)check(!await one(c,"SELECT 1 FROM store_orders WHERE owner=$1 AND student_id=$2 AND stage='pending'",o,sid),"Conclua o pedido pendente antes de criar outro.");
 const cfg=await lockRewards(o,c);
 const person=a.student?(await people(c,o,a.student))[0]:undefined;
 check(!a.student||person,"Cadastro inválido.");
 const ids=a.lines.map(x=>x.product);
 await c.query("SELECT id FROM suite_products WHERE owner=$1 AND id=ANY($2::uuid[]) ORDER BY id FOR UPDATE",[o,ids]);
 const products=await catalog(c,o,true,ids),{rules}=await settings(c,o);
 let q;
 try{q=quote(products,person,rules,a.lines,cfg.active&&!!cfg.startDay&&cfg.startDay<=today())}catch(e){throw new StoreIssue((e as Error).message)}
 check(q.total===a.total&&q.earned===a.earned&&q.spent===a.spent,"Valores alterados. Atualize a loja antes de confirmar.");
 if(tab)check(person&&person.credit>=person.used+q.total&&q.total>0,"Comanda desabilitada ou limite insuficiente.");
 if(!counter)check(!a.payments.length,"Escolha o recebimento ao fechar a conta.");
 if(!admin)check(a.confirmed,"Confirme o pedido.");
 const cleared=counter||!q.total;
 let pix=null;
 if(a.channel==="pix"){
  const p=await pixSettings(c,o);check(p&&q.total,"Pix indisponível.");
  pix=pixPayload(p,q.total,"L"+a.id.replaceAll("-","").slice(0,24));
 }
 const allocations=await allocate(c,u,q.items,a.id);
 if(counter)await receive(c,u,a.id,q.total,a);
 const stage=counter?"done":tab?"open":cleared?"paid":"pending";
 const cost=q.items.reduce((n,i)=>n+i.qty*products.find(p=>p.id===i.product)!.cost!,0);
 await c.query(`INSERT INTO store_orders(owner,id,actor,student_id,unit_id,channel,stage,day,paid,items,allocations,total,discount,cost,spent,earned,coupon,pix,tender,cashier,payment_group,delivered)
 VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10::jsonb,$11::jsonb,$12,$13,$14,$15,$16,$17,$18,$19::jsonb,$20,$21,CASE WHEN $7='done' THEN now() END)`,
 [o,a.id,u.id,a.student,a.unit||null,a.channel,stage,today(),cleared?today():null,JSON.stringify(q.items),JSON.stringify(allocations),q.total,q.discount,cost,q.spent,q.earned,q.coupon?today().slice(0,4):null,pix,cleared?JSON.stringify(a.payments):null,counter?u.id:null,cleared?a.id:null]);
 await points(c,u,a.student,a.id+"-use",-q.spent,"Resgate de produtos · Loja");
 if(cleared)await points(c,u,a.student,a.id+"-earn",q.earned,"Compra · Loja");
}
export async function transact(c:Q,u:User,a:Action){
 const o=u.owner,admin=u.role==="admin",sid=admin?undefined:await memberStudent(c,u);
 check(admin||sid,"Conta sem vínculo ativo.",403);
 check(admin||["favorite","order","status"].includes(a.action),"Acesso restrito.",403);
 if(a.action==="lookup"){
  const found=await one(c,"SELECT student_id AS student FROM student_cards WHERE owner=$1 AND code=$2",o,a.code);
  check(found,"Cartão inválido ou de outra academia.",404);return found;
 }
 const digest=hashToken(JSON.stringify(a));
 const earlier=await one(c,"SELECT actor,digest FROM store_operations WHERE owner=$1 AND id=$2",o,a.id);
 if(earlier){check(earlier.actor===u.id&&earlier.digest===digest,"Código de operação repetido.");return {ok:true,replayed:true}}
 switch(a.action){
 case "favorite":{
  check(sid,"Abra a loja com seu perfil de aluno.",403);
  if(a.enabled)await c.query("INSERT INTO store_favorites SELECT owner,$2,id FROM suite_products WHERE owner=$1 AND id=$3 AND active ON CONFLICT DO NOTHING",[o,sid,a.product]);
  else await c.query("DELETE FROM store_favorites WHERE owner=$1 AND student_id=$2 AND product=$3",[o,sid,a.product]);break;
 }
 case "open":
  check(!await getShift(c,u),"Seu caixa já está aberto.");
  await c.query("INSERT INTO store_shifts(owner,id,actor,opening) VALUES($1,$2,$3,$4)",[o,a.id,u.id,a.opening]);break;
 case "close":{
  const p=await getShift(c,u);check(p&&p.id===a.shift,"Caixa inválido ou encerrado.");
  await c.query("UPDATE store_shifts SET closed=now(),expected=$3,counted=$4 WHERE owner=$1 AND id=$2",[o,p.id,p.opening+p.cash,a.counted]);break;
 }
 case "rules":{
  check(u.isOwner,"Somente o titular pode alterar as regras.",403);
  check((await settings(c,o)).version===a.version,"Regras desatualizadas.");
  await c.query("INSERT INTO store_rules(owner,rules) VALUES($1,$2::jsonb) ON CONFLICT(owner) DO UPDATE SET rules=excluded.rules,version=store_rules.version+1",[o,JSON.stringify(a.rules)]);break;
 }
 case "limit":{
  check((await people(c,o,a.student))[0],"Selecione um aluno real.");
  await c.query("INSERT INTO store_limits(owner,student_id,credit,changed_by) VALUES($1,$2,$3,$4) ON CONFLICT(owner,student_id) DO UPDATE SET credit=excluded.credit,changed_by=excluded.changed_by,changed_at=now()",[o,a.student,a.credit,u.id]);break;
 }
 case "details":{
  check(!a.vendor||await one(c,"SELECT 1 FROM finance_suppliers WHERE owner=$1 AND id=$2",o,a.vendor),"Fornecedor indisponível.");
  check((await c.query("UPDATE suite_products SET category=$3,cost=$4,promo=$5,reward_cost=$6,vendor=$7,version=version+1 WHERE owner=$1 AND id=$2 AND version=$8",[o,a.product,a.category,a.cost,a.promo,a.points,a.vendor,a.version])).rowCount,"O produto mudou. Atualize e tente de novo.");break;
 }
 case "inventory":{
  const p=await one(c,"SELECT stock FROM suite_products WHERE owner=$1 AND id=$2 AND version=$3 FOR UPDATE",o,a.product,a.version);
  check(p,"Estoque alterado. Atualize a página.");
  if(a.code){
   const lot=await one(c,"SELECT qty,expires::text FROM store_lots WHERE owner=$1 AND product=$2 AND code=$3 FOR UPDATE",o,a.product,a.code);
   if(lot){
    check(lot.qty+a.qty>=0&&(!a.expires||lot.expires===a.expires)&&(a.qty<0||lot.expires>=today()),"Confira a quantidade e a validade deste lote.");
    await c.query("UPDATE store_lots SET qty=qty+$4 WHERE owner=$1 AND product=$2 AND code=$3",[o,a.product,a.code,a.qty]);
   }else{
    check(a.qty>0&&a.expires&&a.expires>=today(),"Informe uma validade para o novo lote.");
    await c.query("INSERT INTO store_lots VALUES($1,$2,$3,$4,$5)",[o,a.product,a.code,a.qty,a.expires]);
   }
  }else{
   check(!a.expires,"Informe o código do lote.");
   const tracked=await one(c,"SELECT COALESCE(SUM(qty),0)::int AS n FROM store_lots WHERE owner=$1 AND product=$2",o,a.product);
   check(p.stock+a.qty>=tracked.n,"Escolha o lote para baixar as unidades controladas.");
  }
  await change(c,u,a.product,a.qty,a.reason+(a.code?" · Lote "+a.code:""));break;
 }
 case "order":await order(c,u,a,admin,sid);break;
 case "settle":{
  const list=await rows(c,"SELECT * FROM store_orders WHERE owner=$1 AND id=ANY($2::uuid[]) ORDER BY id FOR UPDATE",o,a.orders);
  check(list.length===a.orders.length&&list.every(x=>x.student_id===list[0].student_id&&(x.stage==="open"||x.stage==="pending"&&list.length===1)),"A conta foi alterada. Atualize para continuar.");
  if(list[0].stage==="pending")await verifyLots(c,o,list[0].allocations);
  if(list[0].channel==="pix")check(a.payments.length===1&&a.payments[0].method==="Pix","Confira o Pix do pedido.");
  if(list[0].stage==="open")check((await one(c,"SELECT COUNT(*)::int AS n FROM store_orders WHERE owner=$1 AND student_id=$2 AND stage='open'",o,list[0].student_id)).n===list.length,"Confira o total atualizado da comanda.");
  await receive(c,u,a.id,list.reduce((s,x)=>s+x.total,0),a);
  await lockRewards(o,c);
  for(const x of list){
   await c.query("UPDATE store_orders SET paid=$3,stage=$4,pix=NULL,cashier=$5,tender=$6::jsonb,payment_group=$7,delivered=CASE WHEN channel='tab' THEN now() END WHERE owner=$1 AND id=$2",[o,x.id,today(),x.stage==="open"?"done":"paid",u.id,JSON.stringify(a.payments),a.id]);
   await points(c,u,x.student_id,x.id+"-earn",x.earned,"Compra · Loja");
  }
  break;
 }
 case "status":{
  const x=await one(c,"SELECT * FROM store_orders WHERE owner=$1 AND id=$2 FOR UPDATE",o,a.order);
  check(x&&(admin||x.student_id===sid&&a.stage==="cancelled"&&x.stage==="pending"&&x.channel==="pickup"),"Pedido indisponível.",403);
  if(a.stage==="ready"||a.stage==="done"){
   check(x.stage==="paid"||x.stage==="ready"&&a.stage==="done","O pedido precisa estar pago.");
   await verifyLots(c,o,x.allocations);
   await c.query("UPDATE store_orders SET stage=$3,delivered=CASE WHEN $3='done' THEN now() END WHERE owner=$1 AND id=$2",[o,x.id,a.stage]);break;
  }
  check(a.reason&&a.confirmed,"Informe o motivo e confirme a operação.");
  await lockRewards(o,c);
  if(a.stage==="returned"){
   check(["paid","ready","done"].includes(x.stage),"Este pedido não pode ser devolvido.");
   await receive(c,u,a.id,x.total,a,true);
   await points(c,u,x.student_id,x.id+"-reverse",-x.earned,"Estorno dos pontos da compra");
  }else check(["pending","open"].includes(x.stage),"Cancelamento indisponível.");
  if(x.spent)await points(c,u,x.student_id,x.id+"-restore",x.spent,"Estorno de resgate · Loja");
  if(x.stage==="pending"||a.restock){
   for(const batch of x.allocations as Allocation[]){
    if(batch.code)await c.query("UPDATE store_lots SET qty=qty+$4 WHERE owner=$1 AND product=$2 AND code=$3",[o,batch.id,batch.code,batch.qty]);
    await change(c,u,batch.id,batch.qty,"Reposição "+x.id.slice(0,8)+" · "+a.reason);
   }
  }
  await c.query("UPDATE store_orders SET stage=$3,pix=NULL,reason=$4 WHERE owner=$1 AND id=$2",[o,x.id,a.stage,a.reason]);break;
 }
 }
 const target="order" in a?a.order:"product" in a?a.product:"student" in a?a.student:"orders" in a?a.orders.join(","):a.id;
 await c.query("INSERT INTO store_operations(owner,id,actor,action,target,digest) VALUES($1,$2,$3,$4,$5,$6)",[o,a.id,u.id,a.action,target,digest]);
 return {ok:true};
}
