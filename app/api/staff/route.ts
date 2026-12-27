import {randomBytes} from "node:crypto";
import {database} from "@/db/portable";
import {currentUser,sameOrigin,hashPassword,hashToken,newId,normalize} from "@/lib/portable-auth";
import {z} from "zod";
import type {PoolClient} from "pg";
const json=(v:unknown,status=200)=>Response.json(v,{status,headers:{"Cache-Control":"private, no-store","Referrer-Policy":"no-referrer"}});
const id=z.string().min(1).max(160);
const ids=z.array(id).max(10000).transform(a=>[...new Set(a)]);
const schema=z.discriminatedUnion("action",[
 z.object({action:z.literal("create"),name:z.string().trim().min(2).max(90),email:z.string().trim().email().max(254),role:z.enum(["admin","teacher"]),studentIds:ids}),
 z.object({action:z.literal("assign"),id,studentIds:ids}),
 z.object({action:z.literal("enabled"),id,enabled:z.boolean()}),
 z.object({action:z.literal("invite"),id})
]);
async function invite(c:PoolClient,userId:string,req:Request){
 const token=randomBytes(32).toString("hex");
 await c.query("UPDATE staff_invites SET used_at=now() WHERE user_id=$1 AND used_at IS NULL",[userId]);
 await c.query("INSERT INTO staff_invites(token_hash,user_id,expires_at) VALUES($1,$2,now()+interval '24 hours')",[hashToken(token),userId]);
 return new URL("/login?staff="+token,process.env.APP_URL||req.url).toString();
}
async function assign(c:PoolClient,owner:string,userId:string,studentIds:string[]){
 const found=await c.query("SELECT id FROM gym_entries WHERE owner=$1 AND id=ANY($2::text[]) AND payload::jsonb->>'kind'='student' AND COALESCE(payload::jsonb->>'demo','false')='false'",[owner,studentIds]);
 if(found.rows.length!==studentIds.length)throw Error("invalid_students");
 await c.query("DELETE FROM staff_student_access WHERE owner=$1 AND teacher_id=$2",[owner,userId]);
 await c.query("INSERT INTO staff_student_access(owner,teacher_id,student_id) SELECT $1,$2,unnest($3::text[])",[owner,userId,studentIds]);
}
export async function GET(req:Request){
 const u=await currentUser(req);if(!u)return json({error:"Sessão expirada."},401);
 if(u.role!=="admin"||!u.isOwner)return json({error:"Somente o administrador principal gerencia a equipe."},403);
 const db=database();
 const [staff,students,links]=await Promise.all([
 db.query("SELECT a.id,a.email,a.display_name AS name,a.role,s.enabled,s.activated_at IS NOT NULL AS activated FROM staff_accounts s JOIN auth_users a ON a.id=s.user_id WHERE s.owner=$1 ORDER BY a.display_name,a.email",[u.owner]),
 db.query("SELECT id,payload::jsonb->>'name' AS name FROM gym_entries WHERE owner=$1 AND payload::jsonb->>'kind'='student' AND COALESCE(payload::jsonb->>'demo','false')='false' ORDER BY payload::jsonb->>'name'",[u.owner]),
 db.query<{teacher_id:string;student_id:string}>("SELECT teacher_id,student_id FROM staff_student_access WHERE owner=$1",[u.owner])
 ]);
 return json({staff:staff.rows.map(s=>({...s,studentIds:links.rows.filter(l=>l.teacher_id===s.id).map(l=>l.student_id)})),students:students.rows});
}
export async function POST(req:Request){
 if(!sameOrigin(req))return json({error:"Origem inválida."},403);
 const u=await currentUser(req);if(!u)return json({error:"Sessão expirada."},401);
 if(u.role!=="admin"||!u.isOwner)return json({error:"Somente o administrador principal gerencia a equipe."},403);
 let b:unknown;try{b=await req.json()}catch{return json({error:"Dados inválidos."},400)}
 const p=schema.safeParse(b);if(!p.success)return json({error:"Revise os campos informados."},400);
 const v=p.data,c=await database().connect();try{
  await c.query("BEGIN");let link:string|undefined;
  if(v.action==="create"){
   const email=normalize(v.email),userId=newId();
   if((await c.query("SELECT 1 FROM club_members WHERE email=$1 UNION ALL SELECT 1 FROM auth_users WHERE email=$1",[email])).rowCount)throw Error("email_exists");
   await c.query("INSERT INTO auth_users(id,email,password_hash,role,display_name) VALUES($1,$2,$3,$4,$5)",[userId,email,hashPassword(randomBytes(32).toString("hex")),v.role,v.name]);
   await c.query("INSERT INTO staff_accounts(user_id,owner) VALUES($1,$2)",[userId,u.owner]);
   if(v.role==="teacher")await assign(c,u.owner,userId,v.studentIds);
   link=await invite(c,userId,req);
  }else{
   const st=(await c.query<{role:string;enabled:boolean}>("SELECT a.role,s.enabled FROM staff_accounts s JOIN auth_users a ON a.id=s.user_id WHERE s.owner=$1 AND s.user_id=$2 FOR UPDATE OF s",[u.owner,v.id])).rows[0];
   if(!st)throw Error("not_found");
   if(v.action==="assign"){if(st.role!=="teacher")throw Error("not_teacher");await assign(c,u.owner,v.id,v.studentIds)}
   if(v.action==="enabled"){
    await c.query("UPDATE staff_accounts SET enabled=$1 WHERE owner=$2 AND user_id=$3",[v.enabled,u.owner,v.id]);
    if(!v.enabled){await c.query("DELETE FROM auth_sessions WHERE user_id=$1",[v.id]);await c.query("UPDATE staff_invites SET used_at=now() WHERE user_id=$1 AND used_at IS NULL",[v.id])}
   }
   if(v.action==="invite"){if(!st.enabled)throw Error("disabled");link=await invite(c,v.id,req)}
  }
  await c.query("COMMIT");return json({ok:true,link});
 }catch(e){await c.query("ROLLBACK");const err=e as Error&{code?:string};const errors:Record<string,[string,number]>={email_exists:["Este e-mail já está vinculado a uma conta.",409],"23505":["Este e-mail já está vinculado a uma conta.",409],invalid_students:["Selecione somente alunos reais desta academia.",400],not_found:["Conta não encontrada.",404],not_teacher:["Somente professores recebem vínculos.",400],disabled:["Reative a conta antes de gerar um convite.",400]};const [message,status]=errors[err.code||err.message]||["Não foi possível salvar a equipe.",500];return json({error:message},status)}finally{c.release()}
}
