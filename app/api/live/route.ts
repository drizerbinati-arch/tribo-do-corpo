import {machineSetting,controls,validSetting,type Specs} from "@/lib/gym";
import {cleanLine,joinLine,leaveLine,lines} from "@/lib/line-server";
import {randomUUID} from "node:crypto";
import {z} from "zod";
import {database} from "@/db/portable";
import {currentUser,sameOrigin,type User} from "@/lib/portable-auth";
import {activeSession,lockAcademy,memberStudent,type Q} from "@/lib/academy-account";
import {answer,Reject} from "@/lib/studio-server";
import type {Ticket} from "@/lib/live";

const machine=z.string().min(1).max(160),setting=z.string().trim().max(32);
const schema=z.union([
 z.object({action:z.literal("fit"),machine,settings:z.object({seat:setting,backrest:setting,height:setting,positions:z.array(machineSetting).max(controls.length).optional()}).strict()}).strict(),
 z.object({action:z.enum(["help","share","watch","join"]),machine}).strict(),
 z.object({action:z.literal("leave"),ticket:z.string().regex(/^\d{1,19}$/)}).strict(),
 z.object({action:z.enum(["take","done","accept","decline","dismiss"]),id:z.string().uuid()}).strict()
]);
function fail(err:unknown){
 return err instanceof Reject?answer({error:err.message},err.status):answer({error:"Não foi possível atualizar o Tribo Live."},500);
}
async function studentOf(db:Q,u:User){
 if(u.role==="admin"||u.role==="teacher")return null;
 if(u.role!=="student")throw new Reject("Acesso restrito.",403);
 const id=await memberStudent(db,u);
 if(!id)throw new Reject("Conta sem vínculo ativo.",403);
 return id;
}
export async function GET(req:Request){
 try{
  const user=await currentUser(req);if(!user)return answer({error:"Entre novamente."},401);
  const db=database(),o=user.owner,s=await studentOf(db,user);
  // Os alunos nunca recebem identificadores ou nomes dos demais usuários.
  const rows=await db.query(`SELECT t.id,t.kind,t.machine,t.created,t.state,t.student,t.actor,
   u.ended, m.payload::jsonb->>'name' AS name,m.payload::jsonb->>'area' AS area,m.payload::jsonb->>'icon' AS icon,
   m.payload::jsonb->>'status' AS status, p.payload::jsonb->>'name' AS person,
   EXISTS(SELECT 1 FROM equipment_use e WHERE e.owner=t.owner AND e.machine_id=t.machine AND e.ended IS NULL) AS busy
   FROM live_request t JOIN equipment_use u ON u.owner=t.owner AND u.id=t.usage_id
   JOIN gym_entries m ON m.owner=t.owner AND m.id=t.machine
   JOIN gym_entries p ON p.owner=t.owner AND p.id=t.student
   WHERE t.owner=$1 AND t.expires>now() AND
   ${s?"(t.student=$2 OR (u.student_id=$2 AND u.ended IS NULL AND t.kind='share' AND t.state IN ('pending','accepted')))":
   "t.kind='help' AND u.ended IS NULL AND t.state IN ('pending','taken')"}
   ORDER BY t.created`,s?[o,s]:[o]);
  const requests:Ticket[]=rows.rows.map(r=>({
   id:r.id,name:r.name,area:r.area,icon:r.icon||undefined,machine:r.machine,created:r.created,kind:r.kind,
   state:r.kind==="help"?(r.ended===null?r.state:"done"):r.status!=="Disponível"?"blocked":r.ended===null?r.state:r.busy?"ended":"free",
   ...(!s?{student:r.person,mine:r.actor===user.id}:{incoming:r.student!==s})
  }));
  const fits=s?(await db.query("SELECT machine,seat,backrest,height,positions FROM live_fit WHERE owner=$1 AND student=$2",[o,s])).rows:[];
  return answer({requests,fits,lines:await lines(db,o,s)});
 }catch(e){return fail(e)}
}
export async function POST(req:Request){
 if(!sameOrigin(req))return answer({error:"Origem inválida."},403);
 const u=await currentUser(req);if(!u)return answer({error:"Entre novamente."},401);
 if(Number(req.headers.get("content-length"))>4096)return answer({error:"Pedido grande demais."},413);
 const p=schema.safeParse(await req.json().catch(()=>null));
 if(!p.success)return answer({error:"Confira os campos do pedido."},422);
 const b=p.data,o=u.owner,c=await database().connect();
 try{
  await c.query("BEGIN");await lockAcademy(c,o);
  if(!await activeSession(c,req,u))throw new Reject("Sessão expirada.",401);
  const s=await studentOf(c,u);
  await c.query("DELETE FROM live_request WHERE owner=$1 AND expires<=now()",[o]);
  if(b.action==="leave"){
   if(!s)throw new Reject("Acesso restrito.",403);
   await cleanLine(c,o);
   if(!await leaveLine(c,o,s,b.ticket))throw new Reject("Esta fila já foi atualizada.");
  }else if("machine" in b){
   if(!s)throw new Reject("Somente o aluno pode enviar pedidos.",403);
   const m=(await c.query("SELECT payload::jsonb->>'status' AS status,payload::jsonb->'specs' AS specs FROM gym_entries WHERE owner=$1 AND id=$2 AND payload::jsonb->>'kind'='machine' FOR SHARE",[o,b.machine])).rows[0];
   if(!m)throw new Reject("Aparelho não encontrado.",404);
   if(b.action==="fit"){
    const {seat,backrest,height,positions}=b.settings;
    if(positions&&(positions.some(x=>!validSetting(x,m.specs as Specs|undefined))||new Set(positions.map(x=>x.part)).size!==positions.length))
     throw new Reject("Confira as posições e os limites atuais do aparelho.",422);
    // Preserve posições salvas por uma tela nova se uma versão antiga editar as anotações.
    const existing=positions??(await c.query("SELECT positions FROM live_fit WHERE owner=$1 AND student=$2 AND machine=$3 FOR UPDATE",[o,s,b.machine])).rows[0]?.positions??[];
    if(!seat&&!height&&!backrest&&!existing.length)await c.query("DELETE FROM live_fit WHERE owner=$1 AND student=$2 AND machine=$3",[o,s,b.machine]);
    else await c.query(`INSERT INTO live_fit(owner,student,machine,seat,backrest,height,positions) VALUES($1,$2,$3,$4,$5,$6,$7::jsonb)
     ON CONFLICT(owner,student,machine) DO UPDATE SET seat=excluded.seat,backrest=excluded.backrest,height=excluded.height,positions=excluded.positions`,[o,s,b.machine,seat,backrest,height,JSON.stringify(existing)]);
   }else{
    const usage=(await c.query("SELECT id,student_id FROM equipment_use WHERE owner=$1 AND machine_id=$2 AND ended IS NULL FOR UPDATE",[o,b.machine])).rows[0];
    if(!usage)throw new Reject("O uso já terminou. Atualize a ficha.");
    if((b.action==="help")!==(usage.student_id===s))throw new Reject("Ação indisponível para este uso.",403);
    if(b.action!=="help"){
     const plan=(await c.query(`SELECT sub.payload::jsonb->>'status' AS state,offer.payload::jsonb->>'equipment' AS access
      FROM club_records sub LEFT JOIN club_records offer ON offer.owner=sub.owner AND offer.id=sub.payload::jsonb->>'offerId'
      WHERE sub.owner=$1 AND sub.payload::jsonb->>'kind'='subscription' AND sub.payload::jsonb->>'studentId'=$2`,[o,s])).rows[0];
     if(plan?.state==="Pausado"||plan?.access==="false")throw new Reject("Aparelhos conectados indisponíveis neste plano.",403);
    }
    if(b.action!=="help"&&m.status!=="Disponível")throw new Reject("Aparelho indisponível.");
    if(b.action==="join"){
     await cleanLine(c,o);
     if(!await joinLine(c,o,s,b.machine))throw new Reject("Você já está em uma fila. Saia dela antes de entrar em outra.");
    }else{
     const existing=(await c.query("SELECT kind,state,usage_id FROM live_request WHERE owner=$1 AND student=$2 AND machine=$3",[o,s,b.machine])).rows[0];
     if(existing?.usage_id===usage.id&&existing.state!=="done"&&!(existing.kind==="watch"&&b.action==="share"))throw new Reject("Já existe um pedido para este aparelho.");
     const count=await c.query("SELECT id FROM live_request WHERE owner=$1 AND student=$2 AND kind<>'help'",[o,s]);
     if(!existing&&b.action!=="help"&&count.rows.length>=4)throw new Reject("Encerre um dos quatro avisos ativos.");
     await c.query(`INSERT INTO live_request(owner,id,student,machine,usage_id,kind,expires)
      VALUES($1,$2,$3,$4,$5,$6,now()+interval '30 minutes')
      ON CONFLICT(owner,student,machine) DO UPDATE SET id=excluded.id,usage_id=excluded.usage_id,kind=excluded.kind,
      state='pending',created=now(),actor=NULL,expires=excluded.expires`,[o,randomUUID(),s,b.machine,usage.id,b.action]);
    }
   }
  }else{
   const t=(await c.query(`SELECT t.*,e.student_id AS occupant,e.ended FROM live_request t
    JOIN equipment_use e ON e.owner=t.owner AND e.id=t.usage_id WHERE t.owner=$1 AND t.id=$2 FOR UPDATE OF t,e`,[o,b.id])).rows[0];
   if(!t)throw new Reject("O pedido já foi encerrado.",404);
   if(b.action==="dismiss"){
    if(t.student!==s)throw new Reject("Acesso restrito.",403);
    await c.query("DELETE FROM live_request WHERE owner=$1 AND id=$2",[o,b.id]);
   }else{
    if(t.ended!==null)throw new Reject("O uso já terminou.");
    let state:string;
    if(b.action==="take"||b.action==="done"){
     if(s||t.kind!=="help")throw new Reject("Acesso restrito.",403);
     if(b.action==="take"?t.state!=="pending":t.state!=="taken"||(t.actor!==u.id&&u.role!=="admin"))throw new Reject("Chamado atualizado por outro profissional.");
     state=b.action==="take"?"taken":"done";
    }else{
     if(s!==t.occupant||t.kind!=="share"||t.state!=="pending")throw new Reject("Solicitação indisponível.",403);
     state=b.action==="accept"?"accepted":"declined";
     if(state==="accepted"&&(await c.query("SELECT id FROM live_request WHERE owner=$1 AND usage_id=$2 AND state='accepted'",[o,t.usage_id])).rows.length)throw new Reject("Você já combinou um revezamento.");
    }
    await c.query("UPDATE live_request SET state=$3,actor=$4 WHERE owner=$1 AND id=$2",[o,b.id,state,u.id]);
   }
  }
  await c.query("COMMIT");return answer({ok:true});
 }catch(e){await c.query("ROLLBACK");return fail(e)}finally{c.release()}
}
