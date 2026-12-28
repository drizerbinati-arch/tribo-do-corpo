import {database,initDb} from "@/db/portable";
import {hashToken} from "@/lib/portable-auth";
import {lockAcademy} from "@/lib/academy-account";
import {accessCode} from "@/lib/tribo-access";
import {consumeAccess,recordAccess} from "@/lib/tribo-access-server";
import {z} from "zod";
export const runtime="nodejs";
const json=(v:unknown,status=200)=>Response.json(v,{status,headers:{"Cache-Control":"no-store","Referrer-Policy":"no-referrer"}});
const bodySchema=z.object({code:accessCode});
export async function POST(req:Request){
 // Dedicated machine-to-machine endpoint; browser cookies are never accepted.
 const token=req.headers.get("authorization")?.match(/^Bearer (TD1-[a-f0-9]{64})$/)?.[1];
 if(!token)return json({allowed:false,reason:"unauthorized"},401);
 const length=Number(req.headers.get("content-length")||"0");if(length>1024)return json({allowed:false,reason:"invalid"},400);
 let payload:unknown;try{const s=await req.text();if(s.length>1024)throw Error();payload=JSON.parse(s)}catch{return json({allowed:false,reason:"invalid"},400)}
 const parsed=bodySchema.safeParse(payload);if(!parsed.success)return json({allowed:false,reason:"invalid"},400);
 await initDb();
 const hash=hashToken(token),db=database(),d=(await db.query<{owner:string;id:string}>("SELECT owner,id::text FROM access_devices WHERE token_hash=$1 AND enabled",[hash])).rows[0];
 if(!d)return json({allowed:false,reason:"unauthorized"},401);
 const c=await db.connect();
 try{
  await c.query("BEGIN");await lockAcademy(c,d.owner);
  const device=(await c.query<{id:string;direction:"entry"|"exit";limited:boolean}>("SELECT id::text,direction,COALESCE(last_seen_at>now()-interval '1 second',false) AS limited FROM access_devices WHERE owner=$1 AND id=$2 AND token_hash=$3 AND enabled FOR UPDATE",[d.owner,d.id,hash])).rows[0];
  if(!device){await c.query("ROLLBACK");return json({allowed:false,reason:"unauthorized"},401)}
  if(device.limited){await c.query("ROLLBACK");return json({allowed:false,reason:"rateLimit"},429)}
  await c.query("UPDATE access_devices SET last_seen_at=now() WHERE owner=$1 AND id=$2",[d.owner,d.id]);
  const sid=await consumeAccess(c,d.owner,parsed.data.code);
  const result=await recordAccess(c,{owner:d.owner,studentId:sid,direction:device.direction,source:"device",deviceId:d.id});
  await c.query("COMMIT");
  // No student data or credential in device response.
  return json({allowed:result.allowed,reason:result.reason,direction:result.direction,at:result.at});
 }catch{await c.query("ROLLBACK");return json({allowed:false,reason:"unavailable"},503)}finally{c.release()}
}
