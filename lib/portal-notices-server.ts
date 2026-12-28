import {database} from "@/db/portable";
import {academyClock} from "./appointments";
import {buildNotices,evolutionNotices,rewardNotices,type NoticeAppointment} from "./portal-notices";
import {evolutionConfig,evolutionState,evolutionHistory} from "./evolution-server";
import {summarizeEvolution} from "./evolution";
import type {Entry} from "./gym";
import type {Subscription} from "./club";
import * as webpush from "web-push";
export type NoticeOwner={owner:string;studentId:string;userId:string};
export async function noticesFor(s:NoticeOwner){
 const db=database(),{day,minute}=academyClock();
 const [entries,subs,appointments,reads,config,state,history,rewards]=await Promise.all([
   db.query("SELECT payload FROM gym_entries WHERE owner=$1 AND payload::jsonb->>'studentId'=$2 AND payload::jsonb->>'kind' IN ('plan','session','assessment','checkin')",[s.owner,s.studentId]),
   db.query("SELECT payload FROM club_records WHERE owner=$1 AND payload::jsonb->>'kind'='subscription' AND payload::jsonb->>'studentId'=$2 LIMIT 1",[s.owner,s.studentId]),
   db.query<NoticeAppointment>("SELECT id,day::text,start_min AS start,end_min AS end,kind,status,version FROM gym_appointments WHERE owner=$1 AND student_id=$2 AND day>=$3::date AND status IN ('scheduled','confirmed')",[s.owner,s.studentId,day]),
   db.query("SELECT notice_id FROM portal_notice_reads WHERE owner=$1 AND student_id=$2",[s.owner,s.studentId]),
   evolutionConfig(s.owner),evolutionState(s.owner,s.studentId),evolutionHistory(s.owner,s.studentId),
   db.query("SELECT id::text,title,status,version,updated_day::text AS day FROM rewards_redemptions WHERE owner=$1 AND student_id=$2 AND status<>'requested' ORDER BY updated_at DESC LIMIT 100",[s.owner,s.studentId])
 ]);
 const data=entries.rows.map(r=>JSON.parse(r.payload) as Entry);
 const evolution=evolutionNotices(summarizeEvolution(data,state,config.rules,day),history.find(e=>e.version===state.version),day);
 return buildNotices(data,subs.rows[0]?JSON.parse(subs.rows[0].payload) as Subscription:undefined,appointments.rows,day,minute,new Set(reads.rows.map(r=>r.notice_id)),[...evolution,...rewardNotices(rewards.rows,day)]);
}
export async function pushKeys(){
 const db=database();
 const existing=await db.query("SELECT public_key,private_key FROM portal_push_keys WHERE singleton");
 if(existing.rowCount)return existing.rows[0] as {public_key:string;private_key:string};
 const keys=webpush.generateVAPIDKeys();
 await db.query("INSERT INTO portal_push_keys(singleton,public_key,private_key) VALUES(true,$1,$2) ON CONFLICT DO NOTHING",[keys.publicKey,keys.privateKey]);
 return (await db.query("SELECT public_key,private_key FROM portal_push_keys WHERE singleton")).rows[0] as {public_key:string;private_key:string};
}
// Restrict outgoing requests to known browser push services; never proxy an arbitrary URL.
export function validPushEndpoint(endpoint:string){
 try{
   const u=new URL(endpoint),host=u.hostname.toLowerCase();
   const apple=host==="web.push.apple.com"||host.endsWith(".web.push.apple.com");
   return endpoint.length<=4096&&u.protocol==="https:"&&!u.username&&!u.password&&!u.port&&!u.hash&&
    (host==="fcm.googleapis.com"||host==="updates.push.services.mozilla.com"||apple||host.endsWith(".notify.windows.com"));
 }catch{return false}
}
