import {releaseLine,startLine} from "@/lib/line-server";
import {DB,database} from "@/db/portable";
import {currentUser,sameOrigin,hashToken} from "@/lib/portable-auth";
import {z} from "zod";
import {setEntry,responseEntry,summarizeRounds,today, type Entry, type Student, type Machine, type Plan, type Session, sessionFor} from "@/lib/gym";
import {defaultSettings, rank, monthNow, type ClubRecord, type Offer, type Subscription, type Usage, type Member, type Settings, type Award} from "@/lib/club";
const respond=(v:unknown,status=200)=>Response.json(v,{status,headers:{"Cache-Control":"private, no-store"}});
const db=()=>DB;
const id=z.string().min(1).max(160);
const day=z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(d=>!Number.isNaN(Date.parse(d))&&new Date(d).toISOString().slice(0,10)===d);
const month=z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/);
const txt=z.string().trim().min(1).max(120);
const money=z.number().finite().min(0).max(100000);
const pts=z.number().int().min(0).max(1000);
const recordSchema=z.discriminatedUnion("kind",[
 z.object({kind:z.literal("offer"),id,name:txt,price:money,vip:z.boolean(),active:z.boolean(),benefits:z.string().max(2000),period:z.enum(["Mensal","Trimestral","Anual"]),evolution:z.boolean().optional(),equipment:z.boolean().optional(),ranking:z.boolean().optional()}),
 z.object({kind:z.literal("subscription"),id,studentId:id,offerId:id,due:day,status:z.enum(["Ativo","Pendente","Pausado"]),price:money}),
 z.object({kind:z.literal("payment"),id,studentId:id,amount:money.positive(),date:day,method:txt,reference:z.string().max(250)}),
 z.object({kind:z.literal("settings"),id:z.literal("settings"),name:txt,prizes:z.array(z.string().max(160)).length(3),attendance:pts,workout:pts,equipment:pts,assessment:pts,weekly:pts,challenge:pts,dailyCap:pts,machineCap:z.number().int().min(1).max(20),minSeconds:z.number().int().min(15).max(600),autoClose:z.boolean().optional()}),
 z.object({kind:z.literal("challenge"),id,name:txt,description:z.string().max(1000),start:day,end:day,target:z.number().int().min(1).max(90),metric:z.enum(["Presenças","Treinos"]),active:z.boolean()})
]);
async function entries(owner:string){return (await db().prepare("SELECT payload,version FROM gym_entries WHERE owner=?").bind(owner).all<{payload:string;version:number}>()).results.map(x=>({data:JSON.parse(x.payload) as Entry,version:x.version}));}
async function records(owner:string){return (await db().prepare("SELECT payload FROM club_records WHERE owner=?").bind(owner).all<{payload:string}>()).results.map(x=>JSON.parse(x.payload, (key,value)=>key==="name"&&value==="Pulso Academia"?"Tribo do Corpo Academia":value) as ClubRecord);}
async function uses(owner:string){return (await db().prepare("SELECT id,machine_id,student_id,started,ended,day,payload FROM equipment_use WHERE owner=? ORDER BY started DESC").bind(owner).all<any>()).results.map(x=>({id:x.id,machineId:x.machine_id,studentId:x.student_id,started:x.started,ended:x.ended,day:x.day,...JSON.parse(x.payload)}) as Usage);}
async function scope(req:Request,student?:string){const u=await currentUser(req);if(!u)return null;if(u.role==="admin")return {owner:u.owner,studentId:student||"",admin:true,email:u.email,actorId:u.id};if(u.role!=="student")return null;const m=await db().prepare("SELECT owner,student_id,enabled FROM club_members WHERE email=?").bind(u.email).first<{owner:string;student_id:string;enabled:number}>();return m?.enabled?{owner:m.owner,studentId:m.student_id,admin:false,email:u.email,actorId:u.id}:null;}
async function save(owner:string,r:ClubRecord){await db().prepare("INSERT INTO club_records(owner,id,payload) VALUES(?,?,?) ON CONFLICT(owner,id) DO UPDATE SET payload=excluded.payload WHERE json_extract(club_records.payload,'$.kind')=json_extract(excluded.payload,'$.kind')").bind(owner,r.id,JSON.stringify(r)).run();}
export async function GET(req:Request){
 const url=new URL(req.url),s=await scope(req,url.searchParams.get("student")||undefined);if(!s)return respond({error:"Acesso não autorizado."},403);
 const [rows,rs,usage]=await Promise.all([entries(s.owner),records(s.owner),uses(s.owner)]);
 const data=rows.map(r=>r.data);
 const settings=rs.find((r):r is Settings=>r.kind==="settings")||defaultSettings;
 // Finalize the previous month on the first authenticated admin visit, idempotently.
 if(s.admin&&url.searchParams.get("portal")!=="1"&&settings.autoClose!==false){
   const prev=new Date(today().slice(0,7)+"-01T12:00:00Z");prev.setUTCMonth(prev.getUTCMonth()-1);const m=prev.toISOString().slice(0,7);
   if(!rs.some(r=>r.id==="award:"+m)){
      const winners=rank(data,usage,rs,m).filter(r=>r.points>0).slice(0,3);
      if(winners.length){const a:Award={kind:"award",id:"award:"+m,month:m,closedAt:new Date().toISOString(),delivered:[],winners:winners.map((r,i)=>({studentId:r.studentId,name:r.name,position:i+1,points:r.points,prize:settings.prizes[i]||"A definir"}))};
      const result=await db().prepare("INSERT OR IGNORE INTO club_records(owner,id,payload) VALUES(?,?,?)").bind(s.owner,a.id,JSON.stringify(a)).run();if(result.meta.changes)rs.push(a);}
   }
 }
 let publicOrigin:string|undefined;
 try{const value=new URL(process.env.APP_URL||"");if(value.protocol==="https:")publicOrigin=value.origin}catch{}
 const portal=url.searchParams.get("portal")==="1"||!s.admin;
 if(portal){
   const student=data.find((e):e is Student=>e.kind==="student"&&e.id===s.studentId);if(!student)return respond({error:"Vincule o seu e-mail a um aluno com o administrador."},404);
   const sub=rs.find((r):r is Subscription=>r.kind==="subscription"&&r.studentId===student.id);
   const offer=rs.find((r):r is Offer=>r.kind==="offer"&&r.id===sub?.offerId);
   const settings=rs.find((r):r is Settings=>r.kind==="settings")||defaultSettings;
   const ranking=(offer?.ranking===false?[]:rank(data,usage,rs,monthNow())).filter(r=>r.points>0).map(r=>({position:r.position,name:r.studentId===student.id?student.name:r.name.split(" ")[0]+" "+(r.name.split(" ").at(-1)||"").slice(0,1)+".",points:r.points,isMe:r.studentId===student.id}));
   const teachers=(await db().prepare("SELECT COALESCE(NULLIF(u.display_name,''),'Professor') AS name FROM staff_student_access a JOIN staff_accounts st ON st.owner=a.owner AND st.user_id=a.teacher_id JOIN auth_users u ON u.id=st.user_id WHERE a.owner=? AND a.student_id=? AND u.role='teacher' AND st.enabled AND st.activated_at IS NOT NULL ORDER BY u.display_name,u.id").bind(s.owner,student.id).all<{name:string}>()).results.map(t=>t.name);
   return respond({portal:true,publicOrigin,admin:s.admin,offlineScope:s.admin?undefined:hashToken(JSON.stringify([s.owner,student.id,s.actorId])),student:{...student,notes:"",instructor:undefined},teachers,rows:rows.filter(r=>"studentId" in r.data&&r.data.studentId===student.id&&r.data.kind!=="assessment").concat(rows.filter(r=>r.data.kind==="assessment"&&r.data.studentId===student.id&&(s.admin||!offer||(offer.evolution??offer.vip)))),machines:data.filter((r):r is Machine=>r.kind==="machine").map(({id,name,area,status,specs,icon,imageKey})=>({id,name,area,status,specs,icon,imageKey})),usage:usage.filter(u=>u.studentId===student.id),occupied:usage.filter(u=>!u.ended).map(u=>u.machineId),sub,offer,settings,ranking,challenges:rs.filter(r=>r.kind==="challenge"&&r.active),awards:rs.filter((r):r is Award=>r.kind==="award").flatMap(r=>r.winners.filter(w=>w.studentId===student.id).map(w=>({...w,month:r.month,delivered:r.delivered.includes(w.studentId)})))});
 }
 const members=(await db().prepare("SELECT email,student_id AS studentId,enabled FROM club_members WHERE owner=?").bind(s.owner).all<Member>()).results;
 return respond({admin:true,publicOrigin,records:rs,usage,members});
}
export async function POST(req:Request){
 if(!sameOrigin(req))return respond({error:"Origem inválida."},403);
 let b:any;try{b=await req.json()}catch{return respond({error:"Dados inválidos."},400)}
 const s=await scope(req,typeof b.studentId==="string"?b.studentId:undefined);if(!s)return respond({error:"Acesso não autorizado."},403);
 const current=await entries(s.owner),data=current.map(x=>x.data),rs=await records(s.owner),cfg=rs.find((r):r is Settings=>r.kind==="settings")||defaultSettings;
 const student=(sid:string)=>data.find((r):r is Student=>r.kind==="student"&&r.id===sid);
 const action=b.action;
 if(["start","end","presence","session","series"].includes(action)){
   const st=student(s.studentId);if(!st)return respond({error:"Aluno não encontrado."},404);
   const sub=rs.find((r):r is Subscription=>r.kind==="subscription"&&r.studentId===st.id);
   if(action==="start"){
     if(!s.admin && rs.some(r=>r.kind==="offer"&&r.id===sub?.offerId&&r.equipment===false))return respond({error:"O plano contratado não inclui aparelhos conectados."},403);
     if(sub?.status==="Pausado")return respond({error:"Plano pausado. Procure a recepção."},409);
     const machine=data.find((r):r is Machine=>r.kind==="machine"&&r.id===b.machineId);if(!machine||machine.status!=="Disponível")return respond({error:"Aparelho indisponível."},409);
     const target=data.find((p):p is Plan=>p.kind==="plan"&&p.id===b.planId&&p.studentId===st.id);
     const link=target?.exercises.find(e=>e.id===b.exerciseId&&e.machineId===machine.id);
     if((b.planId||b.exerciseId)&&!link)return respond({error:"Selecione um exercício deste aparelho."},409);
     const uid=crypto.randomUUID(),now=Date.now(),attendanceDay=today();
     // A leitura é local. A confirmação grava uso e presença juntos, sem duplicar a presença do dia.
     const presence={kind:"checkin",id:"checkin:"+st.id+":"+attendanceDay,studentId:st.id,date:attendanceDay,attendanceSource:"equipment",recordedAt:new Date(now).toISOString()};
     const payload={planId:target?.id,exerciseId:link?.id,usageOnly:!link&&b.usageOnly===true,exercise:"",sets:0,reps:"",kg:0,source:b.source==="Etiqueta"?"Etiqueta":"Manual"};
     const client=await database().connect();
     try{
       await client.query("BEGIN");
       const station=await client.query("SELECT id FROM gym_entries WHERE owner=$1 AND id=$2 AND payload::jsonb->>'kind'='machine' AND payload::jsonb->>'status'='Disponível' FOR SHARE",[s.owner,machine.id]);
       if(!station.rowCount)throw Error("unavailable");
       if(target&&link){
         const current=await client.query("SELECT payload FROM gym_entries WHERE owner=$1 AND id=$2 FOR SHARE",[s.owner,target.id]);
         const plan=current.rows[0]&&JSON.parse(current.rows[0].payload) as Plan;
         if(!plan||plan.kind!=="plan"||plan.studentId!==st.id||!plan.exercises.some((x:Plan["exercises"][number])=>x.id===link.id&&x.name===link.name&&x.machineId===machine.id))throw Error("plan");
         const history=await client.query("SELECT payload FROM gym_entries WHERE owner=$1 AND id=$2 FOR SHARE",[s.owner,"sess-"+target.id+"-"+attendanceDay]);
         if(history.rowCount){
            const session=JSON.parse(history.rows[0].payload) as Session;
            if(session.kind!=="session"||session.studentId!==st.id||session.planId!==target.id||!session.items.some(x=>x.id===link.id&&x.name===link.name&&x.machineId===machine.id&&!x.done))throw Error("plan");
         }
       }
       const started=await client.query("INSERT INTO equipment_use(owner,id,machine_id,student_id,started,ended,day,payload) VALUES($1,$2,$3,$4,$5,NULL,$6,$7) ON CONFLICT DO NOTHING",[s.owner,uid,machine.id,st.id,now,attendanceDay,JSON.stringify(payload)]);
       if(!started.rowCount)throw Error("unavailable");
       await startLine(client,s.owner,machine.id,st.id);
       await client.query("INSERT INTO gym_entries(owner,id,payload,version) VALUES($1,$2,$3,1) ON CONFLICT DO NOTHING",[s.owner,presence.id,JSON.stringify(presence)]);
       await client.query("COMMIT");
       return respond({ok:true,id:uid});
     }catch(err){
       await client.query("ROLLBACK");
       if(err instanceof Error&&err.message==="unavailable")return respond({error:"Aparelho indisponível ou aluno com outro uso aberto. Confira o uso atual."},409);
       if(err instanceof Error&&err.message==="plan")return respond({error:"Exercício concluído ou ficha alterada. Confira o treino e escolha o exercício novamente."},409);
       throw err;
     }finally{client.release()}
   }
   if(action==="series"){
     const command=z.object({
       planId:id,exerciseId:id,date:day,version:z.number().int().min(0),usageId:id.optional(),requestId:z.string().uuid().optional(),planVersion:z.number().int().positive().optional(),offlineScope:z.string().regex(/^[a-f0-9]{64}$/).optional(),
       change:z.discriminatedUnion("op",[
         z.object({op:z.literal("set"),index:z.number().int().min(0).max(49),entry:setEntry}),
         z.object({op:z.literal("finish"),feedback:responseEntry.optional()}),
         z.object({op:z.literal("feedback"),feedback:responseEntry}),
         z.object({op:z.literal("reopen")})
       ])
     }).safeParse(b);
     if(!command.success)return respond({error:"Confira carga, repetições e comentário."},400);
     const {planId,exerciseId,version,date,usageId,change,requestId,offlineScope,planVersion}=command.data;
     if(requestId&&(s.admin||change.op!=="set"||!planVersion||offlineScope!==hashToken(JSON.stringify([s.owner,st.id,s.actorId]))))return respond({error:"Registro pertence a outra conta ou é inválido."},403);
     const plan=data.find((p):p is Plan=>p.kind==="plan"&&p.id===planId&&p.studentId===st.id);
     const e=plan?.exercises.find(e=>e.id===exerciseId);
     if(!plan||!e)return respond({error:"Exercício não encontrado na sua ficha."},404);
     const now=Date.now(),stamp=new Date(now).toISOString();
     const conflict=()=>respond({error:"A sessão mudou. Atualize a ficha e confira as séries salvas."},409);
     const client=await database().connect();
     try{
       await client.query("BEGIN");
       // O recibo participa da mesmíssima transação da série: uma resposta perdida pode ser repetida.
       if(requestId){
         const payload=JSON.stringify(command.data);
         const claimed=await client.query("INSERT INTO series_receipts(owner,student_id,request_id,command,result_version) VALUES($1,$2,$3,$4,$5) ON CONFLICT DO NOTHING",[s.owner,st.id,requestId,payload,version+1]);
         if(!claimed.rowCount){
           const prior=await client.query("SELECT result_version,command=$4::jsonb AS identical FROM series_receipts WHERE owner=$1 AND student_id=$2 AND request_id=$3",[s.owner,st.id,requestId,payload]);
           if(!prior.rows[0]?.identical)throw Error("changed");
           await client.query("COMMIT");
           return respond({ok:true,version:prior.rows[0].result_version,replayed:true});
         }
       }
       // Ordem de bloqueio idêntica à finalização simples. Nenhuma série cria uma nova utilização.
       const open=await client.query("SELECT id,started,day,machine_id,payload FROM equipment_use WHERE owner=$1 AND student_id=$2 AND ended IS NULL FOR UPDATE",[s.owner,st.id]);
       const usage=open.rows[0],meta=usage?JSON.parse(usage.payload):{};
       if(requestId){
         const locked=await client.query("SELECT version FROM gym_entries WHERE owner=$1 AND id=$2 AND payload::jsonb->>'kind'='plan' AND payload::jsonb->>'studentId'=$3 FOR SHARE",[s.owner,planId,st.id]);
         if(locked.rows[0]?.version!==planVersion)throw Error("changed");
       }
       if(usageId){
         if(!usage||meta.usageOnly||usage.id!==usageId||usage.day!==date||usage.machine_id!==e.machineId||
           (meta.planId&&(meta.planId!==planId||meta.exerciseId!==exerciseId)))throw Error("changed");
       }else if(date!==today()||(usage&&usage.machine_id===e.machineId&&change.op!=="feedback"))throw Error("changed");
       const template=sessionFor(plan,date,data.filter((r):r is Machine=>r.kind==="machine"));
       const row=current.find(r=>r.data.id===template.id);
       if((row?.version??0)!==version)throw Error("changed");
       const session=row?.data??template;
       if(session.kind!=="session"||session.studentId!==st.id||session.planId!==planId||session.date!==date)throw Error("changed");
       const item=session.items.find(x=>x.id===exerciseId);
       if(!item||item.machineId!==e.machineId||item.name!==e.name)throw Error("changed");
       const rounds=[...(item.rounds??[])];
       if(item.feedback?.level==="Dor ou desconforto"&&!item.feedback.readAt&&"feedback" in change&&change.feedback)throw Error("pending");
       if(change.op==="set"){
         if(item.done||change.index>rounds.length||change.index>=e.sets&&change.index>=rounds.length)throw Error("changed");
         rounds[change.index]=change.entry;
         Object.assign(item,summarizeRounds(rounds));
         if(usageId&&!meta.planId)await client.query("UPDATE equipment_use SET payload=$1 WHERE owner=$2 AND id=$3",
          [JSON.stringify({...meta,planId,exerciseId}),s.owner,usageId]);
       }else if(change.op==="feedback"){
         if(!rounds.length&&!item.done&&change.feedback.level!=="Dor ou desconforto")throw Error("changed");
         item.feedback={...change.feedback,at:stamp};
       }else if(change.op==="reopen"){
         if(!item.done||!rounds.length||usageId)throw Error("changed");
         item.done=false;
       }else{
         if(item.done||!rounds.length)throw Error("changed");
         item.done=true;
         if(change.feedback)item.feedback={...change.feedback,at:stamp};
         if(usageId){
           if(now-Number(usage.started)<cfg.minSeconds*1000)throw Error("early");
           const ended=await client.query("UPDATE equipment_use SET ended=$1,payload=$2 WHERE owner=$3 AND id=$4 AND student_id=$5 AND ended IS NULL",
            [now,JSON.stringify({source:meta.source,planId,exerciseId,exercise:item.name,sets:item.sets,reps:item.reps,kg:item.kg}),s.owner,usageId,st.id]);
           if(!ended.rowCount)throw Error("changed");
           await releaseLine(client,s.owner,usage.machine_id);
         }
       }
       const params=[s.owner,session.id,JSON.stringify(session)];
       const saved=version?await client.query("UPDATE gym_entries SET payload=$3,version=version+1 WHERE owner=$1 AND id=$2 AND version=$4",[...params,version]):
         await client.query("INSERT INTO gym_entries(owner,id,payload,version) VALUES($1,$2,$3,1) ON CONFLICT DO NOTHING",params);
       if(!saved.rowCount)throw Error("changed");
       await client.query("COMMIT");
       return respond({ok:true,version:version+1});
     }catch(err){
       await client.query("ROLLBACK");
       if(err instanceof Error&&err.message==="pending")return respond({error:"A equipe ainda precisa ler o relato de desconforto. Atualize a ficha."},409);
       if(err instanceof Error&&err.message==="changed")return conflict();
       if(err instanceof Error&&err.message==="early")return respond({error:"Aguarde o tempo mínimo de uso para finalizar o aparelho."},422);
       throw err;
     }finally{client.release()}
   }
   if(action==="end"){
     const valid=z.object({usageId:id,exercise:z.string().trim().max(90),sets:z.number().int().min(0).max(50),reps:z.string().max(90),kg:z.number().finite().min(0).max(2000),cancel:z.boolean().optional()}).safeParse(b);
     if(!valid.success)return respond({error:"Revise carga, séries e repetições."},400);
     const u=(await uses(s.owner)).find(u=>u.id===valid.data.usageId&&u.studentId===st.id&&!u.ended);
     if(!u)return respond({error:"Uso não está aberto."},409);
     const v=valid.data,now=Date.now();if(!v.cancel&&(now-u.started<cfg.minSeconds*1000||v.sets<1||!v.exercise||!v.reps.trim()))return respond({error:"Aguarde o tempo mínimo e confirme exercício, séries e repetições, ou cancele sem pontuar."},422);
     const plan=data.find((r):r is Plan=>r.kind==="plan"&&r.id===b.planId&&r.studentId===st.id)
     const exercise=plan?.exercises.find(e=>e.id===b.exerciseId&&e.machineId===u.machineId)
     if(!v.cancel&&(b.planId||b.exerciseId)&&!exercise)return respond({error:"Exercício incompatível com o aparelho. Atualize a ficha."},409)
     const client=await database().connect()
     try {
       await client.query("BEGIN")
       const result=await client.query("UPDATE equipment_use SET ended=$1,payload=$2 WHERE owner=$3 AND id=$4 AND student_id=$5 AND ended IS NULL",[now,JSON.stringify({source:u.source,exercise:exercise?.name||v.exercise,sets:v.sets,reps:v.reps,kg:v.kg,cancelled:!!v.cancel}),s.owner,u.id,st.id])
       if(!result.rowCount)throw Error("conflict")
       await releaseLine(client,s.owner,u.machineId);
       if(!v.cancel&&plan&&exercise){
         const session=sessionFor(plan,u.day,data.filter((r):r is Machine=>r.kind==="machine"))
         const existing=await client.query("SELECT payload FROM gym_entries WHERE owner=$1 AND id=$2 FOR UPDATE",[s.owner,session.id])
         const record:Session=existing.rowCount?JSON.parse(existing.rows[0].payload):session
         const item=record.items.find(i=>i.id===exercise.id)
         if(!item||item.rounds||record.studentId!==st.id||record.planId!==plan.id)throw Error("conflict")
         Object.assign(item,{done:true,kg:v.kg,sets:v.sets,reps:v.reps.trim()})
         const saved=await client.query(existing.rowCount?"UPDATE gym_entries SET payload=$3,version=version+1 WHERE owner=$1 AND id=$2":"INSERT INTO gym_entries(owner,id,payload,version) VALUES($1,$2,$3,1) ON CONFLICT DO NOTHING",[s.owner,session.id,JSON.stringify(record)])
         if(!saved.rowCount)throw Error("conflict")
       }
       await client.query("COMMIT")
       return respond({ok:true})
     }catch(err){
       await client.query("ROLLBACK")
       if(err instanceof Error&&err.message==="conflict")return respond({error:"Uso ou ficha alterada. Atualize e confira o histórico."},409)
       throw err
     }finally{client.release()}
   }
   if(action==="presence"){const day=today();const p={kind:"checkin",id:"checkin:"+st.id+":"+day,studentId:st.id,date:day,attendanceSource:"portal",recordedAt:new Date().toISOString()};await db().prepare("INSERT OR IGNORE INTO gym_entries(owner,id,payload,version) VALUES(?,?,?,1)").bind(s.owner,p.id,JSON.stringify(p)).run();return respond({ok:true});}
   const plan=data.find((r):r is Plan=>r.kind==="plan"&&r.id===b.planId&&r.studentId===st.id);if(!plan)return respond({error:"Ficha não encontrada."},404);
   const item=z.object({exerciseId:id,kg:z.number().finite().min(0).max(2000),sets:z.number().int().min(1).max(50).optional(),reps:z.string().trim().min(1).max(90).optional(),done:z.boolean()}).safeParse(b);if(!item.success||!plan.exercises.some(e=>e.id===item.data.exerciseId))return respond({error:"Exercício inválido."},400);
   const sid="sess-"+plan.id+"-"+today(),row=current.find(r=>r.data.id===sid&&r.data.kind==="session"),session=row?row.data as Session:sessionFor(plan,today(),data.filter((r):r is Machine=>r.kind==="machine"));
   if(!session.items.some(i=>i.id===item.data.exerciseId))return respond({error:"A ficha foi modificada após o início da sessão. Peça ao professor para ajustar a sessão atual."},409);
   if(session.studentId!==st.id||session.planId!==plan.id||session.items.some(i=>i.id===item.data.exerciseId&&i.rounds))return respond({error:"Use o registro por série para este exercício."},409);
   session.items=session.items.map(i=>i.id===item.data.exerciseId?{...i,kg:item.data.kg,sets:item.data.sets??i.sets,reps:item.data.reps??i.reps,done:item.data.done}:i);
   const result=row?await db().prepare("UPDATE gym_entries SET payload=?,version=version+1 WHERE owner=? AND id=? AND version=?").bind(JSON.stringify(session),s.owner,sid,row.version).run():await db().prepare("INSERT OR IGNORE INTO gym_entries(owner,id,payload,version) VALUES(?,?,?,1)").bind(s.owner,sid,JSON.stringify(session)).run();
   return result.meta.changes?respond({ok:true}):respond({error:"Ficha alterada; atualize e tente novamente."},409);
 }
 if(!s.admin)return respond({error:"Apenas a administração pode realizar esta operação."},403);
 if(action==="renew"){
   const parsed=z.object({studentId:id,due:day,next:day,amount:money.positive(),method:z.enum(["Pix","Dinheiro","Débito","Crédito","Transferência"])}).safeParse(b)
   if(!parsed.success||parsed.data.next<=parsed.data.due)return respond({error:"Confira o valor e o próximo vencimento."},400)
   const {studentId,due,next,amount,method}=parsed.data
   const client=await database().connect()
   try{
     await client.query("BEGIN")
     await client.query("SELECT id FROM auth_users WHERE id=$1 FOR UPDATE",[s.owner])
     if((await client.query("SELECT 1 FROM suite_enrollments WHERE owner=$1 AND student_id=$2 AND activated_at IS NULL",[s.owner,studentId])).rowCount)throw Error("enrollment_pending");
     if((await client.query("SELECT 1 FROM pay_invoices WHERE owner=$1 AND student_id=$2 AND due=$3::date AND status='open'",[s.owner,studentId,due])).rowCount)throw Error("pay_open")
     const subRow=await client.query("SELECT payload FROM club_records WHERE owner=$1 AND id=$2 FOR UPDATE",[s.owner,"sub:"+studentId])
     const row=await client.query("SELECT payload FROM gym_entries WHERE owner=$1 AND id=$2 FOR UPDATE",[s.owner,studentId])
     const st:Student|undefined=row.rowCount?JSON.parse(row.rows[0].payload):undefined
     const sub:Subscription|undefined=subRow.rowCount?JSON.parse(subRow.rows[0].payload):undefined
     if(st?.kind!=="student"||st.membership?.due!==due||st.membership.status==="Pausado"||st.membership.fee!==amount||
       (sub&&(sub.kind!=="subscription"||sub.studentId!==studentId||sub.due!==due||sub.status!==st.membership.status||sub.price!==amount)))throw Error("changed")
     const payment={kind:"payment",id:"payment:renew:"+studentId+":"+due,studentId,amount,method,date:today(),reference:"Vencimento "+due+" · Próximo "+next}
     const inserted=await client.query("INSERT INTO club_records(owner,id,payload) VALUES($1,$2,$3) ON CONFLICT DO NOTHING",[s.owner,payment.id,JSON.stringify(payment)])
     if(!inserted.rowCount)throw Error("duplicate")
     st.membership={...st.membership,status:"Ativo",due:next}
     await client.query("UPDATE gym_entries SET payload=$3,version=version+1 WHERE owner=$1 AND id=$2",[s.owner,studentId,JSON.stringify(st)])
     if(sub)await client.query("UPDATE club_records SET payload=$3 WHERE owner=$1 AND id=$2",[s.owner,"sub:"+studentId,JSON.stringify({...sub,due:next,status:"Ativo"})])
     await client.query("COMMIT")
     return respond({ok:true})
   }catch(err){
     await client.query("ROLLBACK")
     const reason=err instanceof Error?err.message:""
     if(reason==="enrollment_pending")return respond({error:"Nova matrícula: confirme o primeiro pagamento pelo Tribo Pay."},409);
     if(reason==="pay_open")return respond({error:"Existe uma cobrança aberta no Tribo Pay. Concilie ou cancele lá antes de renovar."},409)
     if(reason==="duplicate")return respond({error:"Já existe uma renovação para este vencimento."},409)
     if(reason==="changed")return respond({error:"Confira o valor, a situação e a data no cadastro e em Planos VIP. Atualize a página antes de tentar novamente."},409)
     throw err
   }finally{client.release()}
 }
 if(action==="record"){
   const p=recordSchema.safeParse(b.record);if(!p.success)return respond({error:"Revise os campos do cadastro."},400);
   const r=p.data;if("studentId" in r&&!student(r.studentId))return respond({error:"Aluno não encontrado."},404);
   if(r.kind==="offer"&&(!r.id.startsWith("offer:")))return respond({error:"Identificador inválido."},400);
   if(r.kind==="subscription"&&(r.id!=="sub:"+r.studentId||!rs.some(x=>x.kind==="offer"&&x.id===r.offerId)))return respond({error:"Plano não encontrado."},400);
   if(r.kind==="payment"){if(r.date>today()||!r.id.startsWith("payment:")||rs.some(x=>x.id===r.id))return respond({error:"Pagamento inválido ou já registrado."},400);const result=await db().prepare("INSERT OR IGNORE INTO club_records(owner,id,payload) VALUES(?,?,?)").bind(s.owner,r.id,JSON.stringify(r)).run();return result.meta.changes?respond({ok:true}):respond({error:"Pagamento duplicado."},409);}
   if(r.kind==="challenge"&&(!r.id.startsWith("challenge:")||r.end<r.start))return respond({error:"Período inválido."},400);
   await save(s.owner,r);
   if(r.kind==="subscription"){
     const offer=rs.find((x):x is Offer=>x.kind==="offer"&&x.id===r.offerId);
     if(offer)await db().prepare("UPDATE gym_entries SET payload=json_set(payload,'$.membership',json(?)),version=version+1 WHERE owner=? AND id=? AND json_extract(payload,'$.kind')='student'").bind(JSON.stringify({plan:offer.name,fee:r.price,status:r.status,due:r.due}),s.owner,r.studentId).run();
   }
   return respond({ok:true});
 }
 if(action==="member"){
   const p=z.object({email:z.string().email().max(254),studentId:id,enabled:z.boolean()}).safeParse(b);if(!p.success||!student(p.data.studentId)||p.data.email.toLowerCase()===s.email)return respond({error:"Informe outro e-mail válido e um aluno."},400);
   const e=p.data.email.trim().toLowerCase();
   const c=await database().connect();
   try{
    await c.query("BEGIN");
    const account=(await c.query<{id:string;role:string}>("SELECT id,role FROM auth_users WHERE email=$1 FOR UPDATE",[e])).rows[0];
    if(account&&account.role!=="student"){await c.query("ROLLBACK");return respond({error:"Este e-mail pertence à equipe."},409)}
    const previous=(await c.query<{student_id:string;enabled:number}>("SELECT student_id,enabled FROM club_members WHERE email=$1 FOR UPDATE",[e])).rows[0];
    const result=await c.query("INSERT INTO club_members(email,owner,student_id,enabled) VALUES($1,$2,$3,$4) ON CONFLICT(email) DO UPDATE SET student_id=excluded.student_id,enabled=excluded.enabled WHERE club_members.owner=excluded.owner",[e,s.owner,p.data.studentId,p.data.enabled?1:0]);
    if(!result.rowCount){await c.query("ROLLBACK");return respond({error:"E-mail já vinculado a outra academia."},409)}
    if(!p.data.enabled||(previous&&previous.student_id!==p.data.studentId)){
     await c.query("UPDATE auth_invites SET used_at=now() WHERE email=$1 AND owner=$2 AND used_at IS NULL",[e,s.owner]);
     if(account){
      await c.query("DELETE FROM auth_sessions WHERE user_id=$1",[account.id]);
      await c.query("DELETE FROM auth_passkeys WHERE user_id=$1",[account.id]);
      await c.query("DELETE FROM auth_passkey_challenges WHERE user_id=$1",[account.id]);
     }
    }
    await c.query("COMMIT");return respond({ok:true});
   }catch(err){await c.query("ROLLBACK");throw err}finally{c.release()}
 }
 if(action==="close"){
   const m=month.safeParse(b.month);if(!m.success||m.data>=monthNow())return respond({error:"Só é possível encerrar meses anteriores."},422);
   const rankings=rank(data,await uses(s.owner),rs,m.data).filter(r=>r.points>0).slice(0,3);
   if(!rankings.length)return respond({error:"Não há alunos reais pontuados neste mês."},422);
   const award:Award={kind:"award",id:"award:"+m.data,month:m.data,closedAt:new Date().toISOString(),delivered:[],winners:rankings.map((r,i)=>({studentId:r.studentId,name:r.name,points:r.points,position:i+1,prize:cfg.prizes[i]||"A definir"}))};
   const result=await db().prepare("INSERT OR IGNORE INTO club_records(owner,id,payload) VALUES(?,?,?)").bind(s.owner,award.id,JSON.stringify(award)).run();return result.meta.changes?respond({ok:true}):respond({error:"Este mês já foi encerrado."},409);
 }
 if(action==="deliver"){
   const award=rs.find((r):r is Award=>r.kind==="award"&&r.id===b.awardId);if(!award||!award.winners.some(w=>w.studentId===b.studentId))return respond({error:"Premiação não encontrada."},404);
   await db().prepare("UPDATE club_records SET payload=json_set(payload,'$.delivered',json_insert(json_extract(payload,'$.delivered'),'$[#]',?)) WHERE owner=? AND id=? AND NOT EXISTS(SELECT 1 FROM json_each(json_extract(payload,'$.delivered')) WHERE value=?)").bind(b.studentId,s.owner,award.id,b.studentId).run();return respond({ok:true});
 }
 return respond({error:"Operação inválida."},400);
}
