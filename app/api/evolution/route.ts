import {database} from "@/db/portable";
import {currentUser,sameOrigin} from "@/lib/portable-auth";
import {today} from "@/lib/gym";
import {defaultRules,levelSchema,rulesSchema,summarizeEvolution,validateTransition} from "@/lib/evolution";
import {evolutionConfig,evolutionDashboard,evolutionEntries,evolutionState,evolutionHistory} from "@/lib/evolution-server";
import {z} from "zod";
const json=(v:unknown,status=200)=>Response.json(v,{status,headers:{"Cache-Control":"private, no-store"}});
const id=z.string().min(1).max(160);
export async function GET(req:Request){
 const u=await currentUser(req);if(!u)return json({error:"Acesso não autorizado."},401);
 const staff=u.role==="admin"||u.role==="teacher";
 let sid=new URL(req.url).searchParams.get("student")||"";
 if(!staff){
   const m=await database().query("SELECT student_id FROM club_members WHERE email=$1 AND owner=$2 AND enabled=1",[u.email,u.owner]);
   if(!m.rowCount)return json({error:"Aluno não vinculado."},403);
   const own=m.rows[0].student_id;if(sid&&sid!==own)return json({error:"Acesso não autorizado."},403);sid=own;
 }
 const config=await evolutionConfig(u.owner),day=today();
 if(!sid&&staff)return json({config,day,admin:u.role==="admin",students:await evolutionDashboard(u.owner,config,day)});
 if(!id.safeParse(sid).success)return json({error:"Aluno inválido."},400);
 const found=await evolutionEntries(u.owner,sid);if(!found)return json({error:"Aluno não encontrado."},404);
 const [state,history]=await Promise.all([evolutionState(u.owner,sid),evolutionHistory(u.owner,sid,staff)]);
 const student={id:found.student.id,name:found.student.name,...summarizeEvolution(found.data,state,config.rules,day)};
 return json({student,history,config,day,admin:u.role==="admin",staff});
}
const command=z.discriminatedUnion("action",[
 z.object({action:z.literal("settings"),expectedVersion:z.number().int().nonnegative(),rules:rulesSchema}),
 z.object({action:z.literal("classify"),studentId:id,expectedVersion:z.number().int().nonnegative(),configVersion:z.number().int().nonnegative(),level:levelSchema,mode:z.enum(["promotion","placement","correction"]),validated:z.literal(true),reason:z.string().trim().min(8).max(500)})
]);
export async function POST(req:Request){
 if(!sameOrigin(req))return json({error:"Origem inválida."},403);
 const u=await currentUser(req);if(!u||u.role==="student")return json({error:"Acesso não autorizado."},403);
 let body:unknown;try{body=await req.json()}catch{return json({error:"Dados inválidos."},400)}
 const parsed=command.safeParse(body);
 if(!parsed.success)return json({error:"Confira os critérios, a justificativa e a validação técnica. "+(parsed.error.issues[0]?.message||"")},400);
 const b=parsed.data;if(b.action==="settings"&&u.role!=="admin")return json({error:"Somente administradores configuram os critérios."},403);
 const c=await database().connect();
 try{
   await c.query("BEGIN");
   // Keep a row to lock even before the very first configuration.
   await c.query("INSERT INTO evolution_config(owner,rules,version) VALUES($1,$2,0) ON CONFLICT DO NOTHING",[u.owner,JSON.stringify(defaultRules)]);
   await c.query("SELECT owner FROM evolution_config WHERE owner=$1 FOR UPDATE",[u.owner]);
   const cfg=await evolutionConfig(u.owner,c);
   if(b.action==="settings"){
     if(cfg.version!==b.expectedVersion){await c.query("ROLLBACK");return json({error:"As regras foram alteradas. Atualize antes de salvar."},409)}
     await c.query("UPDATE evolution_config SET rules=$2,version=version+1,updated_at=now() WHERE owner=$1",[u.owner,JSON.stringify(b.rules)]);
     await c.query("COMMIT");return json({ok:true,version:cfg.version+1});
   }
   if(cfg.version!==b.configVersion){await c.query("ROLLBACK");return json({error:"Os critérios mudaram. Atualize a ficha antes de aprovar."},409)}
   const locked=await c.query("SELECT id FROM gym_entries WHERE owner=$1 AND id=$2 AND payload::jsonb->>'kind'='student' FOR UPDATE",[u.owner,b.studentId]);
   const found=locked.rowCount?await evolutionEntries(u.owner,b.studentId,c):null;
   if(!found){await c.query("ROLLBACK");return json({error:"Aluno não encontrado."},404)}
   const state=await evolutionState(u.owner,b.studentId,c);
   if(state.version!==b.expectedVersion){await c.query("ROLLBACK");return json({error:"O nível foi alterado por outra pessoa. Atualize a ficha."},409)}
   const day=today(),summary=summarizeEvolution(found.data,state,cfg.rules,day);
   const problem=validateTransition(u.role,state,b.level,b.mode,summary);
   if(problem){await c.query("ROLLBACK");return json({error:problem},b.mode==="correction"&&u.role!=="admin"?403:422)}
   const version=state.version+1,eventId=crypto.randomUUID(),snapshot={workouts:summary.metrics.workouts,days:summary.metrics.days,assessment:summary.metrics.assessment,configVersion:cfg.version};
   await c.query("INSERT INTO evolution_students(owner,student_id,level,level_day,version) VALUES($1,$2,$3,$4,$5) ON CONFLICT(owner,student_id) DO UPDATE SET level=EXCLUDED.level,level_day=EXCLUDED.level_day,version=EXCLUDED.version,updated_at=now()",[u.owner,b.studentId,b.level,day,version]);
   await c.query("INSERT INTO evolution_events(owner,student_id,event_id,version,from_level,to_level,mode,reason,actor_id,actor_name,day,snapshot) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)",[u.owner,b.studentId,eventId,version,state.level,b.level,b.mode,b.reason,u.id,u.name,day,JSON.stringify(snapshot)]);
   await c.query("COMMIT");return json({ok:true,version,eventId});
 }catch(e){await c.query("ROLLBACK");throw e}finally{c.release()}
}
