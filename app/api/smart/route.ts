import {isDeepStrictEqual} from "node:util";
import {randomUUID,randomBytes} from "node:crypto";
import {z} from "zod";
import {database,initDb} from "@/db/portable";
import {activeSession,memberStudent,lockAcademy} from "@/lib/academy-account";
import {sameOrigin,currentUser,hashPassword,hashToken} from "@/lib/portable-auth";
import {invite,terms,one,desk,logs,review,enroll,available,requireValue as need,snapshot,Problem,saveData,picture,sameOffer} from "@/lib/smart-server";
import {smartSchema,digits} from "@/lib/smart";
import {audit} from "@/lib/smart-audit";
import {today} from "@/lib/gym";
const reply=(v:unknown,status=200)=>Response.json(v,{status,headers:{"Cache-Control":"private, no-store","Referrer-Policy":"no-referrer"}});
const token=z.string().regex(/^[a-f0-9]{64}$/),id=z.string().uuid(),key=z.string().min(1).max(160);
const actions=z.discriminatedUnion("action",[
 z.object({action:z.literal("read"),token}),
 z.object({action:z.literal("submit"),token,data:smartSchema,email:z.string().trim().email().max(254).toLowerCase(),password:z.string().min(12).max(128),version:z.number().int(),offer:z.object({id:key,name:z.string(),period:z.string(),price:z.number().positive()}),contract:z.literal(true),privacy:z.literal(true),signature:z.string().trim().min(2)}),
 z.object({action:z.literal("terms"),contract:z.string().trim().min(25).max(14000),privacy:z.string().trim().min(25).max(14000),unit:z.string().trim().min(1).max(90),version:z.number().int()}),
 z.object({action:z.literal("issue"),due:z.string().date()}),
 z.object({action:z.literal("withdraw"),token}),
 z.object({action:z.literal("search"),text:z.string().max(60)}),
 z.object({action:z.literal("decide"),id,approve:z.boolean(),verified:z.boolean(),reason:z.string().trim().min(3).max(240)}),
 z.object({action:z.literal("photo"),student:key,stamp:token,photo:smartSchema.shape.photo}),
 z.object({action:z.literal("edit"),student:key,stamp:token,data:smartSchema,reason:z.string().trim().max(240).default("")})
]);
function failure(e:unknown){
 if(e instanceof Problem)return reply({error:e.message},e.status);
 if(e instanceof z.ZodError)return reply({error:"Verifique os campos, o CPF, o CEP, a assinatura e os dados de acesso."},422);
 if((e as {code?:string})?.code==="23505")return reply({error:"Cadastro ou pedido já existente. Confira com a recepção."},409);
 return reply({error:"Falha ao processar. Recarregue antes de tentar novamente."},500);
}
export async function GET(req:Request){
 try{
  const u=await currentUser(req);
  need(u&&u.role!=="teacher","Acesso restrito.",403);
  const db=database(),p=new URL(req.url).searchParams,o=u.owner;
  if(p.has("student")){
   const sid=key.parse(p.get("student")),admin=u.role==="admin";
   need(admin||await memberStudent(db,u)===sid,"Cadastro não encontrado.",404);
   const file=await snapshot(db,o,sid);
   const last=await one(db,"SELECT state,submitted FROM smart_requests WHERE owner=$1 AND student_id=$2 AND kind='update' ORDER BY submitted DESC LIMIT 1",[o,sid]);
   return reply({...file,last,history:admin&&!p.has("preview")?await logs(db,o,sid):[]});
  }
  need(u.role==="admin","Acesso restrito.",403);
  return reply(p.has("request")?(await review(db,o,id.parse(p.get("request")))).info:await desk(db,o));
 }catch(e){return failure(e)}
}
async function requestBody(req:Request){
 const stream=req.body?.getReader();need(stream,"Pedido vazio.",400);
 const decode=new TextDecoder();let size=0,raw="";
 for(;;){const {value,done}=await stream.read();if(done)break;
  size+=value.byteLength;need(size<=355000,"Formulário muito grande.",413);raw+=decode.decode(value,{stream:true});
 }
 try{return JSON.parse(raw+decode.decode())}catch{throw new Problem("Formulário inválido.",400)}
}
export async function POST(req:Request){
 if(!sameOrigin(req))return reply({error:"Origem inválida."},403);
 try{
  const a=actions.parse(await requestBody(req));await initDb();
  const db=database();
  if(a.action==="read")return reply((await invite(db,a.token)).config);
  const u=a.action==="submit"?null:await currentUser(req);
  if(a.action!=="submit")need(u&&(u.role==="admin"||u.role==="student"&&(a.action==="edit"||a.action==="photo")),"Acesso restrito.",403);
  const o=u?u.owner:(await invite(db,(a as {token:string}).token)).owner;
  if(a.action==="search"){
   const n=digits(a.text);if(n.length<4)return reply([]);
   const found=await db.query(`SELECT g.id FROM gym_entries g LEFT JOIN smart_profiles p ON g.owner=p.owner AND g.id=p.student_id
    LEFT JOIN relationship_contacts t ON g.owner=t.owner AND g.id=t.student_id
    WHERE g.owner=$1 AND (p.cpf=$2 OR position($2 in t.phone)>0)`,[o,n]);
   return reply(found.rows.map(r=>r.id));
  }
  const c=await db.connect();
  try{
   await c.query("BEGIN");await lockAcademy(c,o);
   if(u)need(await activeSession(c,req,u),"Entre novamente.",403);
   let result:unknown={ok:true};
   if(a.action==="terms"){
    const original=await terms(c,o);
    need(a.version===original.terms.version,"Condições alteradas. Atualize.");
    need(!await one(c,"SELECT 1 FROM smart_requests WHERE owner=$1 AND state='pending' AND kind='join'",[o]),"Analise as matrículas pendentes antes de alterar os termos.");
    await c.query(`INSERT INTO smart_terms(owner,contract,privacy,unit) VALUES($1,$2,$3,$4)
     ON CONFLICT(owner) DO UPDATE SET contract=excluded.contract,privacy=excluded.privacy,unit=excluded.unit,version=smart_terms.version+1`,[o,a.contract,a.privacy,a.unit]);
    await c.query("DELETE FROM smart_invites WHERE owner=$1",[o]);
   }else if(a.action==="issue"){
    const config=await terms(c,o);
    need(config.terms.version&&config.offers.length,"Configure os textos e pelo menos um plano ativo com valor.");
    need(a.due>=today(),"Escolha um vencimento inicial a partir de hoje.",422);
    const t=randomBytes(32).toString("hex");
    await c.query("DELETE FROM smart_invites WHERE owner=$1 AND (issuer=$2 OR expires_at<=now())",[o,u!.id]);
    const row=await one(c,"INSERT INTO smart_invites(owner,token_hash,version,due,issuer,expires_at) VALUES($1,$2,$3,$4,$5,now()+interval '30 minutes') RETURNING expires_at",[o,hashToken(t),config.terms.version,a.due,u!.id]);
    result={token:t,expires:row.expires_at,origin:new URL(process.env.APP_URL||req.url).origin};
   }else if(a.action==="withdraw"){
    await c.query("DELETE FROM smart_invites WHERE owner=$1 AND token_hash=$2",[o,hashToken(a.token)]);
   }else if(a.action==="submit"){
    const {config}=await invite(c,a.token,true);
    const s=a.data,p=config.offers.find(p=>sameOffer(p,a.offer));
    need(config.version===a.version&&p,"O plano mudou. Reabra o convite.");
    need(s.name===a.signature&&s.cpf&&s.phone&&s.birth&&s.goal&&s.experience&&s.health.every(Boolean),"Preencha os dados pessoais, objetivos, perguntas e assinatura.",422);
    await available(c,o,a.email,s.cpf);
    s.address={...s.address,code:"",since:""};s.photo=await picture(s.photo);
    const uuid=randomUUID();
    await c.query(`INSERT INTO smart_requests(owner,id,kind,data,email,password_hash,offer,due,version) VALUES($1,$2,'join',$3::jsonb,$4,$5,$6::jsonb,$7,$8)`,[o,uuid,JSON.stringify(s),a.email,hashPassword(a.password),JSON.stringify(p),config.due,config.version]);
    await c.query("DELETE FROM smart_invites WHERE token_hash=$1",[hashToken(a.token)]);
    await audit(c,o,null,"visitor","Matrícula recebida",{},{},"",uuid);
    result={protocol:uuid.slice(0,8).toUpperCase()};
   }else if(a.action==="edit"||a.action==="photo"){
    const admin=u!.role==="admin",sid=a.student;
    need(admin||await memberStudent(c,u!)===sid,"Cadastro não encontrado.",404);
    const now=await snapshot(c,o,sid,true);
    need(now.stamp===a.stamp,"Cadastro atualizado em outra tela. Recarregue antes de editar.");
    const s=a.action==="photo"?{...now.data,photo:a.photo}:a.data;
    const reason=a.action==="photo"?(a.photo?"Atualizar foto de perfil":"Remover foto de perfil"):a.reason;
    s.address.code=now.data.address.code;s.address.since=now.data.address.since;
    if(s.photo!==now.data.photo)s.photo=await picture(s.photo);
    need(!isDeepStrictEqual(s,now.data),"Nenhum dado foi alterado.",422);
    if(admin){
     need(reason.length>=3,"Informe o motivo.",422);
     await saveData(c,o,sid,s,now.data);await audit(c,o,sid,u!.id,"Cadastro atualizado",now.data,s,reason);
    }else{
     const uuid=randomUUID();
     await c.query("INSERT INTO smart_requests(owner,id,student_id,actor,kind,data,base) VALUES($1,$2,$3,$4,'update',$5::jsonb,$6)",[o,uuid,sid,u!.id,JSON.stringify(s),now.stamp]);
     await audit(c,o,sid,u!.id,"Alteração solicitada",now.data,s,"",uuid);
    }
   }else if(a.action==="decide"){
    let sid:string|null=null;
    const {q,info}=await review(c,o,a.id,true);
    if(a.approve){
     need(a.verified,"Confirme a identidade e os dados.",422);
     if(q.actor)need(await one(c,`SELECT 1 FROM auth_users u JOIN club_members m ON m.email=u.email WHERE u.id=$1 AND m.owner=$2 AND m.student_id=$3 AND m.enabled=1 FOR SHARE OF m`,[q.actor,o,q.student_id]),"Vínculo alterado. Recuse e peça novo envio.");
     const saved=await enroll(c,o,u!.id,a.id);sid=saved.sid;
     await audit(c,o,sid,u!.id,q.kind==="join"?"Matrícula aprovada":"Alteração aprovada",saved.before||{},saved.data,a.reason,a.id);
    }else{
     sid=q.student_id;
     await audit(c,o,sid,u!.id,q.kind==="join"?"Matrícula recusada":"Alteração recusada",info.before||{},q.data,a.reason,a.id);
    }
    await c.query(`UPDATE smart_requests SET state=$3,reviewer=$4,reviewed=now(),reason=$5,student_id=$6,
       data=NULL,email=NULL,password_hash=NULL,offer=NULL WHERE owner=$1 AND id=$2`,[o,a.id,a.approve?"approved":"rejected",u!.id,a.reason,sid]);
    result={approved:a.approve,student:sid};
   }
   await c.query("COMMIT");return reply(result);
  }catch(e){await c.query("ROLLBACK");throw e}finally{c.release()}
 }catch(e){return failure(e)}
}
