import {publicLineCounts} from "./line-server";
import {database} from "@/db/portable";
import type {User} from "./portable-auth";
import {memberStudent} from "./academy-account";
import {academyClock} from "./appointments";
import {shift,today,type Session,type Entry,type Machine} from "./gym";
import type {Floor,Station} from "./floor-plan";
import {rank,type ClubRecord,type Usage} from "./club";
import {rewardBalance,rewardConfig} from "./rewards-server";
import {metrics,heatReport,type TimeLog,type Studio,type Sign,type Broadcast,type Missions} from "./studio";
export const noStore={"Cache-Control":"private, no-store","Referrer-Policy":"no-referrer"};
export const answer=(value:unknown,status=200)=>Response.json(value,{status,headers:noStore});
export class Reject extends Error{constructor(msg:string,readonly status=409){super(msg)}}
export async function floor(owner:string){
 const q=database();
 const [rooms,devices,busy]=await Promise.all([
  q.query<{plan:Floor}>("SELECT plan FROM gym_floor_maps WHERE owner=$1",[owner]),
  q.query<Station&{nextCheck:string}>("SELECT id,payload::jsonb->>'name' AS name,payload::jsonb->>'area' AS area,payload::jsonb->>'icon' AS icon,payload::jsonb->>'nextCheck' AS \"nextCheck\",payload::jsonb->>'status' AS status FROM gym_entries WHERE owner=$1 AND payload::jsonb->>'kind'='machine' ORDER BY name,id",[owner]),
  q.query("SELECT machine_id FROM equipment_use WHERE owner=$1 AND ended IS NULL",[owner])
 ]);
 return {plan:rooms.rows[0]?.plan??null,stations:devices.rows,busy:busy.rows.map(r=>r.machine_id as string)};
}
export async function studio(u:User,days:number):Promise<Studio>{
 const owner=u.owner,day=today(),from=shift(day,1-days),start=Date.parse(from+"T00:00:00-03:00"),now=Date.now();
 const db=database();
 const [map,usage,counts,work,screen]=await Promise.all([
  floor(owner),
  db.query<TimeLog>(`SELECT machine_id,started,ended,COALESCE(payload::jsonb->>'cancelled','false')='true' AS cancelled FROM equipment_use WHERE owner=$1 AND (ended>$2 OR ended IS NULL) AND started<=$3`,[owner,start,now]),
  db.query(`WITH recent AS (SELECT machine,MAX(closed_at) AS last FROM studio_service WHERE owner=$1 GROUP BY machine)
    SELECT e.id,i.hours, COALESCE(SUM(GREATEST(0,LEAST(COALESCE(u.ended,$2),$2)-GREATEST(u.started,COALESCE((extract(epoch from r.last)*1000)::bigint,0)))) FILTER (WHERE u.started IS NOT NULL),0)::float8 AS duration
    FROM gym_entries e LEFT JOIN recent r ON r.machine=e.id LEFT JOIN studio_interval i ON i.owner=e.owner AND i.machine=e.id
    LEFT JOIN equipment_use u ON u.owner=e.owner AND u.machine_id=e.id AND COALESCE(u.payload::jsonb->>'cancelled','false')<>'true'
    WHERE e.owner=$1 AND e.payload::jsonb->>'kind'='machine' GROUP BY e.id,i.hours`,[owner,now]),
  db.query(`SELECT id,machine,kind,note,due::text,blocked,photo IS NOT NULL AS photo,to_char(closed_at AT TIME ZONE 'America/Sao_Paulo','YYYY-MM-DD') AS closed,resolution,supplier,cents FROM studio_service WHERE owner=$1 ORDER BY (closed_at IS NOT NULL),closed_at DESC,due,id`,[owner]),
  db.query<Sign>("SELECT notice,promo,show_map AS map,theme,version,digest IS NOT NULL AS enabled FROM studio_screen WHERE owner=$1",[owner])
 ]);
 const hours=new Map(counts.rows.map(k=>[k.id,k]));
 const stations=map.stations.map(m=>({...m,hours:(hours.get(m.id)?.duration??0)/3600000,interval:hours.get(m.id)?.hours??0}));
 return {...map,stations,day,days,from,work:work.rows,heat:heatReport(stations.map(m=>m.id),usage.rows,start,now),canPair:u.isOwner,sign:screen.rows[0]??{theme:"dark",notice:"",promo:"",enabled:false,map:false,version:0}};
}
export async function missions(u:User):Promise<Missions>{
 const db=database(),sid=await memberStudent(db,u),day=today(),o=u.owner;
 if(!sid)throw new Reject("Vínculo inativo.",403);
 const [logs,att,consent,config,balance,ledger]=await Promise.all([
  db.query("SELECT payload FROM gym_entries WHERE owner=$1 AND payload::jsonb->>'kind'='session' AND payload::jsonb->>'studentId'=$2",[o,sid]),
  db.query("SELECT day::text FROM attendance_confirmations WHERE owner=$1 AND student_id=$2 AND day<=$3",[o,sid,day]),
  db.query("SELECT alias,enabled FROM studio_consent WHERE owner=$1 AND student_id=$2 AND user_id=$3",[o,sid,u.id]),
  rewardConfig(o),rewardBalance(o,sid),db.query("SELECT COALESCE(sum(amount),0)::int AS pts FROM rewards_ledger WHERE owner=$1 AND student_id=$2 AND day=$3 AND kind IN ('attendance','workout','promotion','achievement','challenge')",[o,sid,day])
 ]);
 const pref=consent.rows[0];
 return {...metrics(logs.rows.map(e=>JSON.parse(e.payload) as Session),att.rows.map(a=>a.day),day),alias:pref?.alias??"",consent:pref?.enabled??false,active:config.active,balance:balance.balance,attendancePoints:config.rules.attendance,workoutPoints:config.rules.workout,earnedToday:ledger.rows[0].pts,eligible:!!config.startDay&&config.active&&day>=config.startDay};
}
export async function screenData(owner:string,settings:{notice:string;promo:string;show_map:boolean;theme?:Sign["theme"]}):Promise<Broadcast>{
 const db=database(),{day,minute}=academyClock();
 const [map,classes,records,permissions,counts]=await Promise.all([
  floor(owner),
  db.query(`SELECT name,day::text,start_min AS start FROM suite_classes WHERE owner=$1 AND status='open' AND (day>$2 OR (day=$2 AND start_min>=$3)) ORDER BY day,start_min LIMIT 4`,[owner,day,minute]),
  db.query("SELECT payload FROM club_records WHERE owner=$1 AND payload::jsonb->>'kind' IN ('challenge','settings','offer','subscription')",[owner]),
  db.query(`SELECT c.student_id,c.alias FROM studio_consent c JOIN auth_users u ON u.id=c.user_id AND u.role='student'
    JOIN club_members m ON m.owner=c.owner AND m.student_id=c.student_id AND m.enabled=1 AND m.email=u.email
    WHERE c.owner=$1 AND c.enabled`,[owner]),
  publicLineCounts(db,owner)
 ]);
 const club=records.rows.map(r=>JSON.parse(r.payload) as ClubRecord);
 const challenges=club.flatMap(r=>r.kind==="challenge"&&r.active&&r.start<=day&&r.end>=day?[{title:r.name,metric:r.metric,target:r.target,end:r.end}]:[]).slice(0,4);
 const noRank=new Set(club.flatMap(r=>r.kind==="offer"&&r.ranking===false?[r.id]:[]));
 const excluded=new Set(club.flatMap(r=>r.kind==="subscription"&&noRank.has(r.offerId)?[r.studentId]:[]));
 const aliases=new Map(permissions.rows.filter(m=>!excluded.has(m.student_id)).map(m=>[m.student_id,String(m.alias)]));
 const leaders:Broadcast["leaders"]=[];
 if(aliases.size){
  const ids=[...aliases.keys()];
  const [data,usage]=await Promise.all([
   db.query(`SELECT payload FROM gym_entries WHERE owner=$1 AND ((payload::jsonb->>'kind'='student' AND id=ANY($2::text[])) OR (payload::jsonb->>'kind' IN ('checkin','assessment','session') AND payload::jsonb->>'studentId'=ANY($2::text[])))`,[owner,ids]),
   db.query(`SELECT machine_id AS "machineId",student_id AS "studentId",started,ended,day,payload::jsonb->>'cancelled'='true' AS cancelled FROM equipment_use WHERE owner=$1 AND student_id=ANY($2::text[]) AND day>=$3`,[owner,ids,day.slice(0,7)+"-01"])
  ]);
  const ranks=rank(data.rows.map(x=>JSON.parse(x.payload) as Entry),usage.rows as Usage[],club,day.slice(0,7));
  for(const r of ranks)if(r.points>0&&aliases.has(r.studentId)&&leaders.length<5)leaders.push({alias:aliases.get(r.studentId)!,points:r.points});
 }
 let portal="";try{const link=new URL(process.env.APP_URL||"");if(link.protocol==="https:")portal=link.origin+"/aluno"}catch{}
 const stations=map.stations.map(({id,name,area,icon,status})=>({id,name,area,...(icon?{icon}:{}),status,waiting:status==="Disponível"?(counts.get(id)??0):0}));
 return {day,stamp:Date.now(),portal,theme:settings.theme??"dark",notice:settings.notice,promo:settings.promo,leaders,classes:classes.rows,challenges,stations,busy:map.busy,plan:settings.show_map?map.plan:null};
}
