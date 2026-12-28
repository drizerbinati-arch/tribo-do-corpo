import {database} from "@/db/portable";
import type {Pool,PoolClient} from "pg";
import {today,type Entry,type Student} from "./gym";
import {defaultRules,rulesSchema,initialState,summarizeEvolution,type EvolutionConfig,type LevelState,type EvolutionEvent,type EvolutionStudent} from "./evolution";
type Queryer=Pick<Pool|PoolClient,"query">;
export async function evolutionConfig(owner:string,q:Queryer=database()):Promise<EvolutionConfig>{
 const r=await q.query("SELECT rules,version FROM evolution_config WHERE owner=$1",[owner]);
 return r.rowCount?{rules:rulesSchema.parse(r.rows[0].rules),version:Number(r.rows[0].version)}:{rules:defaultRules,version:0};
}
export async function evolutionState(owner:string,studentId:string,q:Queryer=database()):Promise<LevelState>{
 const r=await q.query("SELECT level,level_day::text AS day,version FROM evolution_students WHERE owner=$1 AND student_id=$2",[owner,studentId]);
 return r.rowCount?{...r.rows[0],version:Number(r.rows[0].version)}:initialState;
}
export async function evolutionHistory(owner:string,studentId:string,staff=false,q:Queryer=database()):Promise<EvolutionEvent[]>{
 const r=await q.query("SELECT event_id::text AS id,version,from_level AS \"from\",to_level AS \"to\",mode,day::text,actor_name AS actor,reason,snapshot FROM evolution_events WHERE owner=$1 AND student_id=$2 ORDER BY version DESC",[owner,studentId]);
 return r.rows.map(({reason,snapshot,...e})=>staff?{...e,reason,snapshot}:e);
}
export async function evolutionEntries(owner:string,studentId:string,q:Queryer=database()):Promise<{student:Student;data:Entry[]}|null>{
 const r=await q.query("SELECT payload FROM gym_entries WHERE owner=$1 AND (id=$2 OR payload::jsonb->>'studentId'=$2) AND payload::jsonb->>'kind' IN ('student','session','checkin','assessment')",[owner,studentId]);
 const data=r.rows.map(r=>JSON.parse(r.payload) as Entry);
 const student=data.find((e):e is Student=>e.kind==="student"&&e.id===studentId&&!e.demo);
 return student?{student,data:data.filter(e=>"studentId" in e&&e.studentId===studentId)}:null;
}
export async function evolutionDashboard(owner:string,config:EvolutionConfig,day=today()):Promise<EvolutionStudent[]>{
 const [entries,states]=await Promise.all([
  database().query("SELECT payload FROM gym_entries WHERE owner=$1 AND payload::jsonb->>'kind' IN ('student','session','checkin','assessment')",[owner]),
  database().query("SELECT student_id,level,level_day::text AS day,version FROM evolution_students WHERE owner=$1",[owner])
 ]);
 const data=entries.rows.map(r=>JSON.parse(r.payload) as Entry),students=data.filter((e):e is Student=>e.kind==="student"&&!e.demo);
 const groups=new Map<string,Entry[]>(),stateMap=new Map<string,LevelState>(states.rows.map(r=>[r.student_id,{level:r.level,day:r.day,version:Number(r.version)}]));
 for(const e of data)if("studentId" in e){const group=groups.get(e.studentId)||[];group.push(e);groups.set(e.studentId,group)}
 return students.map(s=>({id:s.id,name:s.name,unit:s.unit,...summarizeEvolution(groups.get(s.id)||[],stateMap.get(s.id)||initialState,config.rules,day)})).sort((a,b)=>Number(!!b.next?.eligible)-Number(!!a.next?.eligible)||a.name.localeCompare(b.name,"pt-BR"));
}
