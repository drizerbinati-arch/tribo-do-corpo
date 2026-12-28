import {database} from "@/db/portable";
import {currentUser,sameOrigin} from "@/lib/portable-auth";
import {noticesFor,pushKeys,validPushEndpoint} from "@/lib/portal-notices-server";
import {z} from "zod";
const json=(v:unknown,status=200)=>Response.json(v,{status,headers:{"Cache-Control":"private, no-store"}});
async function scope(req:Request){
 const u=await currentUser(req);if(u?.role!=="student")return null;
 const m=await database().query("SELECT owner,student_id FROM club_members WHERE email=$1 AND enabled=1",[u.email]);
 return m.rowCount?{owner:m.rows[0].owner as string,studentId:m.rows[0].student_id as string,userId:u.id}:null;
}
export async function GET(req:Request){
 const s=await scope(req);if(!s)return json({error:"Acesso não autorizado."},403);
 const [notices,keys]=await Promise.all([noticesFor(s),pushKeys()]);
 return json({notices,publicKey:keys.public_key});
}
const subSchema=z.object({endpoint:z.string().max(4096).refine(validPushEndpoint),expirationTime:z.number().nullable().optional(),keys:z.object({p256dh:z.string().regex(/^[A-Za-z0-9_-]{87}$/),auth:z.string().regex(/^[A-Za-z0-9_-]{22}$/)})});
export async function POST(req:Request){
 if(!sameOrigin(req))return json({error:"Origem inválida."},403);
 const s=await scope(req);if(!s)return json({error:"Acesso não autorizado."},403);
 let b:any;try{b=await req.json()}catch{return json({error:"Dados inválidos."},400)}
 const db=database();
 if(b.action==="read"){
   const ids=z.array(z.string().max(600)).max(100).safeParse(b.ids);
   if(!ids.success)return json({error:"Dados inválidos."},400);
   const current=await noticesFor(s),allowed=ids.data.filter(id=>current.some(n=>n.id===id));
   await db.query("INSERT INTO portal_notice_reads(owner,student_id,notice_id) SELECT $1,$2,unnest($3::text[]) ON CONFLICT DO NOTHING",[s.owner,s.studentId,allowed]);
   return json({ok:true,notices:await noticesFor(s)});
 }
 if(b.action==="subscribe"){
   const valid=subSchema.safeParse(b.subscription);
   if(!valid.success)return json({error:"Serviço de notificações não suportado."},400);
   const v=valid.data;
   await db.query(`INSERT INTO portal_push_subscriptions(endpoint,owner,student_id,user_id,subscription)
     VALUES($1,$2,$3,$4,$5) ON CONFLICT(endpoint) DO UPDATE SET owner=EXCLUDED.owner,student_id=EXCLUDED.student_id,user_id=EXCLUDED.user_id,
     subscription=EXCLUDED.subscription,updated_at=now(),last_push_day=CASE WHEN portal_push_subscriptions.user_id=EXCLUDED.user_id AND portal_push_subscriptions.owner=EXCLUDED.owner AND portal_push_subscriptions.student_id=EXCLUDED.student_id THEN portal_push_subscriptions.last_push_day ELSE NULL END`,[v.endpoint,s.owner,s.studentId,s.userId,JSON.stringify(v)]);
   return json({ok:true});
 }
 if(b.action==="subscriptionStatus"){
   if(typeof b.endpoint!=="string"||b.endpoint.length>4096)return json({error:"Dados inválidos."},400);
   const exists=await db.query("SELECT 1 FROM portal_push_subscriptions WHERE endpoint=$1 AND owner=$2 AND student_id=$3 AND user_id=$4",[b.endpoint,s.owner,s.studentId,s.userId]);
   return json({subscribed:!!exists.rowCount});
 }
 if(b.action==="unsubscribe"){
   if(typeof b.endpoint!=="string"||b.endpoint.length>4096)return json({error:"Dados inválidos."},400);
   await db.query("DELETE FROM portal_push_subscriptions WHERE endpoint=$1 AND owner=$2 AND student_id=$3 AND user_id=$4",[b.endpoint,s.owner,s.studentId,s.userId]);
   return json({ok:true});
 }
 return json({error:"Ação inválida."},400);
}
