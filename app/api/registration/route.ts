import {audit} from "@/lib/smart-audit";
import {z} from "zod";
import {database} from "@/db/portable";
import {currentUser,sameOrigin} from "@/lib/portable-auth";
import {activeSession,lockAcademy,memberStudent} from "@/lib/academy-account";
import {blankDetails,detailsSchema,type Registration} from "@/lib/registration";
import {emptyContact} from "@/lib/relationships";

const answer=(data:unknown,status=200)=>Response.json(data,{status,headers:{"Cache-Control":"private, no-store","Referrer-Policy":"no-referrer"}});
const forbid=()=>answer({error:"Acesso restrito."},403);
const missing=()=>answer({error:"Aluno não encontrado nesta academia."},404);
const real="g.payload::jsonb->>'kind'='student' AND COALESCE(g.payload::jsonb->>'demo','false')='false'";
const key=z.string().min(1).max(160);
export async function GET(req:Request){
 const u=await currentUser(req);
 if(!u||u.role==="teacher")return forbid();
 const db=database(),url=new URL(req.url),requested=url.searchParams.get("student");
 const self=u.role==="student";
 const id=self?await memberStudent(db,u):requested;
 if(!id||!key.safeParse(id).success||self&&requested!==null&&requested!==id)return missing();
 const admin=!self&&url.searchParams.get("portal")!=="1";
 const row=(await db.query(`
 SELECT g.id, r.details, r.updated_at AS "updatedAt", COALESCE(r.version,0) AS version,
   c.phone,c.birth_day AS "birthDay",c.birth_month AS "birthMonth",c.birth_year AS "birthYear",
   c.birthday_consent_at AS "birthdayConsentAt",c.renewal_consent_at AS "renewalConsentAt",
   c.version AS "contactVersion",c.updated_at AS "contactUpdate",
   (SELECT jsonb_agg(jsonb_build_object('email',m.email,'enabled',m.enabled=1,'registered',a.id IS NOT NULL)
     ORDER BY m.enabled DESC,m.email) FROM club_members m LEFT JOIN auth_users a ON a.email=m.email AND a.role='student'
     WHERE m.owner=g.owner AND m.student_id=g.id AND ($3::boolean OR m.enabled=1 AND ($4::text IS NULL OR m.email=$4))) accounts,
   CASE WHEN sub.id IS NOT NULL THEN jsonb_build_object('name',o.payload::jsonb->>'name',
     'status',sub.payload::jsonb->>'status','due',sub.payload::jsonb->>'due','price',sub.payload::jsonb->'price',
     'period',o.payload::jsonb->>'period','vip',COALESCE(o.payload::jsonb->'vip','false'::jsonb)) END AS subscription,
   CASE WHEN $3::boolean THEN (SELECT jsonb_build_object('email',l.email,'phone',l.phone,'channel',l.source,'activatedAt',e.activated_at)
     FROM suite_leads l LEFT JOIN suite_enrollments e ON e.owner=l.owner AND e.student_id=g.id AND e.lead_id=l.id
     WHERE l.owner=g.owner AND l.student_id=g.id ORDER BY l.created_at DESC,l.id LIMIT 1) END AS source
 FROM gym_entries g
 LEFT JOIN student_registration r ON r.owner=g.owner AND r.student_id=g.id
 LEFT JOIN relationship_contacts c ON c.owner=g.owner AND c.student_id=g.id
 LEFT JOIN LATERAL (SELECT cr.id,cr.payload FROM club_records cr WHERE cr.owner=g.owner AND cr.payload::jsonb->>'kind'='subscription'
   AND cr.payload::jsonb->>'studentId'=g.id ORDER BY (cr.id='sub:'||g.id) DESC,cr.id LIMIT 1) sub ON true
 LEFT JOIN club_records o ON o.owner=g.owner AND o.id=sub.payload::jsonb->>'offerId' AND o.payload::jsonb->>'kind'='offer'
 WHERE g.owner=$1 AND g.id=$2 AND ${real}
 AND ($4::text IS NULL OR EXISTS(SELECT 1 FROM club_members cm WHERE cm.owner=g.owner AND cm.student_id=g.id AND cm.email=$4 AND cm.enabled=1))`,
 [u.owner,id,admin,self?u.email:null])).rows[0];
 if(!row)return missing();
 const response:Registration={id,version:row.version,updatedAt:row.updatedAt,details:{...blankDetails,...row.details},accounts:row.accounts??[],
  ...(admin?{source:row.source}:{}),subscription:row.subscription,
  contact:row.contactVersion?{version:row.contactVersion,phone:row.phone,birthMonth:row.birthMonth,birthDay:row.birthDay,birthYear:row.birthYear,
   updatedAt:row.contactUpdate,birthdayConsentAt:row.birthdayConsentAt,renewalConsentAt:row.renewalConsentAt,
   birthdayAllowed:!!row.birthdayConsentAt,renewalAllowed:!!row.renewalConsentAt}:emptyContact};
 return answer(response);
}

const update=z.object({student:key,version:z.number().int().min(0),details:detailsSchema}).strict();
export async function POST(req:Request){
 if(!sameOrigin(req))return forbid();
 const u=await currentUser(req);
 if(u?.role!=="admin")return forbid();
 const parsed=update.safeParse(await req.json().catch(()=>null));
 if(!parsed.success)return answer({error:"Revise os campos complementares da matrícula."},422);
 const {student,version,details}=parsed.data;
 const db=await database().connect();
 try{
  await db.query("BEGIN");
  await lockAcademy(db,u.owner);
  if(!await activeSession(db,req,u)){await db.query("ROLLBACK");return forbid()}
  if(!(await db.query("SELECT 1 FROM gym_entries g WHERE g.owner=$1 AND g.id=$2 AND "+real+" FOR SHARE",[u.owner,student])).rowCount){
   await db.query("ROLLBACK");return missing();
  }
  const old=(await db.query("SELECT details FROM student_registration WHERE owner=$1 AND student_id=$2",[u.owner,student])).rows[0]?.details||{};
  const args=[u.owner,student,details.code,JSON.stringify(details)];
  const saved=version===0?
    await db.query("INSERT INTO student_registration(owner,student_id,code,details) VALUES($1,$2,$3,$4::jsonb) ON CONFLICT(owner,student_id) DO NOTHING RETURNING version,updated_at AS \"updatedAt\"",args):
    await db.query("UPDATE student_registration SET code=$3,details=$4::jsonb,version=version+1,updated_at=now() WHERE owner=$1 AND student_id=$2 AND version=$5 RETURNING version,updated_at AS \"updatedAt\"",[...args,version]);
  if(!saved.rowCount){await db.query("ROLLBACK");return answer({error:"Este cadastro foi atualizado em outra tela. Feche o editor e atualize os dados antes de tentar de novo."},409)}
  await audit(db,u.owner,student,u.id,"Dados complementares",old,details);
  await db.query("COMMIT");
  return answer({...saved.rows[0],details});
 }catch(error){
  await db.query("ROLLBACK");
  if((error as {code?:string}).code==="23505")return answer({error:"Essa matrícula já está em uso nesta academia."},409);
  return answer({error:"Não foi possível salvar o cadastro. Tente novamente."},500);
 }finally{db.release()}
}
