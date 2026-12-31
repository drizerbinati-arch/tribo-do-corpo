import {isDeepStrictEqual} from "node:util";
import type {Q} from "./academy-account";
import {hashToken} from "./portable-auth";
import {blankSmart,agreement,milestones,categories,type Task,type Choice,type FormData360,type Invitation} from "./smart";
import {entrySchema,shift,today} from "./gym";
import {randomUUID} from "node:crypto";
import sharp from "sharp";
export class Problem extends Error{constructor(message:string,public status=409){super(message)}}
export function requireValue(value:unknown,text:string,code=409):asserts value{if(!value)throw new Problem(text,code)}
export async function one(c:Q,sql:string,args:unknown[]){return (await c.query(sql,args)).rows[0]}
const real="g.payload::jsonb->>'kind'='student' AND COALESCE(g.payload::jsonb->>'demo','false')='false'";
export async function terms(c:Q,o:string){
 const config=await one(c,"SELECT contract,privacy,unit,version FROM smart_terms WHERE owner=$1",[o]);
 const items=await c.query("SELECT payload::jsonb AS offer FROM club_records WHERE owner=$1 AND payload::jsonb->>'kind'='offer' AND payload::jsonb->>'active'='true' ORDER BY payload::jsonb->>'name'",[o]);
 const offers:Choice[]=items.rows.map(({offer:{id,name,price,period}})=>({id,name,price,period})).filter(x=>x.price>0);
 return {terms:config||{contract:"",privacy:"",unit:"",version:0},offers};
}
export async function invite(c:Q,token:string,lock=false){
 const i=await one(c,"SELECT owner,version,due::text AS due FROM smart_invites WHERE token_hash=$1 AND expires_at>now()"+(lock?" FOR UPDATE":""),[hashToken(token)]);
 requireValue(i&&i.due>=today(),"Este convite expirou ou já foi usado. Solicite outro QR à recepção.",410);
 const config=await terms(c,i.owner);
 requireValue(config.terms.version===i.version&&config.offers.length,"A academia atualizou as condições. Peça outro convite.");
 return {owner:i.owner as string,config:{...config.terms,due:i.due,offers:config.offers} as Invitation};
}
export async function picture(src:string){
 if(!src)return "";
 try{
  const image=sharp(Buffer.from(src.split(",")[1],"base64"),{limitInputPixels:2000000});
  if((await image.metadata()).format!=="jpeg")throw Error();
  const buf=await image.rotate().resize(384,384,{fit:"cover"}).jpeg({quality:78}).toBuffer();
  return "data:image/jpeg;base64,"+buf.toString("base64");
 }catch{throw new Problem("A foto não pôde ser lida. Escolha outra foto.",422)}
}
export async function snapshot(c:Q,o:string,sid:string,lock=false){
 if(lock){
  for(const table of ["gym_entries","student_registration","relationship_contacts","smart_profiles"]){
   await c.query("SELECT 1 FROM "+table+" WHERE owner=$1 AND "+(table==="gym_entries"?"id":"student_id")+"=$2 FOR UPDATE",[o,sid]);
  }
 }
 const row=await one(c,`SELECT g.payload::jsonb AS st,r.details,r.version AS rv,
 t.version AS tv,t.phone,t.birth_day,t.birth_month,t.birth_year,
 p.cpf,p.rg,p.experience,p.health,p.photo,
 EXISTS(SELECT 1 FROM suite_contracts d WHERE d.owner=g.owner AND d.student_id=g.id AND d.status='signed') AS signed
 FROM gym_entries g LEFT JOIN student_registration r ON r.owner=g.owner AND r.student_id=g.id
 LEFT JOIN relationship_contacts t ON t.owner=g.owner AND t.student_id=g.id
 LEFT JOIN smart_profiles p ON p.owner=g.owner AND p.student_id=g.id
 WHERE g.owner=$1 AND g.id=$2 AND ${real}`,[o,sid]);
 requireValue(row,"Aluno não encontrado.",404);
 const data:FormData360={...blankSmart,name:row.st.name,goal:row.st.goal||"",address:{...blankSmart.address,...row.details},
  phone:row.phone||"",birth:row.birth_year&&row.birth_day?row.birth_year+"-"+String(row.birth_month).padStart(2,"0")+"-"+String(row.birth_day).padStart(2,"0"):"",
  cpf:row.cpf||"",rg:row.rg||"",experience:row.experience||"",photo:row.photo||"",health:row.health||blankSmart.health};
 return {data,stamp:hashToken(JSON.stringify([data,row.rv,row.tv])),signed:!!row.signed};
}
export async function saveData(c:Q,o:string,sid:string,s:FormData360,previous?:FormData360){
 await c.query(`INSERT INTO smart_profiles(owner,student_id,cpf,rg,photo,experience,health) VALUES($1,$2,$3,$4,$5,$6,$7::jsonb)
 ON CONFLICT(owner,student_id) DO UPDATE SET cpf=excluded.cpf,rg=excluded.rg,photo=excluded.photo,experience=excluded.experience,health=excluded.health`,
 [o,sid,s.cpf,s.rg,s.photo,s.experience,JSON.stringify(s.health)]);
 if(previous&&(s.name!==previous.name||s.goal!==previous.goal)){
  await c.query("UPDATE gym_entries SET payload=(payload::jsonb || $3::jsonb)::text,version=version+1 WHERE owner=$1 AND id=$2",[o,sid,JSON.stringify({name:s.name,goal:s.goal})]);
  if(s.name!==previous.name)await c.query("UPDATE auth_users SET display_name=$3 WHERE role='student' AND email IN (SELECT email FROM club_members WHERE owner=$1 AND student_id=$2 AND enabled=1)",[o,sid,s.name]);
 }
 if(!previous||!isDeepStrictEqual(s.address,previous.address)){
  await c.query(`INSERT INTO student_registration(owner,student_id,code,details) VALUES($1,$2,$3,$4::jsonb)
    ON CONFLICT(owner,student_id) DO UPDATE SET details=excluded.details,version=student_registration.version+1,updated_at=now()`,[o,sid,s.address.code,JSON.stringify(s.address)]);
 }
 if(!previous||previous.phone!==s.phone||previous.birth!==s.birth){
  const [year,month,day]=s.birth.split("-").map(Number);
  await c.query(`INSERT INTO relationship_contacts(owner,student_id,phone,birth_year,birth_month,birth_day) VALUES($1,$2,$3,$4,$5,$6)
   ON CONFLICT(owner,student_id) DO UPDATE SET phone=excluded.phone,
   birthday_consent_at=CASE WHEN relationship_contacts.phone=excluded.phone THEN relationship_contacts.birthday_consent_at END,
   renewal_consent_at=CASE WHEN relationship_contacts.phone=excluded.phone THEN relationship_contacts.renewal_consent_at END,
   birth_year=CASE WHEN $7 THEN excluded.birth_year ELSE relationship_contacts.birth_year END,
   birth_month=CASE WHEN $7 THEN excluded.birth_month ELSE relationship_contacts.birth_month END,
   birth_day=CASE WHEN $7 THEN excluded.birth_day ELSE relationship_contacts.birth_day END,
   version=relationship_contacts.version+1,updated_at=now()`,[o,sid,s.phone,year||null,month||null,day||null,!previous||previous.birth!==s.birth]);
 }
}
export async function logs(c:Q,o:string,sid?:string){
 return (await c.query(`SELECT a.at,a.event,a.changes,a.reason,coalesce(nullif(u.display_name,''),CASE WHEN u.role='student' THEN 'Aluno' ELSE u.email END,'Visitante') AS actor
 FROM smart_audit a LEFT JOIN auth_users u ON a.actor=u.id WHERE a.owner=$1 AND ($2::text IS NULL OR a.student_id=$2)
 ORDER BY a.at DESC LIMIT 60`,[o,sid||null])).rows;
}
export async function desk(c:Q,o:string){
 const groups:Task[][]=categories.map(()=>[]),day=today();
 const requests=await c.query("SELECT id,kind,data->>'name' AS name,student_id,submitted FROM smart_requests WHERE owner=$1 AND state='pending' ORDER BY submitted",[o]);
 for(const q of requests.rows)groups[q.kind==="join"?0:1].push({id:q.id,student:q.student_id,name:q.name,info:new Date(q.submitted).toLocaleString("pt-BR",{timeZone:"America/Sao_Paulo"})});
 const rows=(await c.query(`WITH activities AS (
  SELECT x->>'studentId' sid,max(x->>'date') FILTER(WHERE x->>'kind' IN ('checkin','session') AND x->>'date'<=$2) AS visit,
  max(x->>'date') FILTER(WHERE x->>'kind'='assessment') AS measured,
  (array_agg(x->>'nextDate' ORDER BY x->>'date' DESC) FILTER(WHERE x->>'kind'='assessment'))[1] AS next,
  count(*) FILTER(WHERE x->>'kind'='plan') AS plans,min(x->>'reviewDate') FILTER(WHERE x->>'kind'='plan') AS review
  FROM (SELECT payload::jsonb AS x FROM gym_entries WHERE owner=$1) entries GROUP BY x->>'studentId'
 ), visits AS (SELECT student_id,max((entered_at AT TIME ZONE 'America/Sao_Paulo')::date)::text AS latest FROM access_visits WHERE owner=$1 GROUP BY student_id)
 SELECT g.id,g.payload::jsonb->>'name' AS name,g.payload::jsonb->'membership' AS m,r.details,t.phone,t.birth_year,p.cpf,(length(p.photo)>0) AS picture,
 EXISTS(SELECT 1 FROM suite_contracts d WHERE d.owner=g.owner AND d.student_id=g.id AND d.status='signed') AS signed,
 a.measured,a.next,a.plans,a.review,greatest(a.visit,v.latest) AS last
 FROM gym_entries g LEFT JOIN activities a ON a.sid=g.id LEFT JOIN visits v ON v.student_id=g.id
 LEFT JOIN student_registration r ON r.owner=g.owner AND r.student_id=g.id LEFT JOIN relationship_contacts t ON t.owner=g.owner AND t.student_id=g.id
 LEFT JOIN smart_profiles p ON p.owner=g.owner AND p.student_id=g.id WHERE g.owner=$1 AND ${real} ORDER BY name`,[o,day])).rows;
 const fmt=(v:string)=>v.split("-").reverse().join("/");
 for(const r of rows){
  const add=(i:number,info:string)=>groups[i].push({id:r.id,student:r.id,name:r.name,info});
  const missing=milestones({...blankSmart,name:r.name,cpf:r.cpf,phone:r.phone,birth:r.birth_year,address:r.details||{},photo:r.picture},r.signed).filter(a=>!a.done);
  if(missing.length)add(2,missing.map(a=>a.label).join(" · "));
  if(r.m?.status==="Pausado")continue;
  if(r.m?.due&&r.m.due<day)add(3,"Venceu em "+fmt(r.m.due));
  if(!r.measured||r.next&&r.next<=day)add(4,r.next?"Retorno em "+fmt(r.next):"Sem avaliação");
  if(!Number(r.plans)||r.review&&r.review<=day)add(5,r.review?"Revisão em "+fmt(r.review):"Sem ficha de treino");
  const last=r.last||r.details?.since;
  if(last&&last<=shift(day,-15))add(6,(r.last?"Última atividade em ":"Sem atividade desde ")+fmt(last));
 }
 return {groups,...await terms(c,o),log:await logs(c,o)};
}
export async function available(c:Q,o:string,email:string,cpf:string){
 const used=await one(c,`SELECT 1 FROM auth_users WHERE lower(email)=$1 UNION ALL SELECT 1 FROM club_members WHERE lower(email)=$1
 UNION ALL SELECT 1 FROM smart_profiles WHERE owner=$2 AND cpf=$3`,[email,o,cpf]);
 requireValue(!used,"Não foi possível concluir. Confira o cadastro com a recepção.");
}
export async function review(c:Q,o:string,id:string,lock=false){
 const q=await one(c,"SELECT *,due::text AS first_due FROM smart_requests WHERE owner=$1 AND id=$2 AND state='pending'"+(lock?" FOR UPDATE":""),[o,id]);
 requireValue(q,"Pedido indisponível ou já analisado.",404);
 if(q.kind==="update"){
  const now=await snapshot(c,o,q.student_id,lock);
  return {q,info:{id,submitted:q.submitted,kind:q.kind,data:q.data,before:now.data,stale:now.stamp!==q.base}};
 }
 const cfg=await terms(c,o),due=q.first_due;
 const stale=q.version!==cfg.terms.version||!cfg.offers.some(x=>sameOffer(x,q.offer));
 return {q,info:{id,submitted:q.submitted,kind:q.kind,data:q.data,email:q.email,offer:q.offer,due,stale,agreement:stale?undefined:agreement({...cfg.terms,due,offers:cfg.offers},q.data,q.offer)}};
}
export const sameOffer=(a:Choice,b:Choice)=>a.id===b.id&&a.name===b.name&&a.price===b.price&&a.period===b.period;
export async function enroll(c:Q,o:string,admin:string,id:string){
 const {q,info}=await review(c,o,id,true);
 requireValue(!info.stale,"O cadastro ou as condições mudaram. Recuse este pedido e solicite outro.");
 if(q.kind==="update"){
  await saveData(c,o,q.student_id,q.data,info.before);
  return {sid:q.student_id as string,before:info.before,data:q.data};
 }
 const sid=randomUUID(),uid=randomUUID(),lead=randomUUID(),doc=randomUUID(),p=q.offer,due=info.due!,s:FormData360=q.data;
 await available(c,o,q.email,s.cpf);
 const config=await terms(c,o);
 const student=entrySchema.parse({kind:"student",id:sid,name:s.name,goal:s.goal,notes:"",unit:config.terms.unit,demo:false,membership:{plan:p.name,fee:p.price,status:"Pendente",due}});
 const sub={kind:"subscription",id:"sub:"+sid,studentId:sid,offerId:p.id,due,status:"Pendente",price:p.price};
 await c.query("INSERT INTO gym_entries(owner,id,payload,version) VALUES($1,$2,$3,1)",[o,sid,JSON.stringify(student)]);
 await c.query("INSERT INTO club_records(owner,id,payload) VALUES($1,$2,$3)",[o,sub.id,JSON.stringify(sub)]);
 await c.query("INSERT INTO club_members(email,owner,student_id) VALUES($1,$2,$3)",[q.email,o,sid]);
 await c.query("INSERT INTO auth_users(id,email,password_hash,role,display_name) VALUES($1,$2,$3,'student',$4)",[uid,q.email,q.password_hash,s.name]);
 await c.query("INSERT INTO suite_leads(owner,id,name,email,phone,stage,source,student_id) VALUES($1,$2,$3,$4,$5,'won','Matrícula digital',$6)",[o,lead,s.name,q.email,s.phone,sid]);
 const title="Matrícula digital · versão "+q.version;
 await c.query(`INSERT INTO suite_contracts(owner,id,student_id,title,body,document_hash,created_by,status,signed_at,signed_by,signed_name)
 VALUES($1,$2,$3,$4,$5,$6,$7,'signed',$8,$9,$10)`,[o,doc,sid,title,info.agreement,hashToken(JSON.stringify([sid,title,info.agreement])),admin,q.submitted,uid,s.name]);
 await c.query("INSERT INTO suite_enrollments(owner,student_id,lead_id,first_due,contract_id) VALUES($1,$2,$3,$4,$5)",[o,sid,lead,due,doc]);
 s.address={...s.address,code:"TC-"+sid.slice(0,8).toUpperCase(),since:today()};
 await saveData(c,o,sid,s);
 return {sid,before:{},data:s};
}
