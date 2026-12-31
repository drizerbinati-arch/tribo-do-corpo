import {randomBytes,randomUUID} from "node:crypto";
import sharp from "sharp";
import {z} from "zod";
import {database} from "@/db/portable";
import {currentUser,sameOrigin,hashToken} from "@/lib/portable-auth";
import {activeSession,lockAcademy,memberStudent} from "@/lib/academy-account";
import {today,type Machine} from "@/lib/gym";
import {answer,missions,studio,screenData,noStore,Reject} from "@/lib/studio-server";
const machine=z.string().min(1).max(160),version=z.number().int().nonnegative(),date=z.string().date();
const order=z.string().uuid(),text=z.string().trim().min(3).max(500);
const request=z.discriminatedUnion("action",[
 z.object({action:z.literal("consent"),enabled:z.boolean(),alias:z.string().trim().max(22)}),
 z.object({action:z.literal("interval"),machine,hours:z.number().int().min(0).max(50000)}),
 z.object({action:z.literal("open"),machine,kind:z.enum(["preventive","defect"]),due:date,note:text,photo:z.string().max(1500000).optional()}),
 z.object({action:z.literal("block"),machine,order}),
 z.object({action:z.literal("close"),machine,order,resolution:text,cents:z.number().int().min(0).max(999999999),supplier:z.string().trim().max(100),next:date.nullable()}),
 z.object({action:z.literal("screen"),theme:z.enum(["dark","light","auto"]).optional(),notice:z.string().trim().max(155),promo:z.string().trim().max(105),map:z.boolean(),version}),
 z.object({action:z.literal("pair"),version}),
 z.object({action:z.literal("revoke"),version})
]);
function failure(e:unknown){
 if(e instanceof Reject)return answer({error:e.message},e.status);
 if((e as {code?:string}).code==="23505")return answer({error:"Já existe uma ordem aberta. Atualize a página."},409);
 console.error("Tribo Smart", (e as {code?:string}).code);
 return answer({error:"Não foi possível concluir. Atualize e tente novamente."},500);
}
export async function GET(req:Request){
 try{
  const u=await currentUser(req);if(!u)return answer({error:"Entre novamente."},401);
  const p=new URL(req.url).searchParams;
  if(u.role==="student")return answer(await missions(u));
  if(u.role!=="admin")return answer({error:"Acesso restrito."},403);
  if(p.has("photo")){
   const id=order.safeParse(p.get("photo"));if(!id.success)return answer({},404);
   const photo=(await database().query("SELECT photo FROM studio_service WHERE owner=$1 AND id=$2",[u.owner,id.data])).rows[0]?.photo;
   if(!photo)return answer({},404);
   return new Response(new Uint8Array(photo),{headers:{...noStore,"Content-Type":"image/webp","X-Content-Type-Options":"nosniff"}});
  }
  if(p.has("screen")){
   const settings=(await database().query("SELECT notice,promo,show_map,theme FROM studio_screen WHERE owner=$1",[u.owner])).rows[0];
   return answer(await screenData(u.owner,settings??{notice:"",promo:"",show_map:false}));
  }
  const days=Number(p.get("days"));
  return answer(await studio(u,[7,30,90].includes(days)?days:30));
 }catch(e){return failure(e)}
}
export async function POST(req:Request){
 if(!sameOrigin(req))return answer({error:"Origem inválida."},403);
 const user=await currentUser(req);if(!user)return answer({error:"Entre novamente."},401);
 if(user.role==="teacher")return answer({error:"Acesso restrito."},403);
 if(Number(req.headers.get("content-length"))>1600000)return answer({error:"Arquivo grande demais."},413);
 const parsed=request.safeParse(await req.json().catch(()=>null));
 if(!parsed.success)return answer({error:"Confira as datas, medidas e os campos obrigatórios."},422);
 const b=parsed.data,o=user.owner;
 if((user.role==="student")!==(b.action==="consent"))return answer({error:"Ação não permitida."},403);
 if(["pair","revoke"].includes(b.action)&&!user.isOwner)return answer({error:"Somente o titular pode parear telas."},403);
 let photo:Buffer|null=null;
 if(b.action==="open"&&b.photo){
  try{
   if(!/^data:image\/(jpeg|png|webp);base64,/.test(b.photo))throw Error();
   const image=sharp(Buffer.from(b.photo.split(",")[1],"base64"),{limitInputPixels:16000000});
   if(!["jpeg","png","webp"].includes((await image.metadata()).format||""))throw Error();
   photo=await image.rotate().resize(1280,1280,{fit:"inside",withoutEnlargement:true}).webp({quality:78}).toBuffer();
  }catch{return answer({error:"Use uma foto JPEG, PNG ou WebP válida."},422)}
 }
 const db=await database().connect();
 try{
  await db.query("BEGIN");await lockAcademy(db,o);
  if(!await activeSession(db,req,user))throw new Reject("Sessão expirada.",401);
  let entity="",token="";
  if(b.action==="consent"){
   const sid=await memberStudent(db,user);if(!sid)throw new Reject("Vínculo inativo.",403);
   if(b.enabled&&!/^[\p{L}\d][\p{L}\d ._-]{1,21}$/u.test(b.alias))throw new Reject("Escolha um apelido de 2 a 22 caracteres, sem e-mail ou símbolos.",422);
   await db.query(`INSERT INTO studio_consent(owner,student_id,user_id,alias,enabled) VALUES($1,$2,$3,$4,$5)
    ON CONFLICT(owner,student_id) DO UPDATE SET alias=EXCLUDED.alias,enabled=EXCLUDED.enabled,user_id=EXCLUDED.user_id,updated_at=now()`,[o,sid,user.id,b.enabled?b.alias:"",b.enabled]);
   entity=b.enabled?"opt-in":"opt-out";
  }else if("version" in b){
   await db.query("INSERT INTO studio_screen(owner) VALUES($1) ON CONFLICT DO NOTHING",[o]);
   if(b.action==="pair")token=randomBytes(32).toString("hex");
   const written=b.action==="screen"?
    await db.query("UPDATE studio_screen SET notice=$3,promo=$4,show_map=$5,theme=COALESCE($6::text,theme),version=version+1 WHERE owner=$1 AND version=$2",[o,b.version,b.notice,b.promo,b.map,b.theme??null]):
    await db.query("UPDATE studio_screen SET digest=$3,version=version+1 WHERE owner=$1 AND version=$2",[o,b.version,token?hashToken(token):null]);
   if(!written.rowCount)throw new Reject("Outra pessoa alterou a tela. Atualize antes de editar.");
   entity="tv";
  }else{
   const item=(await db.query("SELECT payload FROM gym_entries WHERE owner=$1 AND id=$2 AND payload::jsonb->>'kind'='machine' FOR UPDATE",[o,b.machine])).rows[0];
   if(!item)throw new Reject("Aparelho não encontrado.",404);
   const m=JSON.parse(item.payload) as Machine;
   entity=m.id;
   if(b.action==="interval"){
    await db.query("INSERT INTO studio_interval(owner,machine,hours) VALUES($1,$2,$3) ON CONFLICT(owner,machine) DO UPDATE SET hours=EXCLUDED.hours",[o,m.id,b.hours]);
   }else{
    const pending=(await db.query("SELECT id,blocked FROM studio_service WHERE owner=$1 AND machine=$2 AND closed_at IS NULL FOR UPDATE",[o,m.id])).rows[0];
    const stamp=today();
    if(b.action==="open"){
     if(pending)throw new Reject("Já existe uma ordem aberta para esse aparelho.");
     if(b.kind==="preventive"&&b.due<stamp)throw new Reject("Agende a preventiva para hoje ou uma data futura.",422);
     entity=randomUUID();
     const block=b.kind==="defect";
     await db.query("INSERT INTO studio_service(owner,id,machine,kind,note,due,created_by,photo,blocked) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9)",[o,entity,m.id,b.kind,b.note,block?stamp:b.due,user.id,photo,block]);
     if(block)m.status="Em manutenção";
     m.nextCheck=block?stamp:b.due;
    }else{
     if(!pending||pending.id!==b.order)throw new Reject("Essa ordem já foi encerrada ou mudou. Atualize a tela.");
     entity=b.order;
     if(b.action==="block"){
      if(pending.blocked)throw new Reject("Aparelho já bloqueado.");
      await db.query("UPDATE studio_service SET blocked=true WHERE owner=$1 AND id=$2",[o,b.order]);m.status="Em manutenção";
     }else{
      if(b.next&&b.next<=stamp)throw new Reject("Informe uma próxima revisão futura.",422);
      if((await db.query("SELECT 1 FROM equipment_use WHERE owner=$1 AND machine_id=$2 AND ended IS NULL",[o,m.id])).rowCount)throw new Reject("Encerre o uso atual antes de liberar o aparelho.");
      await db.query("UPDATE studio_service SET resolution=$3,supplier=$4,cents=$5,closed_by=$6,closed_at=now() WHERE owner=$1 AND id=$2",[o,b.order,b.resolution,b.supplier,b.cents,user.id]);
      m.status="Disponível";m.nextCheck=b.next;
      if(m.checks.length<500)m.checks.unshift({date:stamp,status:m.status,note:b.resolution});
     }
    }
    if(m.status!=="Disponível")await db.query("DELETE FROM live_line WHERE owner=$1 AND machine=$2",[o,m.id]);
    await db.query("UPDATE gym_entries SET payload=$3,version=version+1 WHERE owner=$1 AND id=$2",[o,m.id,JSON.stringify(m)]);
   }
  }
  await db.query("INSERT INTO suite_audit(owner,actor_id,module,action,entity) VALUES($1,$2,'studio',$3,$4)",[o,user.id,b.action,entity]);
  await db.query("COMMIT");return answer({ok:true,...(token?{token}:{})});
 }catch(e){await db.query("ROLLBACK");return failure(e)}finally{db.release()}
}
