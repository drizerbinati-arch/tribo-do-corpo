import {database} from "@/db/portable";
import type {PoolClient} from "pg";
import {currentUser,sameOrigin,type User} from "@/lib/portable-auth";
import {lockLinks} from "@/lib/teacher-links";
import {cardCodePattern} from "@/lib/student-card";
import {today,shift} from "@/lib/gym";
import {normalizeAttendanceSource,summarizeAttendance,type AttendanceStudent,type AttendanceRecord} from "@/lib/attendance";
import {z} from "zod";
const json=(v:unknown,status=200)=>Response.json(v,{status,headers:{"Cache-Control":"private, no-store","Referrer-Policy":"no-referrer"}});
const id=z.string().min(1).max(160),code=z.string().regex(cardCodePattern);
const schema=z.discriminatedUnion("action",[
 z.object({action:z.literal("inspect"),code}),
 z.object({action:z.literal("confirm"),studentId:id,code:code.optional(),day:z.string().regex(/^\d{4}-\d{2}-\d{2}$/)})
]);
type Queryable=Pick<PoolClient,"query">;
const real="e.payload::jsonb->>'kind'='student' AND COALESCE(e.payload::jsonb->>'demo','false')='false'";
const studentSql=`SELECT e.id, e.payload::jsonb->>'name' AS name,COALESCE(e.payload::jsonb->>'unit','') AS unit,
 COALESCE((SELECT CASE WHEN sc.payload::jsonb->>'status'='Pausado' THEN true ELSE false END FROM club_records sc WHERE sc.owner=e.owner AND sc.payload::jsonb->>'kind'='subscription' AND sc.payload::jsonb->>'studentId'=e.id ORDER BY (sc.id='sub:'||e.id) DESC,sc.id LIMIT 1),e.payload::jsonb->'membership'->>'status'='Pausado',false) AS paused,
 COALESCE((SELECT json_agg(COALESCE(NULLIF(u.display_name,''),'Professor') ORDER BY u.display_name,u.id) FROM staff_student_access a JOIN staff_accounts st ON st.owner=a.owner AND st.user_id=a.teacher_id JOIN auth_users u ON u.id=st.user_id WHERE a.owner=e.owner AND a.student_id=e.id AND st.enabled AND st.activated_at IS NOT NULL AND u.role='teacher'),'[]'::json) AS teachers
 FROM gym_entries e WHERE e.owner=$1 AND ${real}`;
async function students(db:Queryable,owner:string,studentId:string|null){return (await db.query<AttendanceStudent>(studentSql+" AND ($2::text IS NULL OR e.id=$2) ORDER BY name,e.id",[owner,studentId])).rows}
async function records(db:Queryable,owner:string,day:string,studentId:string|null){
 // Return the last record even when older than 60 days, plus the entire 60-day comparison window.
 const r=await db.query<AttendanceRecord>(`WITH typed AS (
 SELECT e.id,e.payload::jsonb->>'studentId' AS sid,e.payload::jsonb->>'date' AS day,e.payload::jsonb->>'attendanceSource' AS source,e.payload::jsonb->>'recordedAt' AS recorded
 FROM gym_entries e WHERE e.owner=$1 AND e.payload::jsonb->>'kind'='checkin' AND e.payload::jsonb->>'date'<=$2 AND ($4::text IS NULL OR e.payload::jsonb->>'studentId'=$4)
 ), dedup AS (
 SELECT DISTINCT ON(t.sid,t.day) t.* FROM typed t JOIN gym_entries e ON e.owner=$1 AND e.id=t.sid AND ${real}
 ORDER BY t.sid,t.day,(t.id='checkin:'||t.sid||':'||t.day) DESC,t.id
 ), ranked AS (SELECT *,row_number() OVER(PARTITION BY sid ORDER BY day DESC) AS n FROM dedup)
 SELECT r.sid AS "studentId",r.day,r.source,r.recorded AS "recordedAt",c.confirmed_at AS "confirmedAt",c.method,
 COALESCE(NULLIF(u.display_name,''),CASE WHEN u.role='teacher' THEN 'Professor' WHEN u.role='admin' THEN 'Administrador' END) AS "confirmedBy"
 FROM ranked r LEFT JOIN attendance_confirmations c ON c.owner=$1 AND c.student_id=r.sid AND c.day::text=r.day
 LEFT JOIN auth_users u ON u.id=c.confirmed_by WHERE r.day >=$3 OR r.n=1 ORDER BY r.day DESC,r.sid`,[owner,day,shift(day,-59),studentId]);
 return r.rows.map(r=>({...r,source:normalizeAttendanceSource(r.source)}));
}
async function workouts(db:Queryable,owner:string,day:string,studentId:string|null){
 return (await db.query<{studentId:string;days:number}>(`SELECT e.payload::jsonb->>'studentId' AS "studentId",count(DISTINCT e.payload::jsonb->>'date')::int AS days FROM gym_entries e
 WHERE e.owner=$1 AND e.payload::jsonb->>'kind'='session' AND e.payload::jsonb->>'date' BETWEEN $2 AND $3 AND ($4::text IS NULL OR e.payload::jsonb->>'studentId'=$4)
 AND jsonb_array_length(e.payload::jsonb->'items')>0 AND NOT EXISTS(SELECT 1 FROM jsonb_array_elements(e.payload::jsonb->'items') AS i WHERE COALESCE(i->>'done','false')<>'true') GROUP BY e.payload::jsonb->>'studentId'`,[owner,shift(day,-29),day,studentId])).rows
}
async function memberId(db:Queryable,u:User){
 return (await db.query<{student_id:string}>(`SELECT m.student_id FROM club_members m JOIN gym_entries e ON e.owner=m.owner AND e.id=m.student_id WHERE m.owner=$1 AND m.email=$2 AND m.enabled=1 AND ${real}`,[u.owner,u.email])).rows[0]?.student_id;
}
async function activeStaff(db:Queryable,u:User){return !!(await db.query("SELECT 1 FROM auth_users a LEFT JOIN staff_accounts s ON s.user_id=a.id WHERE a.id=$1 AND a.role=$2 AND ((a.id=$3 AND a.role='admin') OR (s.owner=$3 AND s.enabled AND s.activated_at IS NOT NULL))",[u.id,u.role,u.owner])).rowCount}
export async function GET(req:Request){
 const u=await currentUser(req);if(!u)return json({error:"Sessão expirada."},401);
 const url=new URL(req.url),db=database(),day=today(),portal=u.role==="student"||url.searchParams.get("portal")==="1";
 if(portal&&u.role==="teacher")return json({error:"Acesso não autorizado."},403);
 let sid=url.searchParams.get("student");
 if(u.role==="student")sid=await memberId(db,u)??null;
 if(portal&&!sid)return json({error:"Aluno não encontrado."},404);
 if(sid&&!id.safeParse(sid).success)return json({error:"Aluno inválido."},400);
 try{
  const list=await students(db,u.owner,sid);
  if(sid&&!list.length)return json({error:"Aluno não encontrado."},404);
  const [days,training]=await Promise.all([records(db,u.owner,day,sid),workouts(db,u.owner,day,sid)]);
  const dashboard=summarizeAttendance(list,days,training,day);
  if(sid){
   if(portal){const clean=(r:AttendanceRecord)=>{const {confirmedBy:_,...safe}=r;return safe};const student=dashboard.students[0];return json({day,student:{...student,todayRecord:student.todayRecord?clean(student.todayRecord):null},records:days.map(clean),preview:u.role==="admin"})}
   return json({day,student:dashboard.students[0],records:days});
  }
  return json(dashboard);
 }catch(e){console.error("Frequência: consulta", (e as {code?:string}).code);return json({error:"Não foi possível consultar a frequência."},500)}
}
class AttendanceError extends Error{constructor(message:string,readonly status=400){super(message)}}
async function resolveCard(c:Queryable,owner:string,value:string){
 return (await c.query<{student_id:string}>(`SELECT c.student_id FROM student_cards c JOIN gym_entries e ON e.owner=c.owner AND e.id=c.student_id WHERE c.owner=$1 AND c.code=$2::uuid AND ${real} FOR SHARE OF c`,[owner,value])).rows[0]?.student_id;
}
export async function POST(req:Request){
 if(!sameOrigin(req))return json({error:"Origem inválida."},403);
 const u=await currentUser(req);if(!u)return json({error:"Sessão expirada."},401);
 if(u.role==="student")return json({error:"Apenas a equipe confirma presenças."},403);
 let raw:unknown;try{raw=await req.json()}catch{return json({error:"Dados inválidos."},400)}
 const parsed=schema.safeParse(raw);if(!parsed.success)return json({error:"Confira os dados do cartão ou do aluno."},400);
 const v=parsed.data,c=await database().connect();
 try{
  await c.query("BEGIN");await lockLinks(c,u.owner);
  if(!await activeStaff(c,u))throw new AttendanceError("Acesso não autorizado.",403);
  const day=today(),card=v.code?await resolveCard(c,u.owner,v.code):null;
  if(v.code&&!card)throw new AttendanceError("Cartão inválido ou substituído. Leia o QR atual do aluno.",404);
  const sid=v.action==="inspect"?card!:v.studentId;
  if(v.action==="confirm"&&card&&card!==sid)throw new AttendanceError("O cartão não corresponde ao aluno selecionado.",409);
  const student=(await students(c,u.owner,sid))[0];if(!student)throw new AttendanceError("Aluno não encontrado.",404);
  if(v.action==="inspect"){
   const current=(await records(c,u.owner,day,sid)).find(r=>r.day===day)??null;
   await c.query("COMMIT");return json({day,student,record:current});
  }
  if(v.day!==day)throw new AttendanceError("A data mudou. Atualize a tela e confirme novamente.",409);
  // Canonical daily check-in: preserve any previous record, including self-reports and old records.
  const old=await c.query("SELECT 1 FROM gym_entries WHERE owner=$1 AND payload::jsonb->>'kind'='checkin' AND payload::jsonb->>'studentId'=$2 AND payload::jsonb->>'date'=$3 LIMIT 1",[u.owner,sid,day]);
  if(!old.rowCount){
   const presence={kind:"checkin",id:"checkin:"+sid+":"+day,studentId:sid,date:day,attendanceSource:"reception",recordedAt:new Date().toISOString()};
   await c.query("INSERT INTO gym_entries(owner,id,payload,version) VALUES($1,$2,$3,1) ON CONFLICT DO NOTHING",[u.owner,presence.id,JSON.stringify(presence)]);
  }
  const canonical=await c.query("SELECT 1 FROM gym_entries WHERE owner=$1 AND payload::jsonb->>'kind'='checkin' AND payload::jsonb->>'studentId'=$2 AND payload::jsonb->>'date'=$3 LIMIT 1",[u.owner,sid,day]);
  if(!canonical.rowCount)throw new AttendanceError("Conflito no registro de presença. Atualize a tela.",409);
  const added=await c.query("INSERT INTO attendance_confirmations(owner,student_id,day,method,confirmed_by) VALUES($1,$2,$3::date,$4,$5) ON CONFLICT DO NOTHING",[u.owner,sid,day,card?"qr":"manual",u.id]);
  const record=(await records(c,u.owner,day,sid)).find(r=>r.day===day);
  await c.query("COMMIT");return json({ok:true,already:!added.rowCount,student,record,day});
 }catch(e){
  await c.query("ROLLBACK");if(e instanceof AttendanceError)return json({error:e.message},e.status);
  console.error("Frequência: confirmação",(e as {code?:string}).code);return json({error:"Não foi possível confirmar a presença."},500);
 }finally{c.release()}
}
