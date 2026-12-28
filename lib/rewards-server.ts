import {database} from "@/db/portable";
import type {Pool,PoolClient} from "pg";
import {today,type Entry,type Student} from "./gym";
import {evolutionConfig} from "./evolution-server";
import type {EvolutionEvent} from "./evolution";
import {rewardCredits,defaultRewardRules,rewardRulesSchema,type RewardConfig,type CatalogItem,type Wallet,type WalletRow,type Redemption,type RedemptionStatus,type RewardsDashboard} from "./rewards";
type Queryer=Pick<Pool|PoolClient,"query">;
export const realStudent="payload::jsonb->>'kind'='student' AND COALESCE(payload::jsonb->>'demo','false')<>'true'";
export async function rewardConfig(owner:string,q:Queryer=database()):Promise<RewardConfig>{
 const r=(await q.query("SELECT rules,active,start_day::text AS \"startDay\",version FROM rewards_config WHERE owner=$1",[owner])).rows[0];
 return r?{...r,rules:rewardRulesSchema.parse(r.rules),version:Number(r.version)}:{active:false,startDay:null,version:0,rules:defaultRewardRules};
}
export async function lockRewards(owner:string,q:Queryer){
 await q.query("INSERT INTO rewards_config(owner,rules) VALUES($1,$2) ON CONFLICT DO NOTHING",[owner,JSON.stringify(defaultRewardRules)]);
 await q.query("SELECT owner FROM rewards_config WHERE owner=$1 FOR UPDATE",[owner]);
 return rewardConfig(owner,q);
}
export async function rewardStudent(owner:string,sid:string,q:Queryer=database(),lock=false):Promise<Student|null>{
 const r=await q.query("SELECT payload FROM gym_entries WHERE owner=$1 AND id=$2 AND "+realStudent+(lock?" FOR UPDATE":""),[owner,sid]);
 return r.rowCount?JSON.parse(r.rows[0].payload):null;
}
export async function rewardMember(owner:string,email:string,q:Queryer=database(),lock=false){
 return (await q.query("SELECT student_id FROM club_members WHERE owner=$1 AND email=$2 AND enabled=1"+(lock?" FOR SHARE":""),[owner,email])).rows[0]?.student_id as string|undefined;
}
export async function rewardCatalog(owner:string,all=false,q:Queryer=database()):Promise<CatalogItem[]>{
 return (await q.query("SELECT id::text,title,description,category,cost,stock,active,version FROM rewards_catalog WHERE owner=$1"+(all?"":" AND active")+" ORDER BY active DESC,cost,title,id",[owner])).rows;
}
export async function rewardBalance(owner:string,sid:string,q:Queryer=database()){
 const r=(await q.query("SELECT COALESCE(SUM(amount),0)::text AS balance,COALESCE(SUM(amount) FILTER(WHERE kind IN ('attendance','workout','achievement','promotion','challenge')),0)::text AS earned FROM rewards_ledger WHERE owner=$1 AND student_id=$2",[owner,sid])).rows[0];
 return {balance:Number(r.balance),earned:Number(r.earned)};
}
export async function syncRewards(owner:string,config:RewardConfig,q:Queryer,studentId?:string){
 if(!config.active||!config.startDay)return 0;
 const day=today(),params=studentId?[owner,studentId]:[owner];
 const [rows,attendance,events,ev,existing]=await Promise.all([
   q.query("SELECT payload FROM gym_entries WHERE owner=$1 AND (payload::jsonb->>'kind'='student' OR payload::jsonb->>'kind'='session')"+(studentId?" AND (id=$2 OR payload::jsonb->>'studentId'=$2)":""),params),
   q.query("SELECT student_id,day::text FROM attendance_confirmations WHERE owner=$1"+(studentId?" AND student_id=$2":""),params),
   q.query('SELECT student_id,event_id::text AS id,version,from_level AS "from",to_level AS "to",mode,day::text,actor_name AS actor FROM evolution_events WHERE owner=$1'+(studentId?" AND student_id=$2":""),params),
   evolutionConfig(owner,q),
   q.query("SELECT student_id,source_key FROM rewards_ledger WHERE owner=$1 AND kind IN ('attendance','workout','achievement','promotion','challenge')"+(studentId?" AND student_id=$2":""),params)
 ]);
 const data=rows.rows.map(r=>JSON.parse(r.payload) as Entry),students=data.filter((e):e is Student=>e.kind==="student"&&!e.demo);
 const entries=new Map<string,Entry[]>(),days=new Map<string,string[]>(),history=new Map<string,EvolutionEvent[]>();
 for(const e of data)if(e.kind==="session"){const a=entries.get(e.studentId)||[];a.push(e);entries.set(e.studentId,a)}
 for(const a of attendance.rows){const ds=days.get(a.student_id)||[];ds.push(a.day);days.set(a.student_id,ds)}
 for(const e of events.rows){const h=history.get(e.student_id)||[];h.push(e);history.set(e.student_id,h)}
 const seen=new Map<string,Set<string>>();
 for(const e of existing.rows){const keys=seen.get(e.student_id)||new Set<string>();keys.add(e.source_key);seen.set(e.student_id,keys)}
 let inserted=0;
 // Batch inserts keep the unique source constraints authoritative. Owner lock protects redemption balances.
 for(const s of students){
   const credits=rewardCredits(config,entries.get(s.id)||[],days.get(s.id)||[],history.get(s.id)||[],ev.rules,day).filter(c=>!seen.get(s.id)?.has(c.key));
   if(!credits.length)continue;
   const r=await q.query(`INSERT INTO rewards_ledger(owner,student_id,source_key,kind,amount,label,day)
    SELECT $1,$2,x.key,x.kind,x.amount,x.label,x.day::date FROM jsonb_to_recordset($3::jsonb)
    AS x(key text,kind text,amount integer,label text,day text)
    ON CONFLICT(owner,student_id,source_key) DO NOTHING RETURNING source_key`,[owner,s.id,JSON.stringify(credits)]);
   inserted+=r.rowCount||0;
 }
 return inserted;
}
export const redemptionSelect=`SELECT r.id::text,r.student_id AS "studentId",r.reward_id::text AS "rewardId",r.title,r.cost,r.status,r.version,r.requested_day::text AS "requestedDay",r.updated_day::text AS "updatedDay",e.reason,e.actor_name AS actor
 FROM rewards_redemptions r LEFT JOIN rewards_redemption_events e ON e.owner=r.owner AND e.redemption_id=r.id AND e.version=r.version`;
export async function rewardRedemption(owner:string,id:string,q:Queryer=database()):Promise<Redemption|null>{
 const r=await q.query(redemptionSelect+" WHERE r.owner=$1 AND r.id=$2",[owner,id]);
 if(!r.rowCount)return null;
 const events=(await q.query("SELECT version,status,actor_name AS actor,reason,day::text FROM rewards_redemption_events WHERE owner=$1 AND redemption_id=$2 ORDER BY version",[owner,id])).rows;
 return {...r.rows[0],events};
}
export async function rewardWallet(owner:string,student:Student,preview:boolean,offset=0):Promise<Wallet>{
 const q=database(),sid=student.id;
 const [config,catalog,balance,ledger,redemptions,used]=await Promise.all([
   rewardConfig(owner,q),rewardCatalog(owner,false,q),rewardBalance(owner,sid,q),
   q.query('SELECT l.source_key AS key,l.kind,l.amount,l.label,l.day::text,l.recorded_at AS "recordedAt"'+(preview?",COALESCE(NULLIF(a.display_name,''),a.email) AS actor":"")+' FROM rewards_ledger l LEFT JOIN auth_users a ON l.actor_id=a.id WHERE l.owner=$1 AND l.student_id=$2 ORDER BY l.recorded_at DESC,l.source_key LIMIT 51 OFFSET $3',[owner,sid,offset]),
   q.query(redemptionSelect+" WHERE r.owner=$1 AND r.student_id=$2 ORDER BY CASE WHEN r.status IN ('requested','approved') THEN 0 ELSE 1 END,r.requested_at DESC LIMIT 100",[owner,sid]),
   q.query("SELECT COALESCE(SUM(cost) FILTER(WHERE status='delivered'),0)::text spent,COALESCE(SUM(cost) FILTER(WHERE status IN ('requested','approved')),0)::text reserved FROM rewards_redemptions WHERE owner=$1 AND student_id=$2",[owner,sid])
 ]);
 return {student:{id:sid,name:student.name},...balance,spent:Number(used.rows[0].spent),reserved:Number(used.rows[0].reserved),ledger:ledger.rows.slice(0,50),redemptions:redemptions.rows,config,catalog,preview,hasMore:ledger.rows.length>50,historyOffset:offset};
}
export async function rewardDashboard(owner:string,offset=0,status?:RedemptionStatus):Promise<RewardsDashboard>{
 const q=database();
 const [config,catalog,students,redemptions,totals]=await Promise.all([
   rewardConfig(owner,q),rewardCatalog(owner,true,q),
   q.query(`SELECT g.id,g.payload::jsonb->>'name' AS name,COALESCE(l.balance,0)::text balance,COALESCE(l.earned,0)::text earned,COALESCE(r.reserved,0)::text reserved
     FROM gym_entries g LEFT JOIN (SELECT student_id,SUM(amount) balance,SUM(amount) FILTER(WHERE kind IN ('attendance','workout','achievement','promotion','challenge')) earned FROM rewards_ledger WHERE owner=$1 GROUP BY student_id) l ON g.id=l.student_id
     LEFT JOIN (SELECT student_id,SUM(cost) reserved FROM rewards_redemptions WHERE owner=$1 AND status IN ('requested','approved') GROUP BY student_id) r ON g.id=r.student_id
     WHERE g.owner=$1 AND ${realStudent} ORDER BY name,g.id`,[owner]),
   q.query(redemptionSelect.replace("SELECT r.id","SELECT g.payload::jsonb->>'name' AS \"studentName\",r.id")+" JOIN gym_entries g ON g.owner=r.owner AND g.id=r.student_id WHERE r.owner=$1 AND g.payload::jsonb->>'kind'='student' AND COALESCE(g.payload::jsonb->>'demo','false')<>'true' "+(status?" AND r.status=$3":"")+" ORDER BY CASE WHEN r.status IN ('requested','approved') THEN 0 ELSE 1 END,r.requested_at DESC,r.id LIMIT 51 OFFSET $2",status?[owner,offset,status]:[owner,offset]),
   q.query(`SELECT COALESCE(SUM(cost) FILTER(WHERE status='delivered'),0)::text spent,COALESCE(SUM(cost) FILTER(WHERE status IN ('requested','approved')),0)::text reserved,COUNT(*) FILTER(WHERE status='requested')::text pending FROM rewards_redemptions WHERE owner=$1`,[owner])
 ]);
 const list:WalletRow[]=students.rows.map(r=>({...r,balance:Number(r.balance),earned:Number(r.earned),reserved:Number(r.reserved)}));
 return {config,catalog,students:list,redemptions:redemptions.rows.slice(0,50),totals:{balance:list.reduce((a,b)=>a+b.balance,0),earned:list.reduce((a,b)=>a+b.earned,0),spent:Number(totals.rows[0].spent),reserved:Number(totals.rows[0].reserved),pending:Number(totals.rows[0].pending)},hasMore:redemptions.rows.length>50,offset};
}
