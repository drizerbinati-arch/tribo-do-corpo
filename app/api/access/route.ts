import {randomBytes,randomUUID} from "node:crypto";
import {database} from "@/db/portable";
import {currentUser,sameOrigin,hashToken,verifyPassword,attemptDelay} from "@/lib/portable-auth";
import {activeSession,lockAcademy,memberStudent} from "@/lib/academy-account";
import {accessAction} from "@/lib/tribo-access";
import {accessPolicy,issueAccess,consumeAccess,recordAccess} from "@/lib/tribo-access-server";
import {today} from "@/lib/gym";
export const runtime="nodejs";
const json=(v:unknown,status=200)=>Response.json(v,{status,headers:{"Cache-Control":"private, no-store","Referrer-Policy":"no-referrer"}});
class Fault extends Error{constructor(message:string,readonly status=409){super(message)}}
const visitCols='v.id::text,v.student_id AS "studentId",e.payload::jsonb->>\'name\' AS "studentName",v.entered_at AS "enteredAt",v.exited_at AS "exitedAt"';
export async function GET(req:Request){
 const u=await currentUser(req);if(!u)return json({error:"Entre para continuar."},401);if(u.role==="teacher")return json({error:"Acesso restrito."},403);
 try{
  const db=database(),sid=u.role==="student"?await memberStudent(db,u):null;if(u.role==="student"&&!sid)return json({error:"Aluno não encontrado."},404);
  if(sid){
   const visits=(await db.query(`SELECT ${visitCols} FROM access_visits v JOIN gym_entries e ON e.owner=v.owner AND e.id=v.student_id WHERE v.owner=$1 AND v.student_id=$2 ORDER BY entered_at DESC LIMIT 30`,[u.owner,sid])).rows;
   return json({visits,inside:visits.some(v=>!v.exitedAt)});
  }
  const [inside,events,students,devices,policy,summary]=await Promise.all([
   db.query(`SELECT ${visitCols} FROM access_visits v JOIN gym_entries e ON e.owner=v.owner AND e.id=v.student_id WHERE v.owner=$1 AND v.exited_at IS NULL ORDER BY entered_at`,[u.owner]),
   db.query(`SELECT a.id::text,e.payload::jsonb->>'name' AS "studentName",a.direction,a.source,a.allowed,a.reason,a.at FROM access_events a LEFT JOIN gym_entries e ON e.owner=a.owner AND e.id=a.student_id WHERE a.owner=$1 ORDER BY a.at DESC LIMIT 150`,[u.owner]),
   db.query("SELECT id,payload::jsonb->>'name' AS name FROM gym_entries WHERE owner=$1 AND payload::jsonb->>'kind'='student' AND COALESCE(payload::jsonb->>'demo','false')='false' ORDER BY name",[u.owner]),
   db.query('SELECT id::text,label,direction,enabled,last_seen_at AS "lastSeenAt",last_heartbeat_at AS "lastHeartbeatAt" FROM access_devices WHERE owner=$1 ORDER BY created_at DESC',[u.owner]),
   accessPolicy(db,u.owner),
   db.query("SELECT count(*) FILTER(WHERE allowed AND direction='entry')::int AS entries,count(*) FILTER(WHERE allowed AND direction='exit')::int AS exits,count(*) FILTER(WHERE NOT allowed)::int AS denied FROM access_events WHERE owner=$1 AND (at AT TIME ZONE 'America/Sao_Paulo')::date=$2::date",[u.owner,today()])
  ]);
  return json({inside:inside.rows,events:events.rows,students:students.rows,devices:u.isOwner?devices.rows:[],policy,canConfigure:u.isOwner,summary:summary.rows[0],day:today()});
 }catch{return json({error:"Não foi possível consultar os acessos."},500)}
}
export async function POST(req:Request){
 if(!sameOrigin(req))return json({error:"Origem inválida."},403);
 const u=await currentUser(req);if(!u)return json({error:"Entre para continuar."},401);
 let raw:unknown;try{raw=await req.json()}catch{return json({error:"Dados inválidos."},400)}
 const p=accessAction.safeParse(raw);if(!p.success)return json({error:"Revise os dados ou leia um QR temporário válido."},400);
 const v=p.data;if(v.action==="token"?u.role!=="student":u.role!=="admin")return json({error:"Acesso restrito."},403);
 if(v.action==="deviceCreate"){
  if(!u.isOwner)return json({error:"Somente o administrador principal cadastra leitores."},403);
  const delay=await attemptDelay("access-device:"+u.id);if(delay)return json({error:"Aguarde alguns minutos antes de tentar novamente."},429);
 }
 const c=await database().connect(),owner=u.owner;
 try{
  await c.query("BEGIN");await lockAcademy(c,owner);
  if(!await activeSession(c,req,u))throw new Fault("Sessão expirada.",401);
  let result:unknown={ok:true};
  if(v.action==="token"){
   result=await issueAccess(c,req,u);if(!result)throw new Fault("Aluno não encontrado.",404);
  }else if(v.action==="scan"||v.action==="manual"){
   const sid=v.action==="scan"?await consumeAccess(c,owner,v.code):v.studentId;
   result=await recordAccess(c,{owner,studentId:sid,direction:v.direction,source:v.action==="scan"?"qr":"manual",actorId:u.id,detail:v.action==="manual"?v.reason:undefined});
  }else{
   if(!u.isOwner)throw new Fault("Somente o administrador principal configura o acesso.",403);
   if(v.action==="settings"){
    const old=await accessPolicy(c,owner);if(old.version!==v.version)throw new Fault("Política alterada. Atualize a tela.");
    await c.query("INSERT INTO access_settings(owner,block_overdue,grace_days,updated_by) VALUES($1,$2,$3,$4) ON CONFLICT(owner) DO UPDATE SET block_overdue=excluded.block_overdue,grace_days=excluded.grace_days,updated_by=excluded.updated_by,updated_at=now(),version=access_settings.version+1",[owner,v.blockOverdue,v.graceDays,u.id]);
   }else if(v.action==="deviceCreate"){
    const account=(await c.query<{password_hash:string}>("SELECT password_hash FROM auth_users WHERE id=$1",[u.id])).rows[0];
    if(!account||!verifyPassword(v.currentPassword,account.password_hash))throw new Fault("Senha atual incorreta.",400);
    await c.query("DELETE FROM auth_attempts WHERE subject=$1",["access-device:"+u.id]);
    const count=await c.query<{n:number}>("SELECT count(*)::int n FROM access_devices WHERE owner=$1 AND enabled",[owner]);if(count.rows[0].n>=30)throw new Fault("Limite de 30 leitores ativos.");
    const token="TD1-"+randomBytes(32).toString("hex"),id=randomUUID();
    await c.query("INSERT INTO access_devices(owner,id,label,direction,token_hash) VALUES($1,$2,$3,$4,$5)",[owner,id,v.label,v.direction,hashToken(token)]);
    result={ok:true,id,token};
   }else if(v.action==="deviceRevoke"){
    if(!(await c.query("UPDATE access_devices SET enabled=false WHERE owner=$1 AND id=$2 AND enabled",[owner,v.id])).rowCount)throw new Fault("Leitor já revogado ou não encontrado.");
   }
  }
  await c.query("COMMIT");return json(result);
 }catch(e){await c.query("ROLLBACK");return e instanceof Fault?json({error:e.message},e.status):json({error:"Não foi possível registrar o acesso."},500)}finally{c.release()}
}
