import {saveCatalog} from "@/lib/catalog";
import {randomUUID,createHash} from "node:crypto";
import {readFile,stat} from "node:fs/promises";
import {database} from "@/db/portable";
import {currentUser,sameOrigin,verifyPassword,attemptDelay,type User} from "@/lib/portable-auth";
import {activeSession,lockAcademy,memberStudent,membership,type Q} from "@/lib/academy-account";
import {suiteAction,suiteModules,coachCatalog,type SuiteModule} from "@/lib/tribo-suite";
import {activateEnrollment,enrollmentPending} from "@/lib/suite-enrollment";
import {aiEnabled,suggestCoach} from "@/lib/suite-coach";
import {entrySchema,today,shift,type Student,type Plan} from "@/lib/gym";
import {academyClock,futureSlot} from "@/lib/appointments";
import {day as dateSchema} from "@/lib/finance";
import type {PoolClient} from "pg";
export const runtime="nodejs";
const json=(data:unknown,status=200)=>Response.json(data,{status,headers:{"Cache-Control":"private, no-store","Referrer-Policy":"no-referrer"}});
class Fault extends Error{constructor(message:string,readonly status=409){super(message)}}
const reject=(message:string,status=409):never=>{throw new Fault(message,status)};
const rows=async(c:Q,sql:string,args:any[]=[])=> (await c.query(sql,args)).rows;
const one=async(c:Q,sql:string,args:any[]=[])=> (await c.query(sql,args)).rows[0];
const validStudent=async(c:Q,o:string,s:string)=>{const r=await membership(c,o,s,true);if(!r)reject("Aluno não encontrado.",404);return r!};
const students=async(c:Q,o:string)=>rows(c,`SELECT id,payload::jsonb->>'name' AS name,COALESCE(payload::jsonb->>'unit','') AS unit,payload::jsonb->'membership' AS membership FROM gym_entries WHERE owner=$1 AND payload::jsonb->>'kind'='student' AND COALESCE(payload::jsonb->>'demo','false')='false' ORDER BY name`,[o]);
const units=async(c:Q,o:string)=>rows(c,"SELECT id::text,name,address,active FROM suite_units WHERE owner=$1 ORDER BY name",[o]);
const professionals=async(c:Q,o:string)=>rows(c,`SELECT u.id,COALESCE(NULLIF(u.display_name,''),CASE WHEN u.role='teacher' THEN 'Professor' ELSE 'Administrador' END) AS name FROM auth_users u LEFT JOIN staff_accounts s ON s.user_id=u.id WHERE (u.id=$1 AND u.role='admin' AND s.user_id IS NULL) OR (s.owner=$1 AND s.enabled AND s.activated_at IS NOT NULL AND u.role IN ('admin','teacher')) ORDER BY name`,[o]);
const audit=async(c:Q,u:User,module:string,action:string,entity:string)=>c.query("INSERT INTO suite_audit(owner,actor_id,module,action,entity) VALUES($1,$2,$3,$4,$5)",[u.owner,u.id,module,action,entity]);
const validUnit=async(c:Q,o:string,id:string|null)=>{if(!id)return null;const unit=await one(c,"SELECT name,active FROM suite_units WHERE owner=$1 AND id=$2",[o,id]);if(!unit?.active)reject("Unidade inválida ou inativa.");return unit.name as string};
const norm=(s:string)=>s.normalize("NFC").trim().replace(/\s+/g," ").toLocaleLowerCase("pt-BR");
const digest=(id:string,title:string,body:string)=>createHash("sha256").update(JSON.stringify([id,title,body])).digest("hex");
function allowed(u:User,m:SuiteModule){if(u.role==="student")return ["sign","classes","store"].includes(m);if(u.role==="teacher")return ["coach","classes"].includes(m);if(m==="safe")return u.isOwner;return true}
async function enrollmentRows(c:Q,o:string,sid?:string){
 return rows(c,`SELECT e.student_id,e.lead_id::text,e.first_due::text,e.contract_id::text,e.activated_at,d.status AS contract_status,
 EXISTS(SELECT 1 FROM pay_invoices p WHERE p.owner=e.owner AND p.student_id=e.student_id AND p.due=e.first_due AND p.status='paid') AS paid,
 g.payload::jsonb->>'name' AS student_name FROM suite_enrollments e JOIN gym_entries g ON g.owner=e.owner AND g.id=e.student_id
 LEFT JOIN suite_contracts d ON d.owner=e.owner AND d.id=e.contract_id WHERE e.owner=$1 AND ($2::text IS NULL OR e.student_id=$2) ORDER BY e.created_at DESC`,[o,sid||null]);
}
async function riskRows(c:Q,o:string){
 const all=await rows(c,`SELECT g.id,g.payload::jsonb->>'name' AS name,g.payload::jsonb->>'unit' AS unit,g.payload::jsonb->'membership' AS membership,
 (SELECT MAX(v.payload::jsonb->>'date') FROM gym_entries v WHERE v.owner=g.owner AND v.payload::jsonb->>'studentId'=g.id AND v.payload::jsonb->>'kind'='checkin' AND v.payload::jsonb->>'date'<=$2) AS last_visit,
 (SELECT MAX(f.created_at) FROM suite_followups f WHERE f.owner=g.owner AND f.student_id=g.id) AS last_followup
 FROM gym_entries g WHERE g.owner=$1 AND g.payload::jsonb->>'kind'='student' AND COALESCE(g.payload::jsonb->>'demo','false')='false' ORDER BY name`,[o,today()]);
 return all.map(s=>({...s,risk:s.membership?.status==="Pausado"?"Pausado":!s.last_visit?"Sem presença registrada":s.last_visit<shift(today(),-14)?"Ausência 15+ dias":s.last_visit<=shift(today(),-7)?"Ausência 7+ dias":s.membership?.due&&s.membership.due<=shift(today(),7)?"Vencimento próximo":"Regular"}));
}
async function insights(c:Q,o:string,from:string,to:string,unitName:string|null){
 const p=await riskRows(c,o),selected=p.filter(s=>unitName===null||s.unit===unitName),ids=selected.map(s=>s.id);
 const attendance=await rows(c,`SELECT payload::jsonb->>'date' AS day,COUNT(DISTINCT payload::jsonb->>'studentId')::int AS count FROM gym_entries WHERE owner=$1 AND payload::jsonb->>'kind'='checkin' AND payload::jsonb->>'studentId'=ANY($2::text[]) AND payload::jsonb->>'date' BETWEEN $3 AND $4 GROUP BY 1 ORDER BY 1`,[o,ids,from,to]);
 const receipts=await one(c,`SELECT COALESCE(SUM(ROUND((payload::jsonb->>'amount')::numeric*100)),0)::bigint AS cents,COUNT(*)::int AS count FROM club_records WHERE owner=$1 AND payload::jsonb->>'kind'='payment' AND payload::jsonb->>'studentId'=ANY($2::text[]) AND payload::jsonb->>'date' BETWEEN $3 AND $4`,[o,ids,from,to]);
 const finance=await one(c,`SELECT COALESCE(SUM(CASE WHEN direction='income' THEN amount_cents ELSE 0 END),0)::bigint AS income,COALESCE(SUM(CASE WHEN direction='expense' THEN amount_cents ELSE 0 END),0)::bigint AS expense FROM finance_entries WHERE owner=$1 AND NOT cancelled AND settled_on BETWEEN $2::date AND $3::date`,[o,from,to]);
 const lead=await one(c,`SELECT COUNT(*)::int AS total,COUNT(*) FILTER (WHERE stage='won')::int AS won FROM suite_leads WHERE owner=$1 AND created_at>=($2::date::timestamp AT TIME ZONE 'America/Sao_Paulo') AND created_at<(($3::date+1)::timestamp AT TIME ZONE 'America/Sao_Paulo') AND ($4::text IS NULL OR unit_id IN (SELECT id FROM suite_units WHERE owner=$1 AND name=$4))`,[o,from,to,unitName]);
 const visits=await one(c,`SELECT COUNT(*) FILTER (WHERE exited_at IS NULL)::int AS inside FROM access_visits WHERE owner=$1 AND student_id=ANY($2::text[])`,[o,ids]);
 const sales=await one(c,`SELECT COALESCE(SUM(total_cents),0)::bigint AS cents,COUNT(*)::int AS count FROM (SELECT owner,total_cents,day,unit_id FROM suite_sales UNION ALL SELECT owner,total,paid,unit_id FROM store_orders WHERE stage IN ('paid','ready','done') AND total>0) history WHERE owner=$1 AND day BETWEEN $2::date AND $3::date AND ($4::text IS NULL OR unit_id IN (SELECT id FROM suite_units WHERE owner=$1 AND name=$4))`,[o,from,to,unitName]);
 return {total:selected.length,active:selected.filter(s=>s.membership?.status==="Ativo"&&s.membership?.due>=today()).length,atRisk:selected.filter(s=>s.risk.startsWith("Ausência")).length,attendance,receipts,finance,lead,visits,sales};
}
async function backupStatus(){
 // Status is supplied by the external backup volume at runtime.
 try{const file=process.env.BACKUP_STATUS_FILE||"/backup-status/status.json";const st=await stat(/*turbopackIgnore: true*/ file);if(st.size>4096)return null;const r=JSON.parse(await readFile(/*turbopackIgnore: true*/ file,"utf8"));
  if(!["success","error","disabled","running"].includes(r.status))return null;return {status:r.status,at:typeof r.at==="string"?r.at:null,lastSuccess:typeof r.lastSuccess==="string"?r.lastSuccess:null,bytes:Number(r.bytes)||0};
 }catch{return null}
}
export async function GET(req:Request){
 const u=await currentUser(req);if(!u)return json({error:"Entre para continuar."},401);
 const url=new URL(req.url),mod=url.searchParams.get("module") as SuiteModule;
 if(!suiteModules.includes(mod)||!allowed(u,mod))return json({error:"Acesso restrito."},403);
 const c=database(),o=u.owner,d=today(),sid=u.role==="student"?await memberStudent(c,u):null;
 if(u.role==="student"&&!sid)return json({error:"Aluno não encontrado."},404);
 try{
  let result:unknown={};
  if(mod==="connect"){
   const [leads,people,offers,branches,risk,enroll,followups]=await Promise.all([rows(c,"SELECT id::text,name,email,phone,contact_allowed,source,stage,next_contact::text,trial_day::text,notes,unit_id::text,student_id,version,created_at FROM suite_leads WHERE owner=$1 ORDER BY updated_at DESC",[o]),students(c,o),rows(c,"SELECT payload::jsonb AS data FROM club_records WHERE owner=$1 AND payload::jsonb->>'kind'='offer' AND payload::jsonb->>'active'='true'",[o]),units(c,o),riskRows(c,o),enrollmentRows(c,o),rows(c,"SELECT f.id::text,f.student_id,f.note,f.followup_day::text,f.created_at,g.payload::jsonb->>'name' AS student_name FROM suite_followups f JOIN gym_entries g ON g.owner=f.owner AND g.id=f.student_id WHERE f.owner=$1 ORDER BY f.created_at DESC LIMIT 100",[o])]);
   result={leads,students:people,offers:offers.map(r=>r.data),units:branches,risk,enrollments:enroll,followups};
  }else if(mod==="sign"){
   const docs=await rows(c,`SELECT d.id::text,d.student_id,d.title,d.body,d.document_hash,d.status,d.created_at,d.signed_at,d.signed_name,d.void_reason,g.payload::jsonb->>'name' AS student_name FROM suite_contracts d JOIN gym_entries g ON g.owner=d.owner AND g.id=d.student_id WHERE d.owner=$1 AND ($2::text IS NULL OR d.student_id=$2) ORDER BY d.created_at DESC`,[o,sid||null]);
   result={docs,enrollments:await enrollmentRows(c,o,sid||undefined),students:u.role==="admin"?await students(c,o):undefined};
  }else if(mod==="store"){
   const products=await rows(c,"SELECT id::text,sku,name,price_cents,stock,min_stock,active,version,(SELECT revision FROM catalog_photos x WHERE x.owner=suite_products.owner AND x.category='product' AND x.item=suite_products.id::text) AS image FROM suite_products WHERE owner=$1 AND ($2 OR active) ORDER BY name",[o,u.role==="admin"]);
   result=u.role==="student"?{products:products.map(({id,name,price_cents,stock,image})=>({id,name,price_cents,image,available:stock>0}))}:{products,students:await students(c,o),units:await units(c,o),sales:await rows(c,"SELECT s.id::text,s.product_name,s.quantity,s.total_cents,s.method,s.day::text,u.name AS unit_name,EXISTS(SELECT 1 FROM suite_returns r WHERE r.owner=s.owner AND r.sale_id=s.id) AS returned FROM suite_sales s LEFT JOIN suite_units u ON u.owner=s.owner AND u.id=s.unit_id WHERE s.owner=$1 ORDER BY s.created_at DESC LIMIT 100",[o]),stock:await rows(c,"SELECT s.id::text,p.name,s.quantity,s.reason,s.created_at FROM suite_stock s JOIN suite_products p ON p.owner=s.owner AND p.id=s.product_id WHERE s.owner=$1 ORDER BY s.created_at DESC LIMIT 100",[o])};
  }else if(mod==="classes"){
   const list=await rows(c,`SELECT a.id::text,a.name,a.day::text,a.start_min,a.end_min,a.capacity,a.status,a.teacher_id,COALESCE(NULLIF(u.display_name,''),'Equipe') AS teacher_name,b.name AS unit_name,
 (SELECT COUNT(*)::int FROM suite_bookings x WHERE x.owner=a.owner AND x.class_id=a.id AND x.status IN ('booked','attended','missed')) AS booked,
 (SELECT COUNT(*)::int FROM suite_bookings x WHERE x.owner=a.owner AND x.class_id=a.id AND x.status='waiting') AS waiting,
 (SELECT x.status FROM suite_bookings x WHERE x.owner=a.owner AND x.class_id=a.id AND x.student_id=$2) AS my_status
 FROM suite_classes a JOIN auth_users u ON u.id=a.teacher_id LEFT JOIN suite_units b ON b.owner=a.owner AND b.id=a.unit_id
 WHERE a.owner=$1 AND a.day >= $3::date AND ($4::text<>'teacher' OR a.teacher_id=$5) ORDER BY a.day,a.start_min LIMIT 300`,[o,sid||null,shift(d,-14),u.role,u.id]);
   const bookings=u.role==="student"?[]:await rows(c,`SELECT b.class_id::text,b.student_id,b.status,g.payload::jsonb->>'name' AS student_name,b.booked_at FROM suite_bookings b JOIN suite_classes a ON a.owner=b.owner AND a.id=b.class_id JOIN gym_entries g ON g.owner=b.owner AND g.id=b.student_id WHERE b.owner=$1 AND a.day >= $2::date AND ($3::text<>'teacher' OR a.teacher_id=$4) ORDER BY b.booked_at`,[o,shift(d,-14),u.role,u.id]);
   result={classes:list,bookings,students:u.role==="admin"?await students(c,o):undefined,units:u.role==="admin"?await units(c,o):undefined,teachers:u.role==="admin"?await professionals(c,o):undefined,minute:academyClock().minute};
  }else if(mod==="coach")result={students:(await students(c,o)).map(({id,name,unit})=>({id,name,unit})),aiEnabled:aiEnabled()};
  else if(mod==="multi")result={units:await units(c,o),students:await students(c,o)};
  else if(mod==="insights"){
   const from=url.searchParams.get("from")||d.slice(0,7)+"-01",to=url.searchParams.get("to")||d;
   if(!dateSchema.safeParse(from).success||!dateSchema.safeParse(to).success||from>to||to>d||from<shift(to,-366))return json({error:"Escolha um período de até 367 dias até hoje."},400);
   const branches=await units(c,o),unitId=url.searchParams.get("unit"),branch=unitId?branches.find(x=>x.id===unitId):null;
   if(unitId&&!branch)return json({error:"Unidade inválida."},400);
   result={from,to,units:branches,unitId:unitId||"",metrics:await insights(c,o,from,to,branch?.name||null)};
  }else if(mod==="safe")result={backup:await backupStatus(),audit:await rows(c,"SELECT id,module,action,entity,created_at FROM suite_audit WHERE owner=$1 ORDER BY created_at DESC,id DESC LIMIT 150",[o])};
  return json({...result as object,day:d,role:u.role,canConfigure:u.isOwner});
 }catch{return json({error:"Não foi possível consultar o módulo."},500)}
}
function actionModule(a:string):SuiteModule{
 if(a.startsWith("lead")||["enroll","followup"].includes(a))return "connect";
 if(a.startsWith("contract"))return "sign";
 if(a.startsWith("unit")||a==="assignUnit")return "multi";
 if(a.startsWith("coach"))return "coach";
 if(a.startsWith("class")||["book","unbook"].includes(a))return "classes";
 return "store";
}
async function eligible(c:Q,o:string,sid:string){
 const m=await validStudent(c,o,sid);if(!m.m||!m.consistent||m.m.status!=="Ativo"||!m.m.due||m.m.due<today()||await enrollmentPending(c,o,sid))reject("Regularize a matrícula e o plano antes de reservar.");
 const disabled=await one(c,"SELECT 1 FROM club_members WHERE owner=$1 AND student_id=$2 AND enabled=0 AND NOT EXISTS(SELECT 1 FROM club_members b WHERE b.owner=$1 AND b.student_id=$2 AND b.enabled=1)",[o,sid]);if(disabled)reject("Portal do aluno desativado.");
}
async function overlap(c:Q,o:string,sid:string,cls:any){
 return !!(await c.query(`SELECT 1 FROM suite_bookings b JOIN suite_classes a ON a.owner=b.owner AND a.id=b.class_id WHERE b.owner=$1 AND b.student_id=$2 AND b.status='booked' AND a.status='open' AND a.id<>$3 AND a.day=$4::date AND a.start_min<$5 AND a.end_min>$6 LIMIT 1`,[o,sid,cls.id,cls.day,cls.end_min,cls.start_min])).rowCount;
}
async function promote(c:Q,o:string,cls:any){
 const n=await one(c,"SELECT COUNT(*)::int n FROM suite_bookings WHERE owner=$1 AND class_id=$2 AND status='booked'",[o,cls.id]);
 let free=cls.capacity-n.n;if(free<=0)return;
 for(const w of await rows(c,"SELECT student_id FROM suite_bookings WHERE owner=$1 AND class_id=$2 AND status='waiting' ORDER BY booked_at,student_id",[o,cls.id])){
  let ok=true;try{await eligible(c,o,w.student_id);if(await overlap(c,o,w.student_id,cls))ok=false}catch(e){if(e instanceof Fault)ok=false;else throw e}
  await c.query("UPDATE suite_bookings SET status=$4,updated_at=now() WHERE owner=$1 AND class_id=$2 AND student_id=$3",[o,cls.id,w.student_id,ok?"booked":"cancelled"]);
  if(ok&&--free===0)break;
 }
}
export async function POST(req:Request){
 if(!sameOrigin(req))return json({error:"Origem inválida."},403);
 const u=await currentUser(req);if(!u)return json({error:"Entre para continuar."},401);
 let body:unknown;try{const raw=await req.text();if(raw.length>300000)return json({error:"Dados excedem o limite."},413);body=JSON.parse(raw)}catch{return json({error:"Dados inválidos."},400)}
 const p=suiteAction.safeParse(body);if(!p.success)return json({error:"Confira os campos informados."},400);
 const v=p.data,mod=actionModule(v.action),o=u.owner;
 if(!allowed(u,mod)||u.role==="student"&&!["contractSign","book","unbook"].includes(v.action)||u.role==="teacher"&&!["coachSuggest","coachPublish","classAttendance","classFinish"].includes(v.action)||mod==="multi"&&!u.isOwner)return json({error:"Operação não autorizada."},403);
 if(v.action==="contractSign"&&u.role!=="student")return json({error:"O aceite deve ser feito pelo titular da conta de aluno."},403);
 if(v.action==="contractSign"&&await attemptDelay("suite-sign:"+u.id))return json({error:"Aguarde antes de tentar novamente."},429);
 const c=await database().connect();
 try{
  await c.query("BEGIN");await lockAcademy(c,o);
  if(!await activeSession(c,req,u))reject("Sessão expirada.",401);
  const sid=u.role==="student"?await memberStudent(c,u):null;
  if(u.role==="student"&&!sid)reject("Conta sem aluno vinculado.",404);
  let entity="id" in v?v.id:"studentId" in v?v.studentId||"":v.action;
  if(v.action==="leadCreate"||v.action==="leadEdit"){
   await validUnit(c,o,v.unitId);
   if(v.contactAllowed&&!/^\d{10,15}$/.test(v.phone.replace(/\D/g,"")))reject("Informe o telefone autorizado.",400);
   const args=[o,v.id,v.name,v.email.toLowerCase(),v.phone.replace(/\D/g,""),v.contactAllowed,v.source,v.stage,v.nextContact,v.trialDay,v.notes,v.unitId];
   if(v.action==="leadCreate")await c.query("INSERT INTO suite_leads(owner,id,name,email,phone,contact_allowed,consent_at,source,stage,next_contact,trial_day,notes,unit_id) VALUES($1,$2,$3,$4,$5,$6,CASE WHEN $6 THEN now() ELSE NULL END,$7,$8,$9,$10,$11,$12)",args);
   else if(!(await c.query("UPDATE suite_leads SET name=$3,email=$4,phone=$5,contact_allowed=$6,consent_at=CASE WHEN $6 AND contact_allowed AND phone=$5 THEN consent_at WHEN $6 THEN now() ELSE NULL END,source=$7,stage=$8,next_contact=$9,trial_day=$10,notes=$11,unit_id=$12,version=version+1,updated_at=now() WHERE owner=$1 AND id=$2 AND version=$13 AND stage<>'won'",[...args,v.version])).rowCount)reject("Contato alterado ou já convertido.");
  }else if(v.action==="leadMove"){
   if(!(await c.query("UPDATE suite_leads SET stage=$3,version=version+1,updated_at=now() WHERE owner=$1 AND id=$2 AND version=$4 AND stage<>'won'",[o,v.id,v.stage,v.version])).rowCount)reject("Contato alterado ou convertido.");
  }else if(v.action==="enroll"){
   const lead=await one(c,"SELECT * FROM suite_leads WHERE owner=$1 AND id=$2 AND version=$3 AND stage NOT IN ('won','lost') FOR UPDATE",[o,v.id,v.version]);
   if(!lead||!lead.email)reject("Informe e-mail válido no interessado antes de matricular.");
   if(v.due<today())reject("Vencimento inicial deve ser hoje ou futuro.");
   const offer=await one(c,"SELECT payload::jsonb AS data FROM club_records WHERE owner=$1 AND id=$2 AND payload::jsonb->>'kind'='offer' AND payload::jsonb->>'active'='true'",[o,v.offerId]);
   if(!offer?.data||Number(offer.data.price)<=0)reject("Selecione um plano ativo com mensalidade.");
   const email=String(lead.email).toLowerCase();if(await one(c,"SELECT 1 FROM auth_users WHERE email=$1 UNION ALL SELECT 1 FROM club_members WHERE email=$1",[email]))reject("E-mail já cadastrado; revise no Clube VIP.");
   const studentId=randomUUID(),unit=await validUnit(c,o,lead.unit_id),due=v.due,fee=Number(offer.data.price);
   const st=entrySchema.parse({kind:"student",id:studentId,name:lead.name,goal:"",notes:"",demo:false,unit:unit||"",membership:{plan:offer.data.name,fee,status:"Pendente",due}});
   const sub={kind:"subscription",id:"sub:"+studentId,studentId,offerId:v.offerId,due,status:"Pendente",price:fee};
   await c.query("INSERT INTO gym_entries(owner,id,payload,version) VALUES($1,$2,$3,1)",[o,studentId,JSON.stringify(st)]);
   await c.query("INSERT INTO club_records(owner,id,payload) VALUES($1,$2,$3)",[o,sub.id,JSON.stringify(sub)]);
   await c.query("INSERT INTO club_members(email,owner,student_id,enabled) VALUES($1,$2,$3,1)",[email,o,studentId]);
   await c.query("UPDATE suite_leads SET stage='won',student_id=$3,version=version+1,updated_at=now() WHERE owner=$1 AND id=$2",[o,v.id,studentId]);
   await c.query("INSERT INTO suite_enrollments(owner,student_id,lead_id,first_due) VALUES($1,$2,$3,$4)",[o,studentId,v.id,due]);
   entity=studentId;
  }else if(v.action==="followup"){await validStudent(c,o,v.studentId);await c.query("INSERT INTO suite_followups(owner,id,student_id,note,followup_day,actor_id) VALUES($1,$2,$3,$4,$5,$6)",[o,v.id,v.studentId,v.note,v.day,u.id]);
  }else if(v.action==="contractCreate"){
   const m=await validStudent(c,o,v.studentId),e=await one(c,"SELECT * FROM suite_enrollments WHERE owner=$1 AND student_id=$2 FOR UPDATE",[o,v.studentId]);
   if(v.enrollment&&(!e||e.activated_at||e.contract_id))reject("Matrícula sem possibilidade de novo documento. Cancele o pendente incorreto primeiro.");
   const text=v.enrollment?("Aluno: "+m.student.name+"\nPlano: "+(m.m?.plan||"")+"\nValor: R$ "+(m.m?.fee||0).toFixed(2)+"\nVencimento inicial: "+String(e.first_due instanceof Date?e.first_due.toISOString().slice(0,10):e.first_due).slice(0,10)+"\n\n"+v.body):v.body;
   await c.query("INSERT INTO suite_contracts(owner,id,student_id,title,body,document_hash,created_by) VALUES($1,$2,$3,$4,$5,$6,$7)",[o,v.id,v.studentId,v.title,text,digest(v.studentId,v.title,text),u.id]);
   if(v.enrollment)await c.query("UPDATE suite_enrollments SET contract_id=$3 WHERE owner=$1 AND student_id=$2",[o,v.studentId,v.id]);
  }else if(v.action==="contractVoid"){
   const d=await one(c,"SELECT student_id FROM suite_contracts WHERE owner=$1 AND id=$2 AND status='pending' FOR UPDATE",[o,v.id]);if(!d)reject("Somente documentos pendentes podem ser cancelados.");
   await c.query("UPDATE suite_contracts SET status='void',void_reason=$3 WHERE owner=$1 AND id=$2",[o,v.id,v.reason]);
   await c.query("UPDATE suite_enrollments SET contract_id=NULL WHERE owner=$1 AND contract_id=$2 AND activated_at IS NULL",[o,v.id]);
  }else if(v.action==="contractSign"){
   const m=await validStudent(c,o,sid!),a=await one(c,"SELECT password_hash FROM auth_users WHERE id=$1",[u.id]);
   if(!a||!verifyPassword(v.password,a.password_hash))reject("Senha incorreta.",400);
   if(norm(v.name)!==norm(m.student.name))reject("Digite seu nome completo conforme o cadastro.",400);
   const d=await one(c,"SELECT title,body,document_hash FROM suite_contracts WHERE owner=$1 AND id=$2 AND student_id=$3 AND status='pending' FOR UPDATE",[o,v.id,sid]);
   if(!d||d.document_hash!==v.hash||digest(sid!,d.title,d.body)!==v.hash)reject("Documento não está disponível ou foi alterado.");
   await c.query("UPDATE suite_contracts SET status='signed',signed_name=$3,signed_by=$4,signed_at=now() WHERE owner=$1 AND id=$2",[o,v.id,v.name,u.id]);
   await c.query("DELETE FROM auth_attempts WHERE subject=$1",["suite-sign:"+u.id]);await activateEnrollment(c,o,sid!);
  }else if(v.action==="productCreate")await c.query("INSERT INTO suite_products(owner,id,sku,name,price_cents,min_stock) VALUES($1,$2,$3,$4,$5,$6)",[o,v.id,v.sku.toUpperCase(),v.name,v.priceCents,v.minStock]);
  else if(v.action==="productEdit"){if(!(await c.query("UPDATE suite_products SET name=$3,price_cents=$4,min_stock=$5,active=$6,version=version+1 WHERE owner=$1 AND id=$2 AND version=$7",[o,v.id,v.name,v.priceCents,v.minStock,v.active,v.version])).rowCount)reject("Produto alterado.");
  }else if(v.action==="stock"){
   if(!(await c.query("UPDATE suite_products SET stock=stock+$3,version=version+1 WHERE owner=$1 AND id=$2 AND stock+$3 BETWEEN COALESCE((SELECT SUM(qty) FROM store_lots WHERE owner=$1 AND product=$2),0) AND 1000000",[o,v.productId,v.quantity])).rowCount)reject("Saldo insuficiente ou produto inexistente.");
   await c.query("INSERT INTO suite_stock(owner,id,product_id,quantity,reason,actor_id) VALUES($1,$2,$3,$4,$5,$6)",[o,v.id,v.productId,v.quantity,v.reason,u.id]);
  }else if(v.action==="sale"){
   const prior=await one(c,"SELECT product_id::text,quantity,unit_cents,method,student_id,unit_id::text FROM suite_sales WHERE owner=$1 AND id=$2",[o,v.id]);
   if(prior){if(prior.product_id!==v.productId||prior.quantity!==v.quantity||prior.unit_cents!==v.priceCents||prior.method!==v.method||prior.student_id!==v.studentId||prior.unit_id!==v.unitId)reject("Referência da venda já utilizada.");await c.query("COMMIT");return json({ok:true,replayed:true})}
   if(v.studentId)await validStudent(c,o,v.studentId);await validUnit(c,o,v.unitId);
   if(await one(c,"SELECT 1 FROM store_lots WHERE owner=$1 AND product=$2 AND qty>0",[o,v.productId]))reject("Use o novo PDV para vendas por lote.");
   const item=await one(c,"SELECT name,price_cents,stock,active FROM suite_products WHERE owner=$1 AND id=$2 FOR UPDATE",[o,v.productId]);
   if(!item?.active||item.price_cents!==v.priceCents||item.stock<v.quantity)reject("Preço, disponibilidade ou estoque mudou. Atualize.");
   const total=item.price_cents*v.quantity;if(total>100000000)reject("Valor de venda excede o limite.");
   await c.query("UPDATE suite_products SET stock=stock-$3,version=version+1 WHERE owner=$1 AND id=$2",[o,v.productId,v.quantity]);
   await c.query("INSERT INTO suite_sales(owner,id,product_id,student_id,product_name,quantity,unit_cents,total_cents,method,day,actor_id,unit_id) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)",[o,v.id,v.productId,v.studentId,item.name,v.quantity,v.priceCents,total,v.method,today(),u.id,v.unitId]);
   await c.query("INSERT INTO suite_stock(owner,id,product_id,quantity,reason,actor_id) VALUES($1,$2,$3,$4,$5,$6)",[o,v.id,v.productId,-v.quantity,"Venda "+v.id,u.id]);
   const financeId=v.id+":1";
   await c.query("INSERT INTO finance_entries(owner,id,direction,description,category,amount_cents,due,settled_on,method,notes,series_id,installment,installments) VALUES($1,$2,'income',$3,'Venda de produtos',$4,$5,$5,$6,$7,$8,1,1)",[o,financeId,("Loja: "+item.name+" × "+v.quantity).slice(0,160),total,today(),v.method,"Tribo Store "+v.id,v.id]);
   await c.query("INSERT INTO finance_events(owner,entry_id,action,snapshot) SELECT owner,id,'create',to_jsonb(f)-'owner' FROM finance_entries f WHERE owner=$1 AND id=$2",[o,financeId]);
  }else if(v.action==="saleReturn"){
   const sale=await one(c,"SELECT product_id::text,quantity,total_cents,product_name FROM suite_sales WHERE owner=$1 AND id=$2",[o,v.saleId]);
   if(!sale||await one(c,"SELECT 1 FROM suite_returns WHERE owner=$1 AND sale_id=$2",[o,v.saleId]))reject("Venda não encontrada ou já devolvida.");
   await c.query("INSERT INTO suite_returns(owner,id,sale_id,reason,restock,day,actor_id) VALUES($1,$2,$3,$4,$5,$6,$7)",[o,v.id,v.saleId,v.reason,v.restock,today(),u.id]);
   if(v.restock){
    if(!(await c.query("UPDATE suite_products SET stock=stock+$3,version=version+1 WHERE owner=$1 AND id=$2 AND stock+$3<=1000000",[o,sale.product_id,sale.quantity])).rowCount)reject("Limite de estoque excedido.");
    await c.query("INSERT INTO suite_stock(owner,id,product_id,quantity,reason,actor_id) VALUES($1,$2,$3,$4,$5,$6)",[o,v.id,sale.product_id,sale.quantity,"Devolução "+v.saleId,u.id]);
   }
   const fid=v.id+":1";
   await c.query("INSERT INTO finance_entries(owner,id,direction,description,category,amount_cents,due,settled_on,method,notes,series_id,installment,installments) VALUES($1,$2,'expense',$3,'Outras despesas',$4,$5,$5,$6,$7,$8,1,1)",[o,fid,("Devolução Loja: "+sale.product_name).slice(0,160),sale.total_cents,today(),v.method,"Tribo Store devolução "+v.saleId,v.id]);
   await c.query("INSERT INTO finance_events(owner,entry_id,action,snapshot) SELECT owner,id,'create',to_jsonb(f)-'owner' FROM finance_entries f WHERE owner=$1 AND id=$2",[o,fid]);
  }else if(v.action==="classCreate"){
   if(v.end<=v.start||!futureSlot(v.day,v.start))reject("Escolha um horário futuro válido.");
   await validUnit(c,o,v.unitId);if(!(await professionals(c,o)).some(x=>x.id===v.teacherId))reject("Professor não está ativo.");
   if(await one(c,"SELECT 1 FROM suite_classes WHERE owner=$1 AND teacher_id=$2 AND day=$3 AND status='open' AND start_min<$4 AND end_min>$5",[o,v.teacherId,v.day,v.end,v.start]))reject("Professor já possui aula neste horário.");
   await c.query("INSERT INTO suite_classes(owner,id,name,day,start_min,end_min,capacity,unit_id,teacher_id) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9)",[o,v.id,v.name,v.day,v.start,v.end,v.capacity,v.unitId,v.teacherId]);
  }else if(["classCancel","classFinish","book","unbook","classAttendance"].includes(v.action)){
   const a=v as Extract<typeof v,{action:"book"|"unbook"|"classCancel"|"classFinish"|"classAttendance"}>,cls=await one(c,"SELECT id::text,name,day::text,start_min,end_min,capacity,status,teacher_id FROM suite_classes WHERE owner=$1 AND id=$2 FOR UPDATE",[o,a.id]);
   if(!cls||cls.status!=="open"||u.role==="teacher"&&cls.teacher_id!==u.id)reject("Aula indisponível.");
   if(a.action==="classCancel"){
    if(!futureSlot(cls.day,cls.start_min))reject("A aula já começou; finalize a presença.");
    await c.query("UPDATE suite_classes SET status='cancelled' WHERE owner=$1 AND id=$2",[o,a.id]);await c.query("UPDATE suite_bookings SET status='cancelled',updated_at=now() WHERE owner=$1 AND class_id=$2 AND status IN ('booked','waiting')",[o,a.id]);
   }else if(a.action==="classFinish"){
    if(futureSlot(cls.day,cls.end_min)||await one(c,"SELECT 1 FROM suite_bookings WHERE owner=$1 AND class_id=$2 AND status='booked'",[o,a.id]))reject("Aguarde o final e registre todas as presenças/faltas.");
    await c.query("UPDATE suite_classes SET status='done' WHERE owner=$1 AND id=$2",[o,a.id]);await c.query("UPDATE suite_bookings SET status='cancelled',updated_at=now() WHERE owner=$1 AND class_id=$2 AND status='waiting'",[o,a.id]);
   }else if(a.action==="classAttendance"){
    if(futureSlot(cls.day,cls.start_min))reject("A aula ainda não começou.");
    if(!(await c.query("UPDATE suite_bookings SET status=$4,updated_at=now() WHERE owner=$1 AND class_id=$2 AND student_id=$3 AND status IN ('booked','attended','missed')",[o,a.id,a.studentId,a.status])).rowCount)reject("Reserva não encontrada.");
   }else if(a.action==="book"||a.action==="unbook"){
    const target=sid||a.studentId;if(!target)reject("Selecione um aluno.");if(!futureSlot(cls.day,cls.start_min))reject("Reservas encerradas.");
    const old=await one(c,"SELECT status FROM suite_bookings WHERE owner=$1 AND class_id=$2 AND student_id=$3",[o,a.id,target]);
    if(a.action==="book"){
     await eligible(c,o,target!);if(old&&old.status!=="cancelled")reject("Aluno já possui reserva.");if(await overlap(c,o,target!,cls))reject("Aluno já possui outra reserva no horário.");
     await promote(c,o,cls);
     const count=await one(c,"SELECT COUNT(*)::int n FROM suite_bookings WHERE owner=$1 AND class_id=$2 AND status='booked'",[o,a.id]);
     await c.query("INSERT INTO suite_bookings(owner,class_id,student_id,status) VALUES($1,$2,$3,$4) ON CONFLICT(owner,class_id,student_id) DO UPDATE SET status=excluded.status,booked_at=now(),updated_at=now()",[o,a.id,target,count.n<cls.capacity?"booked":"waiting"]);
    }else{if(!old||!["booked","waiting"].includes(old.status))reject("Reserva não encontrada.");await c.query("UPDATE suite_bookings SET status='cancelled',updated_at=now() WHERE owner=$1 AND class_id=$2 AND student_id=$3",[o,a.id,target]);await promote(c,o,cls)}
   }
  }else if(v.action==="unitCreate")await c.query("INSERT INTO suite_units(owner,id,name,address) VALUES($1,$2,$3,$4)",[o,v.id,v.name,v.address]);
  else if(v.action==="unitStatus"){if(!(await c.query("UPDATE suite_units SET active=$3 WHERE owner=$1 AND id=$2",[o,v.id,v.active])).rowCount)reject("Unidade não encontrada.",404)}
  else if(v.action==="assignUnit"){
   const m=await validStudent(c,o,v.studentId),unit=await validUnit(c,o,v.unitId);m.student.unit=unit||"";await c.query("UPDATE gym_entries SET payload=$3,version=version+1 WHERE owner=$1 AND id=$2",[o,v.studentId,JSON.stringify(m.student)]);
  }else if(v.action==="coachSuggest"){
   if(v.useAI){
    if(!aiEnabled())reject("IA externa ainda não configurada.");
    const quota=await c.query("INSERT INTO suite_ai_quota(owner,day,requests) VALUES($1,$2,1) ON CONFLICT(owner,day) DO UPDATE SET requests=suite_ai_quota.requests+1 WHERE suite_ai_quota.requests<20 RETURNING requests",[o,today()]);
    if(!quota.rowCount)reject("Limite diário de 20 sugestões de IA atingido.",429);
   }
   await audit(c,u,mod,v.action,v.useAI?"ai":"catalog");await c.query("COMMIT");
   try{return json(await suggestCoach(v.focus,v.count,v.useAI))}catch{return json({error:"IA indisponível. Use a seleção do catálogo ou revise a configuração."},503)}
  }else if(v.action==="coachPublish"){
   const m=await validStudent(c,o,v.studentId),keys=new Set(v.items.map(i=>i.key));
   if(keys.size!==v.items.length||v.items.some(i=>!coachCatalog.some(c=>c.key===i.key&&(v.focus==="Geral"||v.focus===c.area))))reject("Exercícios inválidos.");
   const plan:Plan=entrySchema.parse({kind:"plan",id:v.id,studentId:v.studentId,name:v.name,focus:v.focus,minutes:v.minutes,days:[...new Set(v.days)],exercises:v.items.map(i=>({id:randomUUID(),name:coachCatalog.find(c=>c.key===i.key)!.name,machineId:"",sets:i.sets,reps:i.reps,kg:i.kg,rest:i.rest})),illustrationProfile:m.student.illustrationProfile,notes:"Ficha publicada após revisão do profissional. Vincule aparelhos na tela Treinos."}) as Plan;
   await c.query("INSERT INTO gym_entries(owner,id,payload,version) VALUES($1,$2,$3,1)",[o,v.id,JSON.stringify(plan)]);
  }
  if((v.action==="productCreate"||v.action==="productEdit")&&v.photo!==undefined){
   try{await saveCatalog(c,o,"product",v.id,v.photo)}catch{reject("Confira a imagem do produto.",422)}
  }
  await audit(c,u,mod,v.action,entity||v.action);await c.query("COMMIT");return json({ok:true,entity});
 }catch(e){await c.query("ROLLBACK");if(e instanceof Fault)return json({error:e.message},e.status);if((e as {code?:string}).code==="23505")return json({error:"Registro duplicado. Atualize a tela."},409);return json({error:"Não foi possível concluir a operação."},500)}
 finally{c.release()}
}
