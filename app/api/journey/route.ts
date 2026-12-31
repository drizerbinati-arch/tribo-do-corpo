import {database} from "@/db/portable";
import {currentUser,sameOrigin} from "@/lib/portable-auth";
import {today} from "@/lib/gym";
import {z} from "zod";
import {randomUUID} from "node:crypto";

const json=(data:unknown,status=200)=>Response.json(data,{status,headers:{"Cache-Control":"private, no-store"}});
const denied=()=>json({error:"Acesso restrito."},403);
const real="g.payload::jsonb->>'kind'='student' AND COALESCE(g.payload::jsonb->>'demo','false')='false'";
export async function GET(req:Request){
 const u=await currentUser(req);
 if(!u||u.role==="student")return denied();
 const id=new URL(req.url).searchParams.get("student");
 if(id!==null&&(!id||id.length>160))return json({error:"Aluno inválido."},400);
 const db=database(), day=today();
 const rows=await db.query(`
 WITH last_gate AS (
  SELECT DISTINCT ON(student_id) student_id,direction FROM access_events
  WHERE owner=$1 AND allowed AND at>=($3::date::timestamp AT TIME ZONE 'America/Sao_Paulo')
  AND at<(($3::date+1)::timestamp AT TIME ZONE 'America/Sao_Paulo')
  ORDER BY student_id,at DESC,id DESC
 ), milestones AS (
  SELECT student_id,MIN(created_at) FILTER(WHERE kind='visit') AS visit,
   MIN(created_at) FILTER(WHERE kind='guided') AS guided
  FROM journey_events WHERE owner=$1 AND kind<>'note' GROUP BY student_id
 )
 SELECT g.id,m.visit,m.guided,l.direction,
  CASE WHEN $4::boolean THEN (SELECT jsonb_build_object('status',c.payload::jsonb->>'status','due',c.payload::jsonb->>'due') FROM club_records c
    WHERE c.owner=g.owner AND c.payload::jsonb->>'studentId'=g.id AND c.payload::jsonb->>'kind'='subscription' LIMIT 1) END AS subscription,
  EXISTS(SELECT 1 FROM club_members c JOIN auth_users a ON a.email=c.email AND a.role='student'
    WHERE c.owner=g.owner AND c.student_id=g.id AND c.enabled=1) AS account,
  EXISTS(SELECT 1 FROM equipment_use e WHERE e.owner=g.owner AND e.student_id=g.id AND e.ended IS NULL AND e.day=$3::text) AS equipment
 FROM gym_entries g LEFT JOIN last_gate l ON l.student_id=g.id LEFT JOIN milestones m ON m.student_id=g.id
 WHERE g.owner=$1 AND ($2::text IS NULL OR g.id=$2) AND ${real}`,[u.owner,id,day,u.role==="admin"]);
 if(id&&!rows.rowCount)return json({error:"Aluno não encontrado."},404);
 const notes=id?(await db.query(`
 SELECT j.id,j.body,j.created_at AS at,COALESCE(NULLIF(a.display_name,''),'Equipe') AS author
 FROM journey_events j JOIN auth_users a ON a.id=j.actor_id
 WHERE j.owner=$1 AND j.student_id=$2 AND j.kind='note' ORDER BY j.created_at DESC LIMIT 30`,[u.owner,id])).rows:[];
 return json({students:rows.rows,notes,day});
}
const payload=z.discriminatedUnion("kind",[
 z.object({kind:z.literal("visit")}).strict(),
 z.object({kind:z.literal("guided"),student:z.string().min(1).max(160)}).strict(),
 z.object({kind:z.literal("note"),student:z.string().min(1).max(160),body:z.string().trim().min(2).max(800),id:z.string().uuid()}).strict()
]);
export async function POST(req:Request){
 if(!sameOrigin(req))return denied();
 const u=await currentUser(req);
 if(!u)return denied();
 const parsed=payload.safeParse(await req.json().catch(()=>null));
 if(!parsed.success)return json({error:"Confira os dados."},400);
 const b=parsed.data;
 if((b.kind==="visit")!==(u.role==="student"))return denied();
 const db=database();
 const sid=b.kind==="visit"?(await db.query("SELECT student_id FROM club_members WHERE owner=$1 AND email=$2 AND enabled=1",[u.owner,u.email])).rows[0]?.student_id:b.student;
 if(!sid)return denied();
 const result=await db.query(`
 INSERT INTO journey_events(owner,student_id,id,kind,actor_id,body)
 SELECT g.owner,g.id,$3,$4,$5,$6 FROM gym_entries g
 WHERE g.owner=$1 AND g.id=$2 AND ${real}
 ON CONFLICT DO NOTHING RETURNING id`,[u.owner,sid,b.kind==="note"?b.id:randomUUID(),b.kind,u.id,b.kind==="note"?b.body:""]);
 if(!result.rowCount){
  const existing=await db.query("SELECT 1 FROM journey_events WHERE owner=$1 AND student_id=$2 AND kind=$3 AND (kind<>'note' OR (id=$4::uuid AND actor_id=$5 AND body=$6))",[u.owner,sid,b.kind,b.kind==="note"?b.id:null,u.id,b.kind==="note"?b.body:""]);
  if(!existing.rowCount)return json({error:"Não foi possível salvar."},409);
 }
 return json({ok:true});
}
