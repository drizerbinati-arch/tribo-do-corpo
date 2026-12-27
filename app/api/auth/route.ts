import {randomBytes} from "node:crypto";
import {database,initDb} from "@/db/portable";
import {bootstrap,currentUser,sameOrigin,normalize,validPassword,hashPassword,verifyPassword,createSession,cookieHeader,hashToken,cookie,allowAttempt,newId,type User} from "@/lib/portable-auth";
const json=(v:unknown,status=200,headers:Record<string,string>={})=>Response.json(v,{status,headers:{"Cache-Control":"no-store",...headers}});
export async function GET(req:Request){const u=await currentUser(req);return u?json({user:u}):json({error:"Entre para continuar."},401);}
export async function POST(req:Request){
 if(!sameOrigin(req))return json({error:"Origem inválida."},403);
 let b:any;try{b=await req.json()}catch{return json({error:"Dados inválidos."},400)}
 await initDb();const db=database();const action=b.action;
 if(action==="login"){
   await bootstrap();const email=normalize(typeof b.email==="string"?b.email:""),password=typeof b.password==="string"?b.password:"";
   if(!email||email.length>254||password.length>128)return json({error:"Credenciais inválidas."},401);
   if(!await allowAttempt("login:"+hashToken(email)))return json({error:"Aguarde alguns minutos antes de tentar novamente."},429);
   const result=await db.query<User&{password_hash:string}>("SELECT id,email,role,password_hash FROM auth_users WHERE email=$1",[email]);const u=result.rows[0];
   if(!u||!verifyPassword(password,u.password_hash))return json({error:"E-mail ou senha inválidos."},401);
   if(u.role==="student"&&!(await db.query("SELECT 1 FROM club_members WHERE email=$1 AND enabled=1",[email])).rowCount)return json({error:"Acesso não autorizado."},403);
   await db.query("DELETE FROM auth_attempts WHERE subject=$1",["login:"+hashToken(email)]);
   return json({role:u.role},200,{"Set-Cookie":cookieHeader(await createSession(u))});
 }
 if(action==="logout"){const token=cookie(req,"tribo_session");if(token)await db.query("DELETE FROM auth_sessions WHERE token_hash=$1",[hashToken(token)]);return json({ok:true},200,{"Set-Cookie":cookieHeader("",true)});}
 if(action==="invite"){
   const admin=await currentUser(req);if(admin?.role!=="admin")return json({error:"Acesso restrito."},403);
   const email=normalize(typeof b.email==="string"?b.email:"");if(!(await db.query("SELECT 1 FROM club_members WHERE email=$1 AND owner=$2 AND enabled=1",[email,admin.id])).rowCount)return json({error:"Vincule primeiro o e-mail a um aluno."},400);
   const token=randomBytes(32).toString("hex");await db.query("INSERT INTO auth_invites(token_hash,email,owner,expires_at) VALUES($1,$2,$3,now()+interval '24 hours')",[hashToken(token),email,admin.id]);return json({link:new URL("/login?invite="+token,process.env.APP_URL||req.url).toString()});
 }
 if(action==="activate"){
   const token=typeof b.token==="string"?b.token:"",password=typeof b.password==="string"?b.password:"";if(!/^[a-f0-9]{64}$/.test(token)||!validPassword(password))return json({error:"Convite inválido ou senha com menos de 12 caracteres."},400);
   if(!await allowAttempt("invite:"+hashToken(token)))return json({error:"Aguarde antes de tentar novamente."},429);
   const client=await db.connect();try{await client.query("BEGIN");const r=await client.query<{email:string;owner:string}>("SELECT email,owner FROM auth_invites WHERE token_hash=$1 AND used_at IS NULL AND expires_at>now() FOR UPDATE",[hashToken(token)]);const inv=r.rows[0];if(!inv||!(await client.query("SELECT 1 FROM club_members WHERE email=$1 AND owner=$2 AND enabled=1",[inv.email,inv.owner])).rowCount){await client.query("ROLLBACK");return json({error:"Convite expirado ou revogado."},400);}
   const u=await client.query<User>("INSERT INTO auth_users(id,email,password_hash,role) VALUES($1,$2,$3,'student') ON CONFLICT(email) DO UPDATE SET password_hash=excluded.password_hash WHERE auth_users.role='student' RETURNING id,email,role",[newId(),inv.email,hashPassword(password)]);if(!u.rows[0]){await client.query("ROLLBACK");return json({error:"Conta inválida."},400);}
   await client.query("UPDATE auth_invites SET used_at=now() WHERE email=$1 AND owner=$2 AND used_at IS NULL",[inv.email,inv.owner]);await client.query("DELETE FROM auth_sessions WHERE user_id=$1",[u.rows[0].id]);await client.query("COMMIT");return json({role:"student"},200,{"Set-Cookie":cookieHeader(await createSession(u.rows[0]))});}catch(e){await client.query("ROLLBACK");throw e;}finally{client.release();}
 }
 return json({error:"Operação inválida."},400);
}
