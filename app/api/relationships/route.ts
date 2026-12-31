import {audit} from "@/lib/smart-audit";
import {database} from "@/db/portable";
import {currentUser,sameOrigin,type User} from "@/lib/portable-auth";
import {lockLinks} from "@/lib/teacher-links";
import {today} from "@/lib/gym";
import {emptyContact,normalizePhone,validBirthday,validBirthDate,remindersFor,hasPermission,whatsappLink,eventKey,type ContactPreference,type ContactEvent,type RelationshipStudent} from "@/lib/relationships";
import {randomUUID} from "node:crypto";
import type {PoolClient} from "pg";
import {z} from "zod";
type Queryable=Pick<PoolClient,"query">;
const respond=(v:unknown,status=200)=>Response.json(v,{status,headers:{"Cache-Control":"private, no-store","Referrer-Policy":"no-referrer"}});
const id=z.string().min(1).max(160),purpose=z.enum(["birthday","renewal"]),date=z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(x=>!Number.isNaN(Date.parse(x))&&new Date(x).toISOString().slice(0,10)===x);
const schema=z.discriminatedUnion("action",[
 z.object({action:z.literal("contact"),studentId:id.optional(),phone:z.string().max(48),birthYear:z.number().int().min(1900).max(9999).nullable().optional(),birthMonth:z.number().int().min(1).max(12).nullable(),birthDay:z.number().int().min(1).max(31).nullable(),birthdayAllowed:z.boolean(),renewalAllowed:z.boolean(),version:z.number().int().min(0)}),
 z.object({action:z.literal("prepare"),studentId:id,purpose,eventDay:date,message:z.string().trim().min(1).max(1500)}),
 z.object({action:z.literal("sent"),draftId:z.string().uuid()})
]);
const real="e.payload::jsonb->>'kind'='student' AND COALESCE(e.payload::jsonb->>'demo','false')='false'";
type StudentRow=Omit<RelationshipStudent,"contact">&{phone:string|null;birthYear:number|null;birthMonth:number|null;birthDay:number|null;birthdayConsentAt:string|null;renewalConsentAt:string|null;version:number|null;updatedAt:string|null};
async function listStudents(db:Queryable,owner:string,sid:string|null){
 const rows=(await db.query<StudentRow>(`SELECT e.id,e.payload::jsonb->>'name' AS name,COALESCE(e.payload::jsonb->>'unit','') AS unit,
 CASE WHEN sub.id IS NOT NULL THEN sub.payload::jsonb->>'due' ELSE e.payload::jsonb->'membership'->>'due' END AS due,
 COALESCE(CASE WHEN sub.id IS NOT NULL THEN sub.payload::jsonb->>'status' ELSE e.payload::jsonb->'membership'->>'status' END='Pausado',false) AS paused,
 c.phone,c.birth_year AS "birthYear",c.birth_month AS "birthMonth",c.birth_day AS "birthDay",c.birthday_consent_at AS "birthdayConsentAt",c.renewal_consent_at AS "renewalConsentAt",c.version,c.updated_at AS "updatedAt"
 FROM gym_entries e
 LEFT JOIN LATERAL (SELECT sc.id,sc.payload FROM club_records sc WHERE sc.owner=e.owner AND sc.payload::jsonb->>'kind'='subscription' AND sc.payload::jsonb->>'studentId'=e.id ORDER BY (sc.id='sub:'||e.id) DESC,sc.id LIMIT 1) sub ON true
 LEFT JOIN relationship_contacts c ON c.owner=e.owner AND c.student_id=e.id
 WHERE e.owner=$1 AND ${real} AND ($2::text IS NULL OR e.id=$2) ORDER BY name,e.id`,[owner,sid])).rows;
 return rows.map(({phone,birthYear,birthMonth,birthDay,birthdayConsentAt,renewalConsentAt,version,updatedAt,...s}):RelationshipStudent=>({...s,contact:version===null?{...emptyContact}:{phone:phone||"",birthYear,birthMonth,birthDay,birthdayConsentAt,renewalConsentAt,birthdayAllowed:!!birthdayConsentAt,renewalAllowed:!!renewalConsentAt,version,updatedAt}}))
}
async function member(db:Queryable,u:User,lock=false){
 return (await db.query<{student_id:string}>(`SELECT m.student_id FROM club_members m JOIN gym_entries e ON e.owner=m.owner AND e.id=m.student_id WHERE m.owner=$1 AND m.email=$2 AND m.enabled=1 AND ${real}`+(lock?" FOR SHARE OF m":""),[u.owner,u.email])).rows[0]?.student_id;
}
async function activeAdmin(db:Queryable,u:User){
 return !!(await db.query("SELECT 1 FROM auth_users a LEFT JOIN staff_accounts s ON s.user_id=a.id WHERE a.id=$1 AND a.role='admin' AND ((a.id=$2 AND s.user_id IS NULL) OR (s.owner=$2 AND s.enabled AND s.activated_at IS NOT NULL))",[u.id,u.owner])).rowCount;
}
async function history(db:Queryable,owner:string,keys:{studentId:string;purpose:string;eventDay:string}[]){
 // Keep the latest historical records plus all current reminder statuses irrespective of history length.
 return (await db.query<ContactEvent>(`WITH recent AS (SELECT draft_id FROM relationship_messages WHERE owner=$1 ORDER BY prepared_at DESC LIMIT 100),
 active AS (SELECT * FROM jsonb_to_recordset($2::jsonb) AS k("studentId" text,purpose text,"eventDay" text))
 SELECT m.student_id AS "studentId",e.payload::jsonb->>'name' AS "studentName",m.purpose,m.event_day::text AS "eventDay",m.draft_id AS "draftId",m.prepared_at AS "preparedAt",
 COALESCE(NULLIF(a.display_name,''),'Administrador') AS "preparedBy",m.sent_at AS "sentAt",CASE WHEN m.sent_at IS NULL THEN NULL ELSE COALESCE(NULLIF(b.display_name,''),'Administrador') END AS "sentBy"
 FROM relationship_messages m JOIN gym_entries e ON e.owner=m.owner AND e.id=m.student_id AND ${real}
 JOIN auth_users a ON a.id=m.prepared_by LEFT JOIN auth_users b ON b.id=m.sent_by
 WHERE m.owner=$1 AND (m.draft_id IN(SELECT draft_id FROM recent) OR EXISTS(SELECT 1 FROM active k WHERE k."studentId"=m.student_id AND k.purpose=m.purpose AND k."eventDay"=m.event_day::text))
 ORDER BY m.prepared_at DESC,m.draft_id`,[owner,JSON.stringify(keys)])).rows;
}
class RelError extends Error{constructor(message:string,readonly status=400){super(message)}}
export async function GET(req:Request){
 const u=await currentUser(req);if(!u)return respond({error:"Sessão expirada."},401);
 if(u.role==="teacher")return respond({error:"Central de relacionamento disponível para a administração."},403);
 try{
  const db=database(),url=new URL(req.url),day=today();
  if(u.role==="student"){
   const sid=await member(db,u);if(!sid)return respond({error:"Aluno não encontrado."},404);
   const s=(await listStudents(db,u.owner,sid))[0];if(!s)return respond({error:"Aluno não encontrado."},404);
   return respond({studentId:s.id,name:s.name,contact:s.contact,preview:false});
  }
  if(url.searchParams.get("portal")==="1"){
   const sid=url.searchParams.get("student");if(!sid||!id.safeParse(sid).success)return respond({error:"Aluno não encontrado."},404);
   const s=(await listStudents(db,u.owner,sid))[0];if(!s)return respond({error:"Aluno não encontrado."},404);
   return respond({studentId:s.id,name:s.name,contact:s.contact,preview:true});
  }
  const students=await listStudents(db,u.owner,null),reminders=remindersFor(students,day),events=await history(db,u.owner,reminders.map(({studentId,purpose,eventDay})=>({studentId,purpose,eventDay})));
  if(url.searchParams.get("summary")==="1"){
   const sent=new Set(events.filter(e=>e.sentAt).map(e=>eventKey(e.studentId,e.purpose,e.eventDay)));
   const pending=reminders.filter(r=>!sent.has(eventKey(r.studentId,r.purpose,r.eventDay)));
   return respond({day,birthdays:pending.filter(r=>r.purpose==="birthday"&&r.days===0).length,renewals:pending.filter(r=>r.purpose==="renewal"&&r.days>=0&&r.days<=7).length,overdue:pending.filter(r=>r.purpose==="renewal"&&r.days<0).length});
  }
  return respond({day,students,reminders,events});
 }catch(e){console.error("Relacionamento: consulta",(e as {code?:string}).code);return respond({error:"Não foi possível consultar os lembretes."},500)}
}
export async function POST(req:Request){
 if(!sameOrigin(req))return respond({error:"Origem inválida."},403);
 const u=await currentUser(req);if(!u)return respond({error:"Sessão expirada."},401);
 if(u.role==="teacher")return respond({error:"Acesso não autorizado."},403);
 let raw:unknown;try{raw=await req.json()}catch{return respond({error:"Dados inválidos."},400)}
 const parsed=schema.safeParse(raw);if(!parsed.success)return respond({error:"Confira os campos preenchidos."},400);
 const v=parsed.data;if(u.role==="student"&&v.action!=="contact")return respond({error:"Apenas a administração prepara mensagens."},403);
 const c=await database().connect();
 try{
  await c.query("BEGIN");await lockLinks(c,u.owner);
  if(u.role==="admin"&&!await activeAdmin(c,u))throw new RelError("Acesso não autorizado.",403);
  if(v.action==="contact"){
   const sid=u.role==="student"?await member(c,u,true):v.studentId;
   if(!sid)throw new RelError("Aluno não encontrado.",404);
   const s=(await listStudents(c,u.owner,sid))[0];if(!s)throw new RelError("Aluno não encontrado.",404);
   const old=s.contact,phone=normalizePhone(v.phone);
   if(phone===null)throw new RelError("Informe um número com DDD ou código internacional (+).");
   if(!validBirthday(v.birthMonth,v.birthDay))throw new RelError("Informe um dia e mês de aniversário válidos, ou deixe ambos em branco.");
   const year=v.birthMonth===null&&v.birthDay===null?null:v.birthYear===undefined?old.birthYear??null:v.birthYear;
   if(!validBirthDate(v.birthMonth,v.birthDay,year,today()))throw new RelError("Confira o ano e a data de nascimento.");
   if(old.version!==v.version)throw new RelError("Preferências alteradas em outra tela. Atualize antes de salvar.",409);
   const changed=phone!==old.phone;
   if(u.role==="admin"&&((v.birthdayAllowed&&!old.birthdayAllowed)||(v.renewalAllowed&&!old.renewalAllowed)))throw new RelError("Somente o aluno pode autorizar mensagens, pelo portal.",403);
   if(u.role==="student"&&!phone&&(v.birthdayAllowed||v.renewalAllowed))throw new RelError("Informe o WhatsApp antes de autorizar.");
   const consent=(allowed:boolean,prev:string|null)=>!phone||!allowed||u.role==="admin"&&changed?null:!changed&&prev?prev:new Date().toISOString();
   const b=consent(v.birthdayAllowed,old.birthdayConsentAt),r=consent(v.renewalAllowed,old.renewalConsentAt);
   if(!changed&&year===(old.birthYear??null)&&v.birthMonth===old.birthMonth&&v.birthDay===old.birthDay&&!!b===old.birthdayAllowed&&!!r===old.renewalAllowed){await c.query("COMMIT");return respond({ok:true,contact:old})}
   const version=old.version+1;
   await c.query(`INSERT INTO relationship_contacts(owner,student_id,phone,birth_month,birth_day,birthday_consent_at,renewal_consent_at,version,birth_year)
   VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9) ON CONFLICT(owner,student_id) DO UPDATE SET phone=excluded.phone,birth_month=excluded.birth_month,birth_day=excluded.birth_day,birth_year=excluded.birth_year,birthday_consent_at=excluded.birthday_consent_at,renewal_consent_at=excluded.renewal_consent_at,version=excluded.version,updated_at=now()`,[u.owner,sid,phone,v.birthMonth,v.birthDay,b,r,version,year]);
   await c.query("INSERT INTO relationship_contact_audit(owner,student_id,version,actor_id,actor_role,birthday_allowed,renewal_allowed,phone_last4,phone_changed) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9)",[u.owner,sid,version,u.id,u.role,!!b,!!r,phone.slice(-4),changed]);
   const saved=(await listStudents(c,u.owner,sid))[0].contact;
   await audit(c,u.owner,sid,u.id,"Contato e preferências",{...old,birth:[old.birthDay,old.birthMonth,old.birthYear]},{...saved,birth:[saved.birthDay,saved.birthMonth,saved.birthYear]});
   await c.query("COMMIT");return respond({ok:true,contact:saved});
  }
  if(v.action==="prepare"){
   const s=(await listStudents(c,u.owner,v.studentId))[0];if(!s)throw new RelError("Aluno não encontrado.",404);
   if(!hasPermission(s.contact,v.purpose))throw new RelError("O aluno não autorizou esta finalidade no WhatsApp.",403);
   const day=today(),reminder=remindersFor([s],day).find(x=>x.purpose===v.purpose&&x.eventDay===v.eventDay);
   if(!reminder)throw new RelError("O lembrete mudou ou não está mais disponível. Atualize a tela.",409);
   const key=randomUUID(),result=await c.query(`INSERT INTO relationship_messages(owner,student_id,purpose,event_day,draft_id,prepared_by,consent_version)
   VALUES($1,$2,$3,$4::date,$5::uuid,$6,$7) ON CONFLICT(owner,student_id,purpose,event_day) DO UPDATE SET draft_id=excluded.draft_id,prepared_by=excluded.prepared_by,prepared_at=now(),consent_version=excluded.consent_version WHERE relationship_messages.sent_at IS NULL`,[u.owner,s.id,v.purpose,v.eventDay,key,u.id,s.contact.version]);
   if(!result.rowCount)throw new RelError("O envio deste lembrete já foi informado.",409);
   const link=whatsappLink(s.contact.phone,v.message);
   await c.query("COMMIT");return respond({ok:true,url:link,draftId:key});
  }
  const old=await c.query<{sent_at:string|null}>("SELECT sent_at FROM relationship_messages WHERE owner=$1 AND draft_id=$2::uuid FOR UPDATE",[u.owner,v.draftId]);
  if(!old.rowCount)throw new RelError("Preparação não encontrada ou substituída. Atualize a tela.",404);
  if(!old.rows[0].sent_at)await c.query("UPDATE relationship_messages SET sent_at=now(),sent_by=$3 WHERE owner=$1 AND draft_id=$2::uuid AND sent_at IS NULL",[u.owner,v.draftId,u.id]);
  await c.query("COMMIT");return respond({ok:true,already:!!old.rows[0].sent_at});
 }catch(e){await c.query("ROLLBACK");if(e instanceof RelError)return respond({error:e.message},e.status);console.error("Relacionamento: gravação",(e as {code?:string}).code);return respond({error:"Não foi possível concluir a operação."},500)}finally{c.release()}
}
