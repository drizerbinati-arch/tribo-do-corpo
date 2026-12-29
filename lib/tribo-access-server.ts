import {randomUUID,randomBytes} from "node:crypto";
import {hashToken,cookie,type User,userAllowed,userJoins} from "./portable-auth";
import {membership,type Q,memberStudent} from "./academy-account";
import {enrollmentPending} from "./suite-enrollment";
import {today} from "./gym";
import {entryDecision,type AccessPolicy,type AccessDecision} from "./tribo-access";
export const accessPolicy=async(c:Q,owner:string):Promise<AccessPolicy>=> (await c.query<AccessPolicy>('SELECT block_overdue AS "blockOverdue",grace_days AS "graceDays",version FROM access_settings WHERE owner=$1',[owner])).rows[0]||{blockOverdue:false,graceDays:0,version:0};
export async function issueAccess(c:Q,req:Request,u:User){
 const sid=await memberStudent(c,u),session=cookie(req,"tribo_session");if(!sid||!session)return null;
 const code="TA1-"+randomBytes(32).toString("hex"),sessionHash=hashToken(session);
 await c.query("DELETE FROM access_tokens WHERE expires_at<=now() OR (user_id=$1 AND session_hash=$2)",[u.id,sessionHash]);
 const row=(await c.query<{expires_at:string}>("INSERT INTO access_tokens(token_hash,owner,student_id,user_id,session_hash,expires_at) VALUES($1,$2,$3,$4,$5,now()+interval '60 seconds') RETURNING expires_at",[hashToken(code),u.owner,sid,u.id,sessionHash])).rows[0];
 return {code,expiresAt:row.expires_at,ttlSeconds:60};
}
type SessionToken={student_id:string;user_id:string;session_hash:string};
export async function consumeAccess(c:Q,owner:string,code:string){
 const t=(await c.query<SessionToken>("DELETE FROM access_tokens WHERE token_hash=$1 AND owner=$2 AND expires_at>now() RETURNING student_id,user_id,session_hash",[hashToken(code),owner])).rows[0];
 if(!t)return null;
 const r=await c.query("SELECT 1 FROM auth_sessions s JOIN auth_users u ON u.id=s.user_id"+userJoins+" WHERE s.token_hash=$1 AND s.user_id=$2 AND s.expires_at>now() AND u.role='student' AND m.owner=$3 AND m.student_id=$4 AND "+userAllowed,[t.session_hash,t.user_id,owner,t.student_id]);
 return r.rowCount?t.student_id:null;
}
export async function recordAccess(c:Q,{owner,studentId,direction,source,actorId,deviceId,detail}:{owner:string;studentId:string|null;direction:"entry"|"exit";source:"qr"|"manual"|"device";actorId?:string;deviceId?:string;detail?:string}):Promise<AccessDecision>{
 let allowed=false,reason="invalid",name:string|undefined;
 if(studentId){
  const m=await membership(c,owner,studentId,true);
  if(!m)reason="notFound";
  else{
   name=m.student.name;
   const open=(await c.query<{id:string}>("SELECT id::text FROM access_visits WHERE owner=$1 AND student_id=$2 AND exited_at IS NULL FOR UPDATE",[owner,studentId])).rows[0];
   if(direction==="exit"){
    // Saídas nunca dependem de pendências financeiras. O registro não controla a saída física.
    reason=open?"ok":"notInside";allowed=!!open;
    if(open)await c.query("UPDATE access_visits SET exited_at=now(),exit_source=$3 WHERE owner=$1 AND id=$2",[owner,open.id,source]);
   }else if(open)reason="alreadyInside";
   else if(await enrollmentPending(c,owner,studentId))reason="enrollmentPending";
   else{
    const members=(await c.query<{enabled:number}>("SELECT enabled FROM club_members WHERE owner=$1 AND student_id=$2",[owner,studentId])).rows;
    const enabled=!members.length||members.some(m=>m.enabled===1);
    const decision=entryDecision(m.consistent?m.m:undefined,enabled,await accessPolicy(c,owner),today());allowed=decision.allowed;reason=decision.reason;
    if(allowed){
     await c.query("INSERT INTO access_visits(owner,id,student_id,entry_source) VALUES($1,$2,$3,$4)",[owner,randomUUID(),studentId,source]);
     const day=today(),presence={kind:"checkin",id:"checkin:"+studentId+":"+day,studentId,date:day,attendanceSource:"reception",recordedAt:new Date().toISOString()};
     const old=await c.query("SELECT 1 FROM gym_entries WHERE owner=$1 AND payload::jsonb->>'kind'='checkin' AND payload::jsonb->>'studentId'=$2 AND payload::jsonb->>'date'=$3 LIMIT 1",[owner,studentId,day]);
     if(!old.rowCount)await c.query("INSERT INTO gym_entries(owner,id,payload,version) VALUES($1,$2,$3,1) ON CONFLICT DO NOTHING",[owner,presence.id,JSON.stringify(presence)]);
     // Staff-confirmed entries participate in the existing attendance confirmation system.
     if(actorId)await c.query("INSERT INTO attendance_confirmations(owner,student_id,day,method,confirmed_by) VALUES($1,$2,$3::date,$4,$5) ON CONFLICT DO NOTHING",[owner,studentId,day,source==="qr"?"qr":"manual",actorId]);
    }
   }
  }
 }
 const event=(await c.query<{at:string}>("INSERT INTO access_events(owner,id,student_id,direction,source,allowed,reason,actor_id,device_id) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING at",[owner,randomUUID(),name?studentId:null,direction,source,allowed,reason+(detail?": "+detail:""),actorId||null,deviceId||null])).rows[0];
 return {allowed,reason,studentName:name,direction,at:event.at};
}
