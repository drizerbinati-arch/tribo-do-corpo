import {z} from "zod";
import {database} from "@/db/portable";
import type {PoolClient} from "pg";
import {currentUser,sameOrigin,newId,type User} from "@/lib/portable-auth";
import {lockLinks} from "@/lib/teacher-links";
import {today,shift} from "@/lib/gym";
import {appointmentKinds,isOpen,academyClock,futureSlot,reachedSlot,type Appointment,type Professional,type DueAssessment} from "@/lib/appointments";

const json=(v:unknown,status=200)=>Response.json(v,{status,headers:{"Cache-Control":"private, no-store"}});
const id=z.string().min(1).max(160);
const day=z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(d=>!Number.isNaN(Date.parse(d))&&new Date(d).toISOString().slice(0,10)===d);
const fields=z.object({
 studentId:id,professionalId:id,day,start:z.number().int().min(0).max(1425).multipleOf(5),
 duration:z.number().int().min(15).max(180).multipleOf(5),kind:z.enum(appointmentKinds),notes:z.string().trim().max(1000)
});
const version=z.number().int().min(1).max(2147483646);
const schema=z.discriminatedUnion("action",[
 fields.extend({action:z.literal("create")}),
 fields.extend({action:z.literal("edit"),id,version}),
 z.object({action:z.literal("status"),id,version,status:z.enum(["confirmed","completed","missed","cancelled"])})
]);
const staffSelect=`SELECT u.id,COALESCE(NULLIF(u.display_name,''),CASE WHEN u.role='teacher' THEN 'Professor' ELSE 'Administrador' END) AS name,u.role,
 (u.id=$1 OR COALESCE(s.enabled AND s.activated_at IS NOT NULL,false)) AS active
 FROM auth_users u LEFT JOIN staff_accounts s ON s.user_id=u.id WHERE (u.id=$1 OR s.owner=$1) AND u.role IN ('admin','teacher')`;
const appointmentSelect=`SELECT a.id,a.student_id AS "studentId",e.payload::jsonb->>'name' AS "studentName",a.professional_id AS "professionalId",
 COALESCE(NULLIF(u.display_name,''),CASE WHEN u.role='teacher' THEN 'Professor' ELSE 'Administrador' END) AS "professionalName",
 a.day::text AS day,a.start_min AS start,a.end_min AS "end",a.kind,a.status,a.notes,a.version
 FROM gym_appointments a JOIN gym_entries e ON e.owner=a.owner AND e.id=a.student_id JOIN auth_users u ON u.id=a.professional_id`;
async function memberStudent(u:User,c?:PoolClient){
 const r=await (c||database()).query<{student_id:string}>("SELECT m.student_id FROM club_members m JOIN gym_entries e ON e.owner=m.owner AND e.id=m.student_id WHERE m.email=$1 AND m.owner=$2 AND m.enabled=1 AND e.payload::jsonb->>'kind'='student' AND COALESCE(e.payload::jsonb->>'demo','false')='false'",[u.email,u.owner]);
 return r.rows[0]?.student_id;
}
export async function GET(req:Request){
 const u=await currentUser(req);if(!u)return json({error:"Sessão expirada."},401);
 const url=new URL(req.url),db=database(),portal=u.role==="student"||url.searchParams.get("portal")==="1";
 if(portal){
  if(u.role==="teacher")return json({error:"Acesso não autorizado."},403);
  const studentId=u.role==="student"?await memberStudent(u):url.searchParams.get("student");
  if(!studentId)return json({error:"Aluno não encontrado."},404);
  const verified=await db.query("SELECT 1 FROM gym_entries WHERE owner=$1 AND id=$2 AND payload::jsonb->>'kind'='student' AND COALESCE(payload::jsonb->>'demo','false')='false'",[u.owner,studentId]);
  if(!verified.rowCount)return json({error:"Aluno não encontrado."},404);
  const r=await db.query<Appointment>(appointmentSelect+" WHERE a.owner=$1 AND a.student_id=$2 AND (a.day >= $3::date OR a.status IN ('scheduled','confirmed')) ORDER BY a.day,a.start_min,a.id",[u.owner,studentId,shift(today(),-30)]);
  // No private notes or other students' bookings are returned to the portal.
  return json({appointments:r.rows.map(({notes:_,...a})=>a),preview:u.role==="admin"});
 }
 const history=url.searchParams.get("history");
 if(history){
  if(!id.safeParse(history).success)return json({error:"Agendamento inválido."},400);
  const found=await db.query("SELECT 1 FROM gym_appointments WHERE owner=$1 AND id=$2",[u.owner,history]);
  if(!found.rowCount)return json({error:"Agendamento não encontrado."},404);
  const events=await db.query(`SELECT h.action,COALESCE(NULLIF(a.display_name,''),CASE WHEN a.role='student' THEN 'Aluno' WHEN a.role='teacher' THEN 'Professor' ELSE 'Administrador' END) AS actor,h.day::text AS day,h.start_min AS start,h.end_min AS "end",COALESCE(NULLIF(p.display_name,''),CASE WHEN p.role='teacher' THEN 'Professor' ELSE 'Administrador' END) AS "professionalName",h.status,h.at
    FROM gym_appointment_events h JOIN auth_users a ON a.id=h.actor_id JOIN auth_users p ON p.id=h.professional_id WHERE h.owner=$1 AND h.appointment_id=$2 ORDER BY h.event_id DESC`,[u.owner,history]);
  return json({events:events.rows});
 }
 const from=day.safeParse(url.searchParams.get("from")||today()),to=day.safeParse(url.searchParams.get("to")||shift(today(),6));
 if(!from.success||!to.success||to.data<from.data||to.data>shift(from.data,30))return json({error:"Escolha um período de até 31 dias."},400);
 const [appointments,people,due]=await Promise.all([
  db.query<Appointment>(appointmentSelect+" WHERE a.owner=$1 AND a.day BETWEEN $2::date AND $3::date ORDER BY a.day,a.start_min,a.id",[u.owner,from.data,to.data]),
  db.query<Professional>(staffSelect+" ORDER BY name,u.id",[u.owner]),
  db.query<DueAssessment>(`WITH latest AS (
    SELECT DISTINCT ON (payload::jsonb->>'studentId') payload::jsonb AS p FROM gym_entries
    WHERE owner=$1 AND payload::jsonb->>'kind'='assessment' ORDER BY payload::jsonb->>'studentId',payload::jsonb->>'date' DESC,id DESC
   ) SELECT st.id AS "studentId",st.payload::jsonb->>'name' AS "studentName",l.p->>'date' AS date,l.p->>'nextDate' AS "nextDate"
   FROM latest l JOIN gym_entries st ON st.owner=$1 AND st.id=l.p->>'studentId' AND st.payload::jsonb->>'kind'='student'
   WHERE COALESCE(st.payload::jsonb->>'demo','false')='false' AND NULLIF(l.p->>'nextDate','') IS NOT NULL AND l.p->>'nextDate'<=$2
   AND NOT EXISTS(SELECT 1 FROM gym_appointments a WHERE a.owner=$1 AND a.student_id=st.id AND a.kind IN ('assessment','reassessment') AND a.status IN ('scheduled','confirmed') AND (a.day>$3::date OR a.day=$3::date AND a.end_min>$4))
   ORDER BY l.p->>'nextDate',st.id LIMIT 101`,[u.owner,shift(today(),14),today(),academyClock().minute])
 ]);
 return json({appointments:appointments.rows,professionals:people.rows,due:due.rows.slice(0,100),dueMore:due.rows.length>100});
}
class AgendaError extends Error{constructor(message:string,readonly status=400){super(message)}}
async function activeAccount(c:PoolClient,u:User){
 if(u.role==="student")return !!await memberStudent(u,c);
 const r=await c.query("SELECT 1 FROM auth_users a LEFT JOIN staff_accounts s ON s.user_id=a.id WHERE a.id=$1 AND a.role=$2 AND (a.id=$3 AND a.role='admin' OR s.owner=$3 AND s.enabled AND s.activated_at IS NOT NULL)",[u.id,u.role,u.owner]);
 return !!r.rowCount;
}
async function appendEvent(c:PoolClient,u:User,appointmentId:string,action:string){
 await c.query(`INSERT INTO gym_appointment_events(owner,appointment_id,actor_id,action,day,start_min,end_min,professional_id,status)
 SELECT owner,id,$3,$4,day,start_min,end_min,professional_id,status FROM gym_appointments WHERE owner=$1 AND id=$2`,[u.owner,appointmentId,u.id,action]);
}
async function validateSlot(c:PoolClient,u:User,v:z.infer<typeof fields>,exclude:string|null){
 if(!futureSlot(v.day,v.start)||v.day>shift(today(),365)||v.start+v.duration>1440)throw new AgendaError("Escolha um horário futuro, dentro dos próximos 365 dias e no mesmo dia.");
 const st=await c.query("SELECT 1 FROM gym_entries WHERE owner=$1 AND id=$2 AND payload::jsonb->>'kind'='student' AND COALESCE(payload::jsonb->>'demo','false')='false'",[u.owner,v.studentId]);
 if(!st.rowCount)throw new AgendaError("Selecione um aluno real desta academia.");
 if(u.role==="teacher"&&v.professionalId!==u.id)throw new AgendaError("O professor só pode reservar horários em sua própria agenda.",403);
 const prof=await c.query<Professional>(staffSelect+" AND u.id=$2",[u.owner,v.professionalId]);
 if(!prof.rows[0]?.active)throw new AgendaError("Selecione um profissional ativo desta academia.");
 // Owner row is locked for the entire transaction; prevents races from both directions.
 const conflict=await c.query<{professional_id:string;student_id:string}>(`SELECT professional_id,student_id FROM gym_appointments WHERE owner=$1 AND day=$2::date
   AND status IN ('scheduled','confirmed') AND start_min<$4 AND end_min>$3
   AND (professional_id=$5 OR student_id=$6) AND ($7::text IS NULL OR id<>$7) LIMIT 1`,
   [u.owner,v.day,v.start,v.start+v.duration,v.professionalId,v.studentId,exclude]);
 if(conflict.rows[0])throw new AgendaError(conflict.rows[0].professional_id===v.professionalId?"O profissional já tem atendimento neste horário.":"O aluno já tem atendimento neste horário.",409);
}
export async function POST(req:Request){
 if(!sameOrigin(req))return json({error:"Origem inválida."},403);
 const u=await currentUser(req);if(!u)return json({error:"Sessão expirada."},401);
 let raw:unknown;try{raw=await req.json()}catch{return json({error:"Dados inválidos."},400)}
 const p=schema.safeParse(raw);if(!p.success)return json({error:"Confira os dados do agendamento."},400);
 const v=p.data;if(u.role==="student"&&v.action!=="status")return json({error:"Somente a equipe pode agendar ou remarcar."},403);
 const c=await database().connect();try{
  await c.query("BEGIN");await lockLinks(c,u.owner);
  if(!await activeAccount(c,u))throw new AgendaError("Acesso não autorizado.",403);
  if(v.action==="create"){
   await validateSlot(c,u,v,null);const apptId=newId();
   await c.query(`INSERT INTO gym_appointments(owner,id,student_id,professional_id,day,start_min,end_min,kind,notes,created_by,updated_by)
   VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$10)`,[u.owner,apptId,v.studentId,v.professionalId,v.day,v.start,v.start+v.duration,v.kind,v.notes,u.id]);
   await appendEvent(c,u,apptId,"create");await c.query("COMMIT");return json({ok:true,id:apptId});
  }
  const old=(await c.query<Appointment>(appointmentSelect+" WHERE a.owner=$1 AND a.id=$2 FOR UPDATE OF a",[u.owner,v.id])).rows[0];
  if(!old)throw new AgendaError("Agendamento não encontrado.",404);
  if(u.role==="student"&&(await memberStudent(u,c))!==old.studentId)throw new AgendaError("Agendamento não encontrado.",404);
  if(u.role==="teacher"&&old.professionalId!==u.id)throw new AgendaError("Somente o responsável ou a administração pode alterar este atendimento.",403);
  if(old.version!==v.version)throw new AgendaError("O agendamento foi atualizado. Recarregue e tente novamente.",409);
  if(!isOpen(old.status))throw new AgendaError("Este atendimento já foi encerrado. Crie um novo agendamento se necessário.",409);
  let event:string;
  if(v.action==="edit"){
   if(!futureSlot(old.day,old.start))throw new AgendaError("Não é possível remarcar um atendimento que já iniciou. Registre a situação e crie outro horário.",409);
   await validateSlot(c,u,v,v.id);
   const changed=old.studentId!==v.studentId||old.professionalId!==v.professionalId||old.day!==v.day||old.start!==v.start||old.end!==v.start+v.duration||old.kind!==v.kind;
   await c.query(`UPDATE gym_appointments SET student_id=$1,professional_id=$2,day=$3,start_min=$4,end_min=$5,kind=$6,notes=$7,status=$8,updated_by=$9,version=version+1,updated_at=now() WHERE owner=$10 AND id=$11`,
    [v.studentId,v.professionalId,v.day,v.start,v.start+v.duration,v.kind,v.notes,changed?"scheduled":old.status,u.id,u.owner,v.id]);event="edit";
  }else{
   const state=v.status;
   if(u.role==="student"&&!["confirmed","cancelled"].includes(state))throw new AgendaError("O aluno pode apenas confirmar ou cancelar.",403);
   if(state==="confirmed"&&(old.status!=="scheduled"||!futureSlot(old.day,old.start)))throw new AgendaError("Este atendimento não está disponível para confirmação.",409);
   if(state==="cancelled"&&u.role==="student"&&!futureSlot(old.day,old.start))throw new AgendaError("O horário já iniciou. Procure a recepção.",409);
   if(state==="completed"&&!reachedSlot(old.day,old.start))throw new AgendaError("Aguarde o horário agendado para registrar o atendimento.",409);
   if(state==="missed"&&!reachedSlot(old.day,old.end))throw new AgendaError("Registre a falta somente após o fim do horário.",409);
   await c.query("UPDATE gym_appointments SET status=$1,updated_by=$2,version=version+1,updated_at=now() WHERE owner=$3 AND id=$4",[state,u.id,u.owner,v.id]);
   event=({confirmed:"confirm",completed:"complete",missed:"miss",cancelled:"cancel"} as const)[state];
  }
  await appendEvent(c,u,v.id,event);await c.query("COMMIT");return json({ok:true});
 }catch(e){await c.query("ROLLBACK");if(e instanceof AgendaError)return json({error:e.message},e.status);console.error("Falha na agenda",(e as {code?:string}).code);return json({error:"Não foi possível salvar o atendimento."},500)}
 finally{c.release()}
}
