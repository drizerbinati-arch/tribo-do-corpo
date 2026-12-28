import {database,initDb} from "@/db/portable";
import {hashToken} from "@/lib/portable-auth";
export const runtime="nodejs";
const json=(v:unknown,status=200)=>Response.json(v,{status,headers:{"Cache-Control":"no-store","Referrer-Policy":"no-referrer"}});
export async function POST(req:Request){
 const token=req.headers.get("authorization")?.match(/^Bearer (TD1-[a-f0-9]{64})$/)?.[1];
 if(!token)return json({ok:false},401);
 try{
  await initDb();const db=database();
  // Heartbeat only: no student, no release decision, no visit side effect.
  const row=(await db.query<{direction:string;at:string}>(`UPDATE access_devices SET last_heartbeat_at=now()
   WHERE token_hash=$1 AND enabled AND (last_heartbeat_at IS NULL OR last_heartbeat_at<=now()-interval '5 seconds')
   RETURNING direction,last_heartbeat_at AS at`,[hashToken(token)])).rows[0];
  if(row)return json({ok:true,direction:row.direction,at:row.at,protocol:1});
  const exists=await db.query("SELECT 1 FROM access_devices WHERE token_hash=$1 AND enabled",[hashToken(token)]);
  return json({ok:false},exists.rowCount?429:401);
 }catch{return json({ok:false},503)}
}
