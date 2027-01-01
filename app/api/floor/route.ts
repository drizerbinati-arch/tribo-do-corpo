import {z} from "zod";
import {currentUser,sameOrigin} from "@/lib/portable-auth";
import {database} from "@/db/portable";
import {activeSession,lockAcademy,memberStudent} from "@/lib/academy-account";
import {analyze,silhouettes,type Floor} from "@/lib/floor-plan";

const reply=(v:unknown,status=200)=>Response.json(v,{status,headers:{"Cache-Control":"private, no-store"}});
const ident=z.string().min(1).max(160);
const size=z.number().finite().min(.1).max(100);
const point=z.number().finite().min(0).max(100);
const part=z.object({
 id:ident,kind:z.enum(["machine","wall","column","counter","door","aisle","zone"]),machine:ident.optional(),
 w:size,h:size,x:point,y:point,angle:z.number().int().min(0).max(359),
 label:z.string().trim().max(50),shape:z.enum(silhouettes),locked:z.boolean(),
 color:z.string().regex(/^#[0-9a-f]{6}$/i)
}).strict();
const room=z.object({id:ident,name:z.string().trim().min(1).max(48),w:size.min(2),h:size.min(2),items:z.array(part).max(250)}).strict();
const payload=z.object({version:z.number().int().min(0).max(2147483646),plan:z.object({rooms:z.array(room).min(1).max(12),shared:z.boolean()}).strict()}).strict();

export async function GET(req:Request){
 const u=await currentUser(req);if(!u)return reply({error:"Sessão expirada."},401);
 const db=database();
 if(u.role==="student"&&!await memberStudent(db,u))return reply({error:"Conta sem aluno ativo."},403);
 const r=(await db.query<{plan:Floor;version:number;updated:string}>('SELECT plan,version,updated_at AS updated FROM gym_floor_maps WHERE owner=$1',[u.owner])).rows[0];
 if(u.role!=="admin"&&(!r||u.role==="student"&&!r.plan.shared))return reply({plan:null,version:0,occupied:[]});
 const [busy,devices]=await Promise.all([
  db.query("SELECT DISTINCT machine_id FROM equipment_use WHERE owner=$1 AND ended IS NULL",[u.owner]),
  db.query("SELECT id,payload::jsonb->>'name' AS name,payload::jsonb->>'area' AS area,payload::jsonb->>'icon' AS icon,payload::jsonb->>'status' AS status,jsonb_strip_nulls(jsonb_build_object('width',payload::jsonb#>'{specs,width}','depth',payload::jsonb#>'{specs,depth}','height',payload::jsonb#>'{specs,height}')) AS specs FROM gym_entries WHERE owner=$1 AND payload::jsonb->>'kind'='machine' ORDER BY name,id",[u.owner])
 ]);
 const ids=new Set(r?.plan.rooms.flatMap(x=>x.items.map(i=>i.machine))||[]);
 const stations=devices.rows.filter(m=>u.role==="admin"||ids.has(m.id));
 const visible=new Set(stations.map(s=>s.id));
 return reply({...r,plan:r?.plan??null,version:r?.version??0,stations,occupied:busy.rows.map(x=>x.machine_id).filter(id=>visible.has(id))});
}

export async function POST(req:Request){
 if(!sameOrigin(req))return reply({error:"Origem inválida."},403);
 const u=await currentUser(req);if(!u||u.role!=="admin")return reply({error:"Só a administração pode salvar a planta."},403);
 let body:unknown;try{const raw=await req.text();if(raw.length>650000)return reply({error:"Planta muito grande."},413);body=JSON.parse(raw)}catch{return reply({error:"Dados inválidos."},400)}
 const p=payload.safeParse(body);if(!p.success)return reply({error:"Confira nomes e medidas da planta."},422);
 const {version,plan}=p.data,rooms=new Set<string>(),ids=new Set<string>(),machines=new Set<string>();
 for(const r of plan.rooms){
  if(rooms.has(r.id)||analyze(r).issues.size)return reply({error:"Há itens sobrepostos ou fora da sala em "+r.name+"."},422);
  rooms.add(r.id);
  for(const item of r.items){
   if(ids.has(item.id)||(item.kind==="machine")!==!!item.machine||item.machine&&machines.has(item.machine))return reply({error:"Confira os itens duplicados e seus vínculos."},422);
   ids.add(item.id);if(item.machine)machines.add(item.machine);
  }
 }
 if(ids.size>1000)return reply({error:"O limite é de 1.000 itens por academia."},422);
 const c=await database().connect();
 try{
  await c.query("BEGIN");await lockAcademy(c,u.owner);
  if(!await activeSession(c,req,u)){await c.query("ROLLBACK");return reply({error:"Sessão expirada."},401)}
  if(machines.size){
   const found=await c.query("SELECT id FROM gym_entries WHERE owner=$1 AND id=ANY($2::text[]) AND payload::jsonb->>'kind'='machine' FOR SHARE",[u.owner,[...machines]]);
   if(found.rows.length!==machines.size){await c.query("ROLLBACK");return reply({error:"Um aparelho não está mais no cadastro. Retire-o da planta e tente novamente."},422)}
  }
  const result=version===0?
   await c.query("INSERT INTO gym_floor_maps(owner,plan,version,updated_by) VALUES($1,$2,1,$3) ON CONFLICT DO NOTHING RETURNING version,updated_at AS updated",[u.owner,JSON.stringify(plan),u.id]):
   await c.query("UPDATE gym_floor_maps SET plan=$2,version=version+1,updated_by=$3,updated_at=now() WHERE owner=$1 AND version=$4 RETURNING version,updated_at AS updated",[u.owner,JSON.stringify(plan),u.id,version]);
  if(!result.rowCount){await c.query("ROLLBACK");return reply({error:"Outra pessoa salvou uma versão mais recente. Exporte sua planta antes de recarregar."},409)}
  await c.query("INSERT INTO suite_audit(owner,actor_id,module,action,entity) VALUES($1,$2,'floor','save',$3)",[u.owner,u.id,String(result.rows[0].version)]);
  await c.query("COMMIT");return reply(result.rows[0]);
 }catch{await c.query("ROLLBACK");return reply({error:"Não foi possível salvar a planta. As alterações continuam neste dispositivo."},500)}
 finally{c.release()}
}
