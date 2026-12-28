import {randomBytes} from "node:crypto";
import type {PoolClient} from "pg";
import {cookie,hashToken,userColumns,userJoins,userAllowed,type User} from "@/lib/portable-auth";

export const FLOW_COOKIE="tribo_passkey_flow";
export const PASSKEY_LIMIT=10;
export const challengeSeconds=300;
export function passkeyConfig(){
 try{
  const url=new URL(process.env.APP_URL||"");
  if(url.username||url.password||!(url.protocol==="https:"||(url.protocol==="http:"&&url.hostname==="localhost"&&process.env.NODE_ENV!=="production")))return null;
  return {origin:url.origin,rpID:url.hostname,rpName:"Tribo do Corpo Academia",secure:url.protocol==="https:"};
 }catch{return null}
}
export function flowCookie(token:string,secure:boolean){
 return FLOW_COOKIE+"="+token+"; Path=/api/passkeys; HttpOnly; SameSite=Strict; Max-Age="+challengeSeconds+(secure?"; Secure":"");
}
export const newFlow=()=>randomBytes(32).toString("hex");
export function flowHash(req:Request){const token=cookie(req,FLOW_COOKIE);return /^[a-f0-9]{64}$/.test(token)?hashToken(token):null}
export function sessionHash(req:Request){const token=cookie(req,"tribo_session");return /^[a-f0-9]{64}$/.test(token)?hashToken(token):null}
export function credentialId(id:unknown):id is string{return typeof id==="string"&&/^[A-Za-z0-9_-]{1,1400}$/.test(id)}
export function sameClientOrigin(response:unknown,origin:string){
 try{
  const r=response as {response:{clientDataJSON:string}};
  if(typeof r.response.clientDataJSON!=="string"||r.response.clientDataJSON.length>16000)return false;
  const data=JSON.parse(Buffer.from(r.response.clientDataJSON,"base64url").toString("utf8"));
  return data.origin===origin&&data.crossOrigin!==true&&(!data.topOrigin||data.topOrigin===origin);
 }catch{return false}
}
export async function activeAccount(client:PoolClient,id:string,session?:string|null){
 const values=session===undefined?[id]:[id,session];
 const join=session===undefined?"":" JOIN auth_sessions s ON s.user_id=u.id ";
 const where=session===undefined?"":" AND s.token_hash=$2 AND s.expires_at>now()";
 const r=await client.query<User>("SELECT "+userColumns+" FROM auth_users u"+join+userJoins+" WHERE u.id=$1 AND "+userAllowed+where,values);
 return r.rows[0];
}
