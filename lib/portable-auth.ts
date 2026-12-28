import {randomBytes,randomUUID,createHash,scryptSync,timingSafeEqual} from "node:crypto";
import type {PoolClient} from "pg";
import {database,initDb} from "@/db/portable";
export type Role="admin"|"teacher"|"student";
export type User={id:string;email:string;role:Role;owner:string;name:string;isOwner:boolean};
export const userColumns="u.id,u.email,u.role,CASE WHEN u.role='student' THEN m.owner ELSE COALESCE(st.owner,u.id) END AS owner,COALESCE(NULLIF(u.display_name,''),CASE WHEN u.role='admin' THEN 'Administrador' WHEN u.role='teacher' THEN 'Professor' ELSE 'Aluno' END) AS name,(u.role='admin' AND st.user_id IS NULL) AS \"isOwner\"";
export const userJoins=" LEFT JOIN staff_accounts st ON st.user_id=u.id LEFT JOIN club_members m ON m.email=u.email ";
export const userAllowed="((u.role='admin' AND st.user_id IS NULL) OR (u.role IN ('admin','teacher') AND st.enabled AND st.activated_at IS NOT NULL) OR (u.role='student' AND m.enabled=1))";
export const hashToken=(v:string)=>createHash("sha256").update(v).digest("hex");
export function hashPassword(password:string){const salt=randomBytes(16).toString("hex");return salt+":"+scryptSync(password,salt,64).toString("hex")}
export function verifyPassword(password:string,stored:string){try{const [salt,key]=stored.split(":");const actual=scryptSync(password,salt,64);return timingSafeEqual(actual,Buffer.from(key,"hex"));}catch{return false;}}
export const validPassword=(p:string)=>p.length>=12&&p.length<=128;
export const normalize=(email:string)=>email.trim().toLowerCase();
export function cookie(req:Request,name:string){return (req.headers.get("cookie")||"").split(";").map(x=>x.trim()).find(x=>x.startsWith(name+"="))?.slice(name.length+1)||"";}
export async function currentUser(req:Request):Promise<User|null>{const token=cookie(req,"tribo_session");if(!/^[a-f0-9]{64}$/.test(token))return null;await initDb();const result=await database().query<User>("SELECT "+userColumns+" FROM auth_sessions s JOIN auth_users u ON u.id=s.user_id"+userJoins+"WHERE s.token_hash=$1 AND s.expires_at>now() AND "+userAllowed,[hashToken(token)]);return result.rows[0]||null;}
export function sameOrigin(req:Request){const origin=req.headers.get("origin");if(!origin)return false;try{const allowed=new URL(process.env.APP_URL||req.url).origin;return origin===allowed;}catch{return false;}}
export async function bootstrap(){await initDb();const email=normalize(process.env.ADMIN_EMAIL||""),p=process.env.ADMIN_PASSWORD||"";if(!email||!validPassword(p)||!email.includes("@"))return;if((await database().query("SELECT 1 FROM auth_users WHERE role='admin' LIMIT 1")).rowCount)return;await database().query("INSERT INTO auth_users(id,email,password_hash,role) SELECT $1,$2,$3,'admin' WHERE NOT EXISTS(SELECT 1 FROM auth_users WHERE role='admin') ON CONFLICT DO NOTHING",["academy-admin",email,hashPassword(p)]);}
export async function createSession(user:{id:string},client?:PoolClient){const token=randomBytes(32).toString("hex");await (client||database()).query("INSERT INTO auth_sessions(token_hash,user_id,expires_at) VALUES($1,$2,now()+interval '7 days')",[hashToken(token),user.id]);return token;}
export function cookieHeader(token:string,remove=false){return "tribo_session="+token+"; Path=/; HttpOnly; SameSite=Lax; Max-Age="+(remove?0:604800)+(process.env.APP_URL?.startsWith("http://")&&process.env.NODE_ENV!=="production"?"":"; Secure");}
// A única atualização conta a tentativa e calcula a espera no relógio do banco.
export async function attemptDelay(subject:string){
 const result=await database().query<{attempts:number;seconds:number}>(`
   INSERT INTO auth_attempts(subject,attempts,reset_at)
   VALUES($1,1,now()+interval '15 minutes')
   ON CONFLICT(subject) DO UPDATE SET
     attempts=CASE WHEN auth_attempts.reset_at<=now() THEN 1 ELSE auth_attempts.attempts+1 END,
     reset_at=CASE WHEN auth_attempts.reset_at<=now() THEN now()+interval '15 minutes' ELSE auth_attempts.reset_at END
   RETURNING attempts,ceil(extract(epoch from (reset_at-now())))::integer AS seconds
 `,[subject]);
 const row=result.rows[0];
 return row.attempts<=8?0:Math.max(1,row.seconds);
}
export async function allowAttempt(subject:string){return (await attemptDelay(subject))===0}
export function newId(){return randomUUID();}
