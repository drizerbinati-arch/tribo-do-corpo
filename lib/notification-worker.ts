import {database,initDb} from "@/db/portable";
import {academyClock} from "./appointments";
import {noticesFor,pushKeys,validPushEndpoint} from "./portal-notices-server";
import * as webpush from "web-push";
let running=false,started=false;
// A daily, generic digest prevents sensitive content appearing on a locked phone.
export async function notificationTick(now=new Date()){
 if(running)return;running=true;
 try{
   const {day,minute}=academyClock(now);if(minute<8*60||minute>=20*60)return;
   const url=new URL(process.env.APP_URL||"");if(url.protocol!=="https:")return;
   await initDb();
   const db=database();
   const rows=await db.query(`SELECT p.endpoint,p.owner,p.student_id,p.user_id,p.subscription
    FROM portal_push_subscriptions p JOIN auth_users u ON u.id=p.user_id AND u.role='student'
    JOIN club_members m ON m.email=u.email AND m.owner=p.owner AND m.student_id=p.student_id AND m.enabled=1
    WHERE (p.last_push_day IS NULL OR p.last_push_day<$1::date) ORDER BY p.last_push_day NULLS FIRST,p.endpoint`,[day]);
   const keys=await pushKeys();
   for(const p of rows.rows){
     try{
       if(!validPushEndpoint(p.endpoint))continue;
       const notices=await noticesFor({owner:p.owner,studentId:p.student_id,userId:p.user_id});
       if(!notices.some(n=>!n.read))continue;
       // Claim before sending. Multiple replicas cannot send the digest twice that day.
       const claim=await db.query("UPDATE portal_push_subscriptions SET last_push_day=$1::date WHERE endpoint=$2 AND user_id=$3 AND owner=$4 AND student_id=$5 AND (last_push_day IS NULL OR last_push_day<$1::date) RETURNING subscription",[day,p.endpoint,p.user_id,p.owner,p.student_id]);
       if(!claim.rowCount)continue;
       try{
         await webpush.sendNotification(claim.rows[0].subscription,JSON.stringify({title:"Tribo do Corpo",body:"Você tem novos lembretes. Abra seu aplicativo para conferir."}),{
           vapidDetails:{subject:url.origin,publicKey:keys.public_key,privateKey:keys.private_key},TTL:21600,timeout:8000
         });
       }catch(e){
         const status=(e as {statusCode?:number}).statusCode;
         if(status===404||status===410)await db.query("DELETE FROM portal_push_subscriptions WHERE endpoint=$1 AND user_id=$2 AND owner=$3 AND student_id=$4",[p.endpoint,p.user_id,p.owner,p.student_id]);
         // A tentativa é registrada no dia mesmo se a entrega for incerta; os avisos continuam no portal.
       }
     }catch{console.warn("[Tribo] Não foi possível processar um aviso.")}
   }
 }catch{console.warn("[Tribo] Serviço de lembretes temporariamente indisponível.")}
 finally{running=false}
}
export function startNotificationWorker(){
 if(started||!process.env.DATABASE_URL||process.env.NEXT_PHASE==="phase-production-build")return;started=true;
 const tick=()=>void notificationTick();
 setTimeout(tick,15000).unref();
 setInterval(tick,5*60*1000).unref();
}
