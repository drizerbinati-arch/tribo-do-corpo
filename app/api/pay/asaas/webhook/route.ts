import {database,initDb} from "@/db/portable";
import {asaasConfig,paymentId,validWebhookToken} from "@/lib/asaas-config";
import {z} from "zod";
export const runtime="nodejs";
const json=(v:unknown,status=200)=>Response.json(v,{status,headers:{"Cache-Control":"no-store"}});
const event=z.object({id:z.string().min(1).max(250),event:z.string().regex(/^PAYMENT_[A-Z_]{1,90}$/),payment:z.object({id:z.string().regex(paymentId),externalReference:z.string().max(200).nullish()})});
export async function POST(req:Request){
 const cfg=asaasConfig();if(!cfg)return json({ok:false},503);
 if(!validWebhookToken(req.headers.get("asaas-access-token"),cfg.token))return json({ok:false},401);
 let body:unknown;try{if(Number(req.headers.get("content-length")||0)>262144)return json({ok:false},413);const raw=await req.text();if(raw.length>262144)return json({ok:false},413);body=JSON.parse(raw)}catch{return json({ok:false},400)}
 const p=event.safeParse(body);
 // Webhook configuration should contain payment events only.
 if(!p.success)return json({ok:false},400);
 await initDb();const c=await database().connect();
 try{
  await c.query("BEGIN");
  const r=await c.query("INSERT INTO pay_asaas_webhooks(owner,mode,event_id,event_type,remote_id,external_ref) VALUES($1,$2,$3,$4,$5,$6) ON CONFLICT DO NOTHING",[cfg.owner,cfg.mode,p.data.id,p.data.event,p.data.payment.id,p.data.payment.externalReference||null]);
  if(r.rowCount)await c.query("UPDATE pay_asaas_jobs SET next_run=now(),request_version=request_version+1 WHERE owner=$1 AND mode=$2 AND (remote_id=$3 OR (remote_id IS NULL AND external_ref=$4))",[cfg.owner,cfg.mode,p.data.payment.id,p.data.payment.externalReference||null]);
  await c.query("COMMIT");return json({ok:true});
 }catch{await c.query("ROLLBACK");return json({ok:false},503)}finally{c.release()}
}
