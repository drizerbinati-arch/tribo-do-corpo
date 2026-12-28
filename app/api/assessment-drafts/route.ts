import {database} from "@/db/portable";
import {currentUser,sameOrigin,type User} from "@/lib/portable-auth";
import {lockLinks} from "@/lib/teacher-links";
import {assessmentDraftSchema,draftTarget,type DraftReceipt} from "@/lib/assessment-workflow";
import type {PoolClient} from "pg";
import {z} from "zod";
type Queryable=Pick<PoolClient,"query">;
const respond=(v:unknown,status=200)=>Response.json(v,{status,headers:{"Cache-Control":"private, no-store","Referrer-Policy":"no-referrer"}});
const id=z.string().min(1).max(160),target=z.object({studentId:id,assessmentId:id.nullable(),baseVersion:z.number().int().min(0),revision:z.number().int().min(0)});
const schema=z.discriminatedUnion("action",[target.extend({action:z.literal("save"),data:assessmentDraftSchema}),target.extend({action:z.literal("discard")})]);
async function checkStudent(db:Queryable,u:User,sid:string){
 return !!(await db.query("SELECT 1 FROM gym_entries WHERE owner=$1 AND id=$2 AND payload::jsonb->>'kind'='student'"+(u.role==="teacher"?" AND COALESCE(payload::jsonb->>'demo','false')='false'":""),[u.owner,sid])).rowCount;
}
async function checkStaff(db:Queryable,u:User){return !!(await db.query("SELECT 1 FROM auth_users a LEFT JOIN staff_accounts s ON s.user_id=a.id WHERE a.id=$1 AND a.role=$2 AND ((a.id=$3 AND a.role='admin' AND s.user_id IS NULL) OR (s.owner=$3 AND s.enabled AND s.activated_at IS NOT NULL))",[u.id,u.role,u.owner])).rowCount}
async function assessmentVersion(db:Queryable,u:User,sid:string,aid:string|null){
 if(!aid)return 0;
 return (await db.query<{version:number}>("SELECT version FROM gym_entries WHERE owner=$1 AND id=$2 AND payload::jsonb->>'kind'='assessment' AND payload::jsonb->>'studentId'=$3",[u.owner,aid,sid])).rows[0]?.version??null;
}
async function draft(db:Queryable,u:User,sid:string,aid:string|null){
 return (await db.query<DraftReceipt>("SELECT revision,base_version AS \"baseVersion\",updated_at AS \"updatedAt\",payload AS data FROM assessment_drafts WHERE owner=$1 AND actor_id=$2 AND student_id=$3 AND target=$4",[u.owner,u.id,sid,draftTarget(aid)])).rows[0]??null;
}
class DraftError extends Error{constructor(message:string,readonly status=400){super(message)}}
export async function GET(req:Request){
 const u=await currentUser(req);if(!u)return respond({error:"Sessão expirada."},401);if(u.role==="student")return respond({error:"Rascunhos são privados da equipe."},403);
 const url=new URL(req.url),sid=url.searchParams.get("student"),aid=url.searchParams.get("assessment");
 if(!sid||!id.safeParse(sid).success||aid&&!id.safeParse(aid).success)return respond({error:"Ficha inválida."},400);
 try{
  const db=database();if(!await checkStudent(db,u,sid))return respond({error:"Aluno não encontrado."},404);
  const version=await assessmentVersion(db,u,sid,aid);if(version===null)return respond({error:"Avaliação não encontrada."},404);
  return respond({draft:await draft(db,u,sid,aid),baseVersion:version});
 }catch(e){console.error("Rascunho: consulta",(e as {code?:string}).code);return respond({error:"Não foi possível consultar o rascunho."},500)}
}
export async function POST(req:Request){
 if(!sameOrigin(req))return respond({error:"Origem inválida."},403);
 const u=await currentUser(req);if(!u)return respond({error:"Sessão expirada."},401);if(u.role==="student")return respond({error:"Rascunhos são privados da equipe."},403);
 let raw:unknown;try{raw=await req.json()}catch{return respond({error:"Dados inválidos."},400)}
 const parsed=schema.safeParse(raw);if(!parsed.success)return respond({error:"Não foi possível validar os campos do rascunho."},400);
 const v=parsed.data,c=await database().connect();
 try{
  await c.query("BEGIN");await lockLinks(c,u.owner);
  if(!await checkStaff(c,u))throw new DraftError("Acesso não autorizado.",403);
  if(!await checkStudent(c,u,v.studentId))throw new DraftError("Aluno não encontrado.",404);
  const old=await draft(c,u,v.studentId,v.assessmentId);
  if((old?.revision??0)!==v.revision)throw new DraftError("Rascunho alterado em outra tela. Reabra a ficha para conferir a versão atual.",409);
  const target=draftTarget(v.assessmentId);
  if(v.action==="discard"){
   await c.query("DELETE FROM assessment_drafts WHERE owner=$1 AND actor_id=$2 AND student_id=$3 AND target=$4 AND revision=$5",[u.owner,u.id,v.studentId,target,v.revision]);await c.query("COMMIT");return respond({ok:true});
  }
  const version=await assessmentVersion(c,u,v.studentId,v.assessmentId);
  if(version===null)throw new DraftError("Avaliação não encontrada.",404);
  if(version!==v.baseVersion||old&&old.baseVersion!==v.baseVersion)throw new DraftError("A ficha final foi alterada em outra tela. Confira a versão mais recente antes de continuar.",409);
  await c.query(`INSERT INTO assessment_drafts(owner,actor_id,student_id,target,base_version,payload,revision)
   VALUES($1,$2,$3,$4,$5,$6::jsonb,$7) ON CONFLICT(owner,actor_id,student_id,target) DO UPDATE SET payload=excluded.payload,revision=excluded.revision,updated_at=now()`,[u.owner,u.id,v.studentId,target,v.baseVersion,JSON.stringify(v.data),v.revision+1]);
  const saved=await draft(c,u,v.studentId,v.assessmentId);await c.query("COMMIT");return respond({ok:true,draft:saved});
 }catch(e){await c.query("ROLLBACK");if(e instanceof DraftError)return respond({error:e.message},e.status);console.error("Rascunho: gravação",(e as {code?:string}).code);return respond({error:"Não foi possível salvar o rascunho."},500)}finally{c.release()}
}
