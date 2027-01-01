import {database} from "@/db/portable";
import {currentUser,sameOrigin} from "@/lib/portable-auth";
import {financeAction,monthlyDate,day} from "@/lib/finance";
import {today,type Student} from "@/lib/gym";
import type {Payment} from "@/lib/club";
import type {PoolClient} from "pg";

const respond=(body:unknown,status=200)=>Response.json(body,{status,headers:{"Cache-Control":"private, no-store"}});
const columns="id,direction,description,category,supplier_id,amount_cents,due::text AS due,settled_on::text AS settled_on,method,cancelled,notes,series_id,installment,installments,version";
class Invalid extends Error {constructor(message:string,readonly status=409){super(message)}}
async function audit(c:PoolClient,owner:string,id:string,action:string){
 await c.query("INSERT INTO finance_events(owner,entry_id,action,snapshot) SELECT owner,id,$3,to_jsonb(e)-'owner' FROM finance_entries e WHERE owner=$1 AND id=$2",[owner,id,action]);
}
export async function GET(req:Request){
 const u=await currentUser(req);if(u?.role!=="admin")return respond({error:"Acesso restrito à administração."},403);
 try{
  const id=new URL(req.url).searchParams.get("history");
  if(id){
   const rows=await database().query("SELECT action,created_at,snapshot FROM finance_events WHERE owner=$1 AND entry_id=$2 ORDER BY event_id DESC",[u.owner,id]);
   return respond({history:rows.rows});
  }
  const [entries,suppliers,receipts,members]=await Promise.all([
   database().query("SELECT "+columns+" FROM finance_entries WHERE owner=$1 ORDER BY due,id",[u.owner]),
   database().query("SELECT id,name,contact,document,notes,version FROM finance_suppliers WHERE owner=$1 ORDER BY name,id",[u.owner]),
   database().query("SELECT payload FROM club_records WHERE owner=$1 AND payload::jsonb->>'kind'='payment'",[u.owner]),
   database().query("SELECT payload FROM gym_entries WHERE owner=$1 AND payload::jsonb->>'kind'='student'",[u.owner])
  ]);
  const students=members.rows.map(r=>JSON.parse(r.payload) as Student);
  const byStudent=new Map(students.map(s=>[s.id,s]));
  const payments=receipts.rows.map(r=>JSON.parse(r.payload) as Payment).filter(p=>!byStudent.get(p.studentId)?.demo).map(p=>({...p,name:byStudent.get(p.studentId)?.name||"Aluno não cadastrado"}));
  return respond({entries:entries.rows,suppliers:suppliers.rows,payments,students:students.filter(s=>!s.demo).map(s=>({id:s.id,name:s.name,membership:s.membership}))});
 }catch(err){console.error("Falha ao consultar financeiro", (err as {code?:string}).code);return respond({error:"Não foi possível consultar o financeiro."},500)}
}
export async function POST(req:Request){
 if(!sameOrigin(req))return respond({error:"Origem inválida."},403);
 const u=await currentUser(req);if(u?.role!=="admin")return respond({error:"Acesso restrito à administração."},403);
 let raw:unknown;try{raw=await req.json()}catch{return respond({error:"Dados inválidos."},400)}
 const parsed=financeAction.safeParse(raw);if(!parsed.success)return respond({error:"Revise os campos, a categoria, a data e o valor."},400);
 const v=parsed.data,owner=u.owner,c=await database().connect();
 try{
  await c.query("BEGIN");
  if(v.action==="supplierCreate"||v.action==="supplierEdit"){
   const args=[owner,v.id,v.name,v.contact,v.document,v.notes];
   const result=await c.query(v.action==="supplierCreate"?"INSERT INTO finance_suppliers(owner,id,name,contact,document,notes) VALUES($1,$2,$3,$4,$5,$6) ON CONFLICT DO NOTHING":"UPDATE finance_suppliers SET name=$3,contact=$4,document=$5,notes=$6,version=version+1 WHERE owner=$1 AND id=$2 AND version=$7",v.action==="supplierCreate"?args:[...args,v.version]);
   if(!result.rowCount)throw new Invalid("Fornecedor já salvo ou alterado. Atualize a lista.");
  }else if(v.action==="create"){
   if(v.supplier_id&&!(await c.query("SELECT 1 FROM finance_suppliers WHERE owner=$1 AND id=$2",[owner,v.supplier_id])).rowCount)throw new Invalid("Fornecedor não encontrado.",400);
   for(let i=0;i<v.installments;i++){
    const id=v.id+":"+(i+1),due=monthlyDate(v.due,i);
    if(!day.safeParse(due).success)throw new Invalid("Vencimento fora do intervalo permitido.",400);
    const r=await c.query("INSERT INTO finance_entries(owner,id,direction,description,category,supplier_id,amount_cents,due,notes,series_id,installment,installments) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) ON CONFLICT DO NOTHING",[owner,id,v.direction,v.description,v.category,v.supplier_id,v.amount_cents,due,v.notes,v.id,i+1,v.installments]);
    if(!r.rowCount)throw new Invalid("Este lançamento já existe. Atualize a lista.");
    await audit(c,owner,id,"create");
   }
  }else{
   const old=(await c.query("SELECT "+columns+" FROM finance_entries WHERE owner=$1 AND id=$2 FOR UPDATE",[owner,v.id])).rows[0];
   if((await c.query("SELECT 1 FROM store_tenders WHERE owner=$1 AND finance_id=$2 UNION ALL SELECT 1 FROM suite_sales WHERE owner=$1 AND id::text||':1'=$2 UNION ALL SELECT 1 FROM suite_returns WHERE owner=$1 AND id::text||':1'=$2",[owner,v.id])).rowCount)throw new Invalid("Lançamento integrado ao Tribo Store. Registre devolução no módulo Loja.");
   if(!old||old.version!==v.version||old.cancelled)throw new Invalid("Lançamento indisponível ou alterado. Atualize a lista.");
   if(v.action==="reverse"){
    if(!old.settled_on)throw new Invalid("O lançamento não está liquidado.");
    await c.query("UPDATE finance_entries SET settled_on=NULL,method=NULL,version=version+1 WHERE owner=$1 AND id=$2",[owner,v.id]);
   }else{
    if(old.settled_on)throw new Invalid("Estorne a baixa antes de alterar este lançamento.");
    if(v.action==="edit"){
     if(old.direction!==v.direction)throw new Invalid("O tipo do lançamento não pode ser alterado.",400);
     if(v.supplier_id&&!(await c.query("SELECT 1 FROM finance_suppliers WHERE owner=$1 AND id=$2",[owner,v.supplier_id])).rowCount)throw new Invalid("Fornecedor não encontrado.",400);
     await c.query("UPDATE finance_entries SET description=$3,category=$4,supplier_id=$5,amount_cents=$6,due=$7,notes=$8,version=version+1 WHERE owner=$1 AND id=$2",[owner,v.id,v.description,v.category,v.supplier_id,v.amount_cents,v.due,v.notes]);
    }else if(v.action==="settle"){
     if(v.date>today())throw new Invalid("Informe uma data de pagamento ou recebimento não futura.",400);
     await c.query("UPDATE finance_entries SET settled_on=$3,method=$4,version=version+1 WHERE owner=$1 AND id=$2",[owner,v.id,v.date,v.method]);
    }else if(v.action==="cancel"){
     await c.query("UPDATE finance_entries SET cancelled=true,version=version+1 WHERE owner=$1 AND id=$2",[owner,v.id]);
    }
   }
   await audit(c,owner,v.id,v.action);
  }
  await c.query("COMMIT");return respond({ok:true});
 }catch(err){
  await c.query("ROLLBACK");
  if(err instanceof Invalid)return respond({error:err.message},err.status);
  console.error("Falha ao gravar financeiro",(err as {code?:string}).code);return respond({error:"Não foi possível salvar o lançamento."},500);
 }finally{c.release()}
}
