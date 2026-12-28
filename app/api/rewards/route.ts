import {database} from "@/db/portable";
import {currentUser,sameOrigin} from "@/lib/portable-auth";
import {today} from "@/lib/gym";
import {catalogSchema,rewardRulesSchema,canTransitionReward} from "@/lib/rewards";
import {lockRewards,rewardStudent,rewardMember,rewardBalance,rewardCatalog,syncRewards,rewardWallet,rewardDashboard,rewardRedemption} from "@/lib/rewards-server";
import {z} from "zod";
const json=(data:unknown,status=200)=>Response.json(data,{status,headers:{"Cache-Control":"private, no-store"}});
class RewardError extends Error{constructor(message:string,readonly status=400){super(message)}}
const id=z.string().min(1).max(160),uuid=z.string().uuid(),version=z.number().int().nonnegative();
const commands=z.discriminatedUnion("action",[
 z.object({action:z.literal("sync"),studentId:id.optional()}),
 z.object({action:z.literal("settings"),expectedVersion:version,active:z.boolean(),rules:rewardRulesSchema}),
 z.object({action:z.literal("catalog"),id:uuid,expectedVersion:version,item:catalogSchema}),
 z.object({action:z.literal("redeem"),rewardId:uuid,expectedVersion:version,requestId:uuid}),
 z.object({action:z.literal("transition"),redemptionId:uuid,expectedVersion:version,status:z.enum(["approved","delivered","cancelled"]),reason:z.string().trim().max(300).default("")}),
 z.object({action:z.literal("adjust"),studentId:id,requestId:uuid,amount:z.number().int().min(-100000).max(100000).refine(v=>v!==0),reason:z.string().trim().min(8).max(300)})
]);
export async function GET(req:Request){
 const u=await currentUser(req);if(!u)return json({error:"Sessão expirada."},401);
 if(u.role==="teacher")return json({error:"A gestão de recompensas é exclusiva da administração."},403);
 try{
   const url=new URL(req.url),query=url.searchParams;
   let sid=query.get("student")||"";
   if(u.role==="student"){
     const linked=await rewardMember(u.owner,u.email);
     if(!linked||sid&&linked!==sid)return json({error:"Acesso não autorizado."},403);
     sid=linked;
   }
   const offset=Number(query.get("offset")||0);
   if(!Number.isSafeInteger(offset)||offset<0||offset>1000000)return json({error:"Página inválida."},400);
   const rid=query.get("redemption");
   if(rid){
     if(!uuid.safeParse(rid).success)return json({error:"Resgate inválido."},400);
     const r=await rewardRedemption(u.owner,rid);
     if(!r||u.role==="student"&&r.studentId!==sid||!await rewardStudent(u.owner,r.studentId))return json({error:"Resgate não encontrado."},404);
     return json({redemption:r});
   }
   if(!sid){
     const status=z.enum(["requested","approved","delivered","cancelled"]).optional().safeParse(query.get("status")||undefined);
     if(!status.success)return json({error:"Situação inválida."},400);
     return json(await rewardDashboard(u.owner,offset,status.data));
   }
   if(!id.safeParse(sid).success)return json({error:"Aluno inválido."},400);
   const student=await rewardStudent(u.owner,sid);if(!student)return json({error:"Aluno não encontrado."},404);
   return json(await rewardWallet(u.owner,student,u.role==="admin",offset));
 }catch(e){console.error("[Rewards] consulta",(e as {code?:string}).code);return json({error:"Não foi possível consultar as recompensas."},500)}
}
export async function POST(req:Request){
 if(!sameOrigin(req))return json({error:"Origem inválida."},403);
 const u=await currentUser(req);if(!u)return json({error:"Sessão expirada."},401);
 if(u.role==="teacher")return json({error:"Acesso não autorizado."},403);
 let raw:unknown;try{raw=await req.json()}catch{return json({error:"Dados inválidos."},400)}
 const p=commands.safeParse(raw);if(!p.success)return json({error:"Confira os dados da operação."},400);
 const b=p.data,studentRole=u.role==="student";
 if(studentRole&&!["sync","redeem","transition"].includes(b.action)||!studentRole&&b.action==="redeem")return json({error:"Acesso não autorizado."},403);
 const c=await database().connect();
 try{
   await c.query("BEGIN");
   const cfg=await lockRewards(u.owner,c),day=today();
   let own:string|undefined;
   if(studentRole){
     own=await rewardMember(u.owner,u.email,c,true);
     if(!own||!await rewardStudent(u.owner,own,c,true))throw new RewardError("Aluno não vinculado.",403);
   }
   // Every writer acquires the same academy config row lock first, so balances and stock
   // cannot be consumed simultaneously by multiple devices or multiple students.
   let result:Record<string,unknown>={ok:true};
   if(b.action==="settings"){
     if(b.expectedVersion!==cfg.version)throw new RewardError("As regras foram alteradas. Atualize a tela.",409);
     await c.query("UPDATE rewards_config SET rules=$2,active=$3,start_day=CASE WHEN $3 THEN COALESCE(start_day,$4::date) ELSE start_day END,version=version+1,updated_at=now() WHERE owner=$1",[u.owner,JSON.stringify(b.rules),b.active,day]);
   }else if(b.action==="catalog"){
     const i=b.item;
     const old=(await c.query("SELECT title,description,category,cost,stock,active,version FROM rewards_catalog WHERE owner=$1 AND id=$2",[u.owner,b.id])).rows[0];
     if(b.expectedVersion===0){
       if(old){
         if(old.version!==1||Object.keys(i).some(k=>old[k]!==i[k as keyof typeof i]))throw new RewardError("Esta recompensa já foi criada. Atualize o catálogo.",409);
         result.replayed=true;
       }else await c.query("INSERT INTO rewards_catalog(owner,id,title,description,category,cost,stock,active) VALUES($1,$2,$3,$4,$5,$6,$7,$8)",[u.owner,b.id,i.title,i.description,i.category,i.cost,i.stock,i.active]);
       result.id=b.id;
     }else{
       if(!old)throw new RewardError("Recompensa não encontrada.",404);
       if(old.version!==b.expectedVersion)throw new RewardError("A recompensa mudou. Atualize antes de salvar.",409);
       if((old.stock===null)!==(i.stock===null)){
         const open=await c.query("SELECT 1 FROM rewards_redemptions WHERE owner=$1 AND reward_id=$2 AND status IN ('requested','approved') LIMIT 1",[u.owner,b.id]);
         if(open.rowCount)throw new RewardError("Resolva os resgates pendentes antes de mudar o tipo de estoque.",409);
       }
       await c.query("UPDATE rewards_catalog SET title=$3,description=$4,category=$5,cost=$6,stock=$7,active=$8,version=version+1,updated_at=now() WHERE owner=$1 AND id=$2",[u.owner,b.id,i.title,i.description,i.category,i.cost,i.stock,i.active]);
     }
   }else if(b.action==="sync"){
     const sid=studentRole?own:b.studentId;
     if(studentRole&&b.studentId&&b.studentId!==own)throw new RewardError("Acesso não autorizado.",403);
     if(sid&&!await rewardStudent(u.owner,sid,c,true))throw new RewardError("Aluno não encontrado.",404);
     result.credited=await syncRewards(u.owner,cfg,c,sid);
   }else if(b.action==="redeem"){
     const sid=own!;
     const previous=(await c.query("SELECT id::text,reward_id::text FROM rewards_redemptions WHERE owner=$1 AND student_id=$2 AND request_id=$3",[u.owner,sid,b.requestId])).rows[0];
     if(previous){
       if(previous.reward_id!==b.rewardId)throw new RewardError("Identificador de solicitação já utilizado.",409);
       result={ok:true,id:previous.id,replayed:true};
     }else{
       if(!cfg.active)throw new RewardError("Programa temporariamente indisponível.",409);
       const item=(await rewardCatalog(u.owner,false,c)).find(i=>i.id===b.rewardId);
       if(!item)throw new RewardError("Recompensa indisponível.",404);
       if(item.version!==b.expectedVersion)throw new RewardError("A recompensa mudou. Confira o valor e o estoque.",409);
       if(item.stock!==null&&item.stock<=0)throw new RewardError("Recompensa esgotada.",409);
       const open=await c.query("SELECT COUNT(*)::int count FROM rewards_redemptions WHERE owner=$1 AND student_id=$2 AND status IN ('requested','approved')",[u.owner,sid]);
       if(open.rows[0].count>=10)throw new RewardError("Finalize seus resgates pendentes antes de solicitar outros.",409);
       await syncRewards(u.owner,cfg,c,sid);
       if((await rewardBalance(u.owner,sid,c)).balance<item.cost)throw new RewardError("Saldo insuficiente de pontos.",422);
       const rid=crypto.randomUUID(),finite=item.stock!==null;
       if(finite)await c.query("UPDATE rewards_catalog SET stock=stock-1,version=version+1,updated_at=now() WHERE owner=$1 AND id=$2",[u.owner,item.id]);
       await c.query("INSERT INTO rewards_redemptions(owner,id,student_id,reward_id,request_id,title,cost,reserved_stock,status,requested_day,updated_day) VALUES($1,$2,$3,$4,$5,$6,$7,$8,'requested',$9,$9)",[u.owner,rid,sid,item.id,b.requestId,item.title,item.cost,finite,day]);
       await c.query("INSERT INTO rewards_ledger(owner,student_id,source_key,kind,amount,label,day,actor_id) VALUES($1,$2,$3,'redeem',$4,$5,$6,$7)",[u.owner,sid,"redeem:"+rid,-item.cost,"Resgate: "+item.title,day,u.id]);
       await c.query("INSERT INTO rewards_redemption_events(owner,redemption_id,version,status,actor_id,actor_name,day) VALUES($1,$2,1,'requested',$3,$4,$5)",[u.owner,rid,u.id,u.name,day]);
       result.id=rid;
     }
   }else if(b.action==="transition"){
     const r=(await c.query("SELECT id::text,student_id,reward_id,title,cost,reserved_stock,status,version FROM rewards_redemptions WHERE owner=$1 AND id=$2",[u.owner,b.redemptionId])).rows[0];
     if(!r||studentRole&&r.student_id!==own||!await rewardStudent(u.owner,r.student_id,c,true))throw new RewardError("Resgate não encontrado.",404);
     if(r.version!==b.expectedVersion)throw new RewardError("O resgate mudou. Atualize a tela.",409);
     if(!canTransitionReward(r.status,b.status,studentRole?"student":"admin"))throw new RewardError("Esta alteração não é permitida.",403);
     if(!studentRole&&b.status==="cancelled"&&b.reason.length<8)throw new RewardError("Informe o motivo do cancelamento (visível ao aluno).");
     if(b.status==="cancelled"){
       await c.query("INSERT INTO rewards_ledger(owner,student_id,source_key,kind,amount,label,day,actor_id) VALUES($1,$2,$3,'refund',$4,$5,$6,$7)",[u.owner,r.student_id,"refund:"+r.id,r.cost,"Devolução: "+r.title,day,u.id]);
       if(r.reserved_stock)await c.query("UPDATE rewards_catalog SET stock=stock+1,version=version+1,updated_at=now() WHERE owner=$1 AND id=$2",[u.owner,r.reward_id]);
     }
     const reason=studentRole?"Cancelado pelo aluno.":b.reason;
     await c.query("UPDATE rewards_redemptions SET status=$3,version=version+1,updated_day=$4,updated_at=now() WHERE owner=$1 AND id=$2",[u.owner,r.id,b.status,day]);
     await c.query("INSERT INTO rewards_redemption_events(owner,redemption_id,version,status,actor_id,actor_name,reason,day) VALUES($1,$2,$3,$4,$5,$6,$7,$8)",[u.owner,r.id,r.version+1,b.status,u.id,u.name,reason,day]);
   }else if(b.action==="adjust"){
     if(!cfg.startDay)throw new RewardError("Ative o programa antes de ajustar pontos.",409);
     if(!await rewardStudent(u.owner,b.studentId,c,true))throw new RewardError("Aluno não encontrado.",404);
     const key="adjust:"+b.requestId,previous=(await c.query("SELECT amount,label FROM rewards_ledger WHERE owner=$1 AND student_id=$2 AND source_key=$3",[u.owner,b.studentId,key])).rows[0];
     if(previous){
       if(previous.amount!==b.amount||previous.label!==b.reason)throw new RewardError("Identificador de ajuste já utilizado.",409);
       result.replayed=true;
     }else{
       await syncRewards(u.owner,cfg,c,b.studentId);
       if((await rewardBalance(u.owner,b.studentId,c)).balance+b.amount<0)throw new RewardError("O ajuste deixaria a carteira negativa.",422);
       await c.query("INSERT INTO rewards_ledger(owner,student_id,source_key,kind,amount,label,day,actor_id) VALUES($1,$2,$3,'adjustment',$4,$5,$6,$7)",[u.owner,b.studentId,key,b.amount,b.reason,day,u.id]);
     }
   }
   await c.query("COMMIT");return json(result);
 }catch(e){
   await c.query("ROLLBACK");
   if(e instanceof RewardError)return json({error:e.message},e.status);
   console.error("[Rewards] operação",(e as {code?:string}).code);return json({error:"Não foi possível concluir a operação. Atualize antes de tentar novamente."},500);
 }finally{c.release()}
}
