import type {PoolClient} from "pg";
import {cookie,hashToken,userAllowed,userColumns,userJoins,type User} from "./portable-auth";
import type {Student} from "./gym";
import type {Subscription,Offer} from "./club";
export type Q=Pick<PoolClient,"query">;
export async function lockAcademy(c:Q,owner:string){await c.query("SELECT id FROM auth_users WHERE id=$1 FOR UPDATE",[owner])}
export async function activeSession(c:Q,req:Request,expected:User){
 const token=cookie(req,"tribo_session");if(!/^[a-f0-9]{64}$/.test(token))return false;
 const r=await c.query<User>("SELECT "+userColumns+" FROM auth_sessions s JOIN auth_users u ON u.id=s.user_id"+userJoins+"WHERE s.token_hash=$1 AND s.expires_at>now() AND "+userAllowed,[hashToken(token)]);
 const u=r.rows[0];return !!u&&u.id===expected.id&&u.owner===expected.owner&&u.role===expected.role;
}
export async function memberStudent(c:Q,u:User){
 return (await c.query<{student_id:string}>("SELECT m.student_id FROM club_members m JOIN gym_entries e ON e.owner=m.owner AND e.id=m.student_id WHERE m.owner=$1 AND m.email=$2 AND m.enabled=1 AND e.payload::jsonb->>'kind'='student' AND COALESCE(e.payload::jsonb->>'demo','false')='false'",[u.owner,u.email])).rows[0]?.student_id;
}
export async function membership(c:Q,owner:string,studentId:string,lock=false){
 // Same lock order as the pre-existing renewal flow.
 const row=await c.query<{payload:string}>("SELECT payload FROM club_records WHERE owner=$1 AND id=$2"+(lock?" FOR UPDATE":""),[owner,"sub:"+studentId]);
 const sr=await c.query<{payload:string}>("SELECT payload FROM gym_entries WHERE owner=$1 AND id=$2"+(lock?" FOR UPDATE":""),[owner,studentId]);
 const student=sr.rows[0]?JSON.parse(sr.rows[0].payload) as Student:undefined;
 if(!student||student.kind!=="student"||student.demo)return null;
 const sub:Subscription|undefined=row.rows[0]?JSON.parse(row.rows[0].payload):undefined;
 const m=student.membership;
 const consistent=!sub||(sub.kind==="subscription"&&sub.studentId===studentId&&!!m&&m.due===sub.due&&m.status===sub.status&&Math.round(m.fee*100)===Math.round(sub.price*100));
 let period:string|undefined;
 if(sub&&sub.kind==="subscription"){
  const o=(await c.query<{payload:string}>("SELECT payload FROM club_records WHERE owner=$1 AND id=$2",[owner,sub.offerId])).rows[0];
  if(o){const offer=JSON.parse(o.payload) as Offer;if(offer.kind==="offer")period=offer.period}
 }
 return {student,sub,m,consistent,period};
}
