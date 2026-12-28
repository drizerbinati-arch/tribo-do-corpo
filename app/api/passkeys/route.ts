import {randomBytes} from "node:crypto";
import {generateRegistrationOptions,verifyRegistrationResponse,generateAuthenticationOptions,verifyAuthenticationResponse,type RegistrationResponseJSON,type AuthenticationResponseJSON,type AuthenticatorTransport} from "@simplewebauthn/server";
import {database,initDb} from "@/db/portable";
import {currentUser,sameOrigin,verifyPassword,attemptDelay,hashToken,createSession,cookieHeader,cookie} from "@/lib/portable-auth";
import {activeAccount,passkeyConfig,flowHash,flowCookie,FLOW_COOKIE,newFlow,sessionHash,credentialId,sameClientOrigin,PASSKEY_LIMIT,challengeSeconds} from "@/lib/passkeys";
import type {PoolClient} from "pg";

export const runtime="nodejs";
const json=(v:unknown,status=200,headers:Record<string,string>={})=>Response.json(v,{status,headers:{"Cache-Control":"private, no-store",...headers}});
const fail=(message="Não foi possível confirmar a chave de acesso. Tente novamente ou use a senha.",status=400)=>json({error:message},status);
const invalid=()=>fail("Chave de acesso não confirmada. Use sua senha ou tente novamente.",401);
const expired=()=>fail("Solicitação expirada. Inicie novamente.",409);
type Challenge={challenge:string;user_id:string|null;session_hash:string|null;label:string|null};
type Key={id:string;user_id:string;public_key:string;counter:number;transports:AuthenticatorTransport[];handle:string};
async function consume(req:Request,kind:string){
 const hash=flowHash(req);if(!hash)return null;
 const r=await database().query<Challenge>("DELETE FROM auth_passkey_challenges WHERE flow_hash=$1 AND kind=$2 AND expires_at>now() RETURNING challenge,user_id,session_hash,label",[hash,kind]);
 return r.rows[0]||null;
}
async function inTransaction(fn:(c:PoolClient)=>Promise<Response>){
 const c=await database().connect();try{await c.query("BEGIN");const result=await fn(c);await c.query(result.ok?"COMMIT":"ROLLBACK");return result}catch(e){await c.query("ROLLBACK");throw e}finally{c.release()}
}
async function lockedAccount(c:PoolClient,id:string){
 return (await c.query<{password_hash:string}>("SELECT password_hash FROM auth_users WHERE id=$1 FOR UPDATE",[id])).rows[0];
}
async function issue(req:Request,c:PoolClient,kind:string,challenge:string,secure:boolean,userId?:string,session?:string,label?:string){
 const previous=flowHash(req),token=previous?cookie(req,FLOW_COOKIE):newFlow();
 await c.query("DELETE FROM auth_passkey_challenges WHERE expires_at<=now()");
 if(previous)await c.query("DELETE FROM auth_passkey_challenges WHERE flow_hash=$1",[previous]);
 // Um único cadastro pendente por sessão.
 if(session)await c.query("DELETE FROM auth_passkey_challenges WHERE session_hash=$1 AND kind='registration'",[session]);
 await c.query("INSERT INTO auth_passkey_challenges(flow_hash,kind,challenge,user_id,session_hash,label,expires_at) VALUES($1,$2,$3,$4,$5,$6,now()+$7*interval '1 second')",[hashToken(token),kind,challenge,userId||null,session||null,label||null,challengeSeconds]);
 return {"Set-Cookie":flowCookie(token,secure)};
}
export async function GET(req:Request){
 const u=await currentUser(req);if(!u)return fail("Entre para continuar.",401);
 const config=passkeyConfig();
 const r=await database().query("SELECT id,label,device_type AS \"deviceType\",backed_up AS \"backedUp\",created_at AS \"createdAt\",last_used_at AS \"lastUsedAt\" FROM auth_passkeys WHERE user_id=$1 ORDER BY created_at DESC",[u.id]);
 return json({keys:r.rows,origin:config?.origin||null,limit:PASSKEY_LIMIT});
}
export async function POST(req:Request){
 const config=passkeyConfig();
 if(!config)return fail("A biometria precisa de APP_URL com HTTPS.",503);
 if(!sameOrigin(req)||req.headers.get("origin")!==config.origin)return fail("Abra o portal pelo endereço "+config.origin+".",403);
 let b:Record<string,unknown>;
 try{if(Number(req.headers.get("content-length"))>65536)return fail("Solicitação muito grande.",413);const raw=await req.text();if(raw.length>65536)return fail("Solicitação muito grande.",413);b=JSON.parse(raw);if(!b||typeof b!=="object"||Array.isArray(b))return fail("Dados inválidos.")}catch{return fail("Dados inválidos.")}
 try{
  await initDb();
  if(b.action==="authenticateOptions"){
   const previous=flowHash(req);
   if(previous){const delay=await attemptDelay("passkey-flow:"+previous);if(delay)return json({error:"Aguarde alguns minutos antes de tentar novamente."},429,{"Retry-After":String(delay)})}
   const options=await generateAuthenticationOptions({rpID:config.rpID,timeout:120000,userVerification:"required",allowCredentials:[]});
   return await inTransaction(async c=>json({options},200,await issue(req,c,"authentication",options.challenge,config.secure)));
  }
  if(b.action==="authenticateVerify"){
   const challenge=await consume(req,"authentication");if(!challenge)return expired();
   const response=b.response as AuthenticationResponseJSON;
   if(!response||!credentialId(response.id)||response.id!==response.rawId||!credentialId(response.response?.userHandle)||!sameClientOrigin(response,config.origin))return invalid();
   const found=(await database().query<{user_id:string}>("SELECT user_id FROM auth_passkeys WHERE id=$1",[response.id])).rows[0];if(!found)return invalid();
   return await inTransaction(async c=>{
    if(!await lockedAccount(c,found.user_id))return invalid();
    const u=await activeAccount(c,found.user_id);if(!u)return invalid();
    const k=(await c.query<Key>("SELECT k.id,k.user_id,k.public_key,k.counter,k.transports,h.handle FROM auth_passkeys k JOIN auth_passkey_users h ON h.user_id=k.user_id WHERE k.id=$1 AND k.user_id=$2 FOR UPDATE OF k",[response.id,u.id])).rows[0];
    if(!k||response.response.userHandle!==k.handle)return invalid();
    let result;try{result=await verifyAuthenticationResponse({response,expectedChallenge:challenge.challenge,expectedOrigin:config.origin,expectedRPID:config.rpID,credential:{id:k.id,publicKey:new Uint8Array(Buffer.from(k.public_key,"base64url")),counter:Number(k.counter),transports:k.transports},requireUserVerification:true})}catch{return invalid()}
    if(!result.verified||!result.authenticationInfo.userVerified)return invalid();
    const info=result.authenticationInfo;
    await c.query("UPDATE auth_passkeys SET counter=$1,device_type=$2,backed_up=$3,last_used_at=now() WHERE id=$4",[info.newCounter,info.credentialDeviceType,info.credentialBackedUp,k.id]);
    await c.query("DELETE FROM auth_attempts WHERE subject=$1",["passkey-flow:"+flowHash(req)]);
    return json({role:u.role},200,{"Set-Cookie":cookieHeader(await createSession(u,c))});
   });
  }
  const u=await currentUser(req),session=sessionHash(req);
  if(!u||!session)return fail("Entre com sua senha para gerenciar as chaves.",401);
  if(b.action==="registerOptions"||b.action==="remove"){
   const password=typeof b.password==="string"?b.password:"";
   if(!password||password.length>128)return fail("Confirme sua senha atual.");
   const subject="passkey-manage:"+u.id;
   const delay=await attemptDelay(subject);if(delay)return json({error:"Aguarde alguns minutos antes de tentar novamente."},429,{"Retry-After":String(delay)});
   return await inTransaction(async c=>{
    const account=await lockedAccount(c,u.id);
    if(!account||!await activeAccount(c,u.id,session))return fail("Sessão expirada.",401);
    if(!verifyPassword(password,account.password_hash))return fail("Senha atual incorreta.",400);
    await c.query("DELETE FROM auth_attempts WHERE subject=$1",[subject]);
    if(b.action==="remove"){
     if(!credentialId(b.id))return fail("Chave inválida.");
     const result=await c.query("DELETE FROM auth_passkeys WHERE id=$1 AND user_id=$2",[b.id,u.id]);
     if(!result.rowCount)return fail("Chave não encontrada.",404);
     await c.query("DELETE FROM auth_passkey_challenges WHERE user_id=$1",[u.id]);
     await c.query("DELETE FROM auth_sessions WHERE user_id=$1 AND token_hash<>$2",[u.id,session]);
     return json({ok:true});
    }
    const label=typeof b.label==="string"?b.label.trim():"";
    if(!label||label.length>80)return fail("Informe um nome para a chave (até 80 caracteres).");
    const keys=(await c.query<{id:string;transports:AuthenticatorTransport[]}>("SELECT id,transports FROM auth_passkeys WHERE user_id=$1",[u.id])).rows;
    if(keys.length>=PASSKEY_LIMIT)return fail("Limite de chaves atingido.",409);
    await c.query("INSERT INTO auth_passkey_users(user_id,handle) VALUES($1,$2) ON CONFLICT(user_id) DO NOTHING",[u.id,randomBytes(32).toString("base64url")]);
    const handle=(await c.query<{handle:string}>("SELECT handle FROM auth_passkey_users WHERE user_id=$1",[u.id])).rows[0].handle;
    const options=await generateRegistrationOptions({rpName:config.rpName,rpID:config.rpID,userID:new Uint8Array(Buffer.from(handle,"base64url")),userName:u.email,userDisplayName:u.name,timeout:120000,attestationType:"none",excludeCredentials:keys,authenticatorSelection:{residentKey:"required",userVerification:"required",authenticatorAttachment:"platform"},supportedAlgorithmIDs:[-7,-257]});
    return json({options},200,await issue(req,c,"registration",options.challenge,config.secure,u.id,session,label));
   });
  }
  if(b.action==="registerVerify"){
   const challenge=await consume(req,"registration");if(!challenge||challenge.user_id!==u.id||challenge.session_hash!==session)return expired();
   const response=b.response as RegistrationResponseJSON;
   if(!response||!credentialId(response.id)||response.id!==response.rawId||!sameClientOrigin(response,config.origin))return invalid();
   return await inTransaction(async c=>{
    if(!await lockedAccount(c,u.id)||!await activeAccount(c,u.id,session))return fail("Sessão expirada.",401);
    const count=(await c.query<{n:number}>("SELECT count(*) AS n FROM auth_passkeys WHERE user_id=$1",[u.id])).rows[0].n;
    if(Number(count)>=PASSKEY_LIMIT)return fail("Limite de chaves atingido.",409);
    let result;try{result=await verifyRegistrationResponse({response,expectedChallenge:challenge.challenge,expectedOrigin:config.origin,expectedRPID:config.rpID,requireUserPresence:true,requireUserVerification:true,supportedAlgorithmIDs:[-7,-257]})}catch{return invalid()}
    if(!result.verified||!result.registrationInfo?.userVerified)return invalid();
    const info=result.registrationInfo,cred=info.credential;
    const inserted=await c.query("INSERT INTO auth_passkeys(id,user_id,label,public_key,counter,transports,device_type,backed_up) VALUES($1,$2,$3,$4,$5,$6::jsonb,$7,$8) ON CONFLICT(id) DO NOTHING",[cred.id,u.id,challenge.label||"Meu dispositivo",Buffer.from(cred.publicKey).toString("base64url"),cred.counter,JSON.stringify(cred.transports||[]),info.credentialDeviceType,info.credentialBackedUp]);
    if(!inserted.rowCount)return fail("Esta chave já foi cadastrada.",409);
    return json({ok:true});
   });
  }
  return fail("Operação inválida.");
 }catch{ return fail("Não foi possível concluir a operação. Tente novamente.",500); }
}
