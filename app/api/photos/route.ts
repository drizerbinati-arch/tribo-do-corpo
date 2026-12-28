import {database} from "@/db/portable";
import {currentUser,sameOrigin,type User} from "@/lib/portable-auth";
import {lockLinks} from "@/lib/teacher-links";
import {BUCKET} from "@/lib/portable-photos";
import type {PoolClient} from "pg";
import {z} from "zod";
import sharp from "sharp";

export const runtime="nodejs";
const views=["front","back","left","right","side"] as const;
type View=(typeof views)[number];
type Queryable=Pick<PoolClient,"query">;
type Consent={allowed:boolean;storedAllowed:boolean;version:number;changedAt:string|null};
type Scope={identity:User;studentId:string;assessmentId:string|null;view:View|null;demo:boolean};
const limit=12*1024*1024;
const pageSize=30;
const headers={"Cache-Control":"private, no-store, max-age=0","Referrer-Policy":"no-referrer","X-Content-Type-Options":"nosniff","Cross-Origin-Resource-Policy":"same-origin"};
const respond=(v:unknown,status=200)=>Response.json(v,{status,headers});
const identifier=z.string().min(1).max(160);
const permissionSchema=z.object({action:z.literal("consent"),allowed:z.boolean(),version:z.number().int().min(0)});
const key=(s:Scope,view?:View)=>"assessment-photos/"+encodeURIComponent(s.identity.owner)+"/"+encodeURIComponent(s.assessmentId!)+"/"+(view??s.view!);
class PhotoError extends Error{constructor(message:string,readonly status=400){super(message)}}

async function active(db:Queryable,u:User,studentId:string){
 if(u.role==="student")return !!(await db.query("SELECT 1 FROM auth_users a JOIN club_members m ON m.email=a.email WHERE a.id=$1 AND a.role='student' AND m.owner=$2 AND m.student_id=$3 AND m.enabled=1",[u.id,u.owner,studentId])).rowCount;
 return !!(await db.query("SELECT 1 FROM auth_users a LEFT JOIN staff_accounts s ON s.user_id=a.id WHERE a.id=$1 AND a.role=$2 AND ((a.id=$3 AND a.role='admin' AND s.user_id IS NULL) OR (s.owner=$3 AND s.enabled AND s.activated_at IS NOT NULL))",[u.id,u.role,u.owner])).rowCount;
}
async function scope(req:Request):Promise<Scope>{
 const identity=await currentUser(req);
 if(!identity)throw new PhotoError("Sessão expirada.",401);
 const url=new URL(req.url),id=url.searchParams.get("assessment"),requested=url.searchParams.get("student"),rawView=url.searchParams.get("view");
 if((!id&&!requested)||(id&&requested)||id&&!identifier.safeParse(id).success||requested&&!identifier.safeParse(requested).success||rawView&&(!id||!views.includes(rawView as View)))throw new PhotoError("Selecione uma ficha ou um aluno válido.");
 const db=database();
 let studentId=requested;
 if(id){
  const a=await db.query<{studentId:string}>("SELECT payload::jsonb->>'studentId' AS \"studentId\" FROM gym_entries WHERE owner=$1 AND id=$2 AND payload::jsonb->>'kind'='assessment'",[identity.owner,id]);
  studentId=a.rows[0]?.studentId??null;
 }
 if(!studentId||!await active(db,identity,studentId))throw new PhotoError("Aluno ou avaliação não encontrado.",404);
 const student=await db.query<{demo:boolean}>("SELECT COALESCE(payload::jsonb->>'demo','false')='true' AS demo FROM gym_entries WHERE owner=$1 AND id=$2 AND payload::jsonb->>'kind'='student'",[identity.owner,studentId]);
 if(!student.rowCount||student.rows[0].demo&&identity.role!=="admin")throw new PhotoError("Aluno não encontrado.",404);
 if(!BUCKET)throw new PhotoError("Armazenamento de fotos indisponível.",503);
 return {identity,studentId,assessmentId:id,view:rawView as View|null,demo:student.rows[0].demo};
}
async function currentConsent(db:Queryable,s:Scope):Promise<Consent>{
 const r=await db.query<Consent>(`SELECT c.allowed AND EXISTS(SELECT 1 FROM auth_users a JOIN club_members m ON m.email=a.email WHERE a.id=c.actor_id AND a.role='student' AND m.owner=c.owner AND m.student_id=c.student_id AND m.enabled=1) AS allowed,
 c.allowed AS "storedAllowed",c.version,c.changed_at AS "changedAt" FROM photo_consents c WHERE c.owner=$1 AND c.student_id=$2`,[s.identity.owner,s.studentId]);
 return r.rows[0]??{allowed:false,storedAllowed:false,version:0,changedAt:null};
}
function permissions(s:Scope,consent:Consent){
 const role=s.identity.role,student=role==="student",allowed=consent.allowed&&!s.demo;
 return {role,consent:{allowed,version:consent.version,changedAt:consent.changedAt},canView:student||allowed,canUpload:!student&&allowed,canDelete:student||role==="admin",canConsent:student&&!s.demo,demo:s.demo};
}
async function photoMeta(s:Scope,view:View){
 const stat=await BUCKET.head(key(s,view));
 return stat?{view,revision:String(stat.mtimeMs)+":"+String(stat.ino)+":"+String(stat.size),updatedAt:stat.mtime.toISOString()}:null;
}
async function photoList(s:Scope){return (await Promise.all(views.map(v=>photoMeta(s,v)))).filter((p):p is NonNullable<typeof p>=>p!==null)}
function errorResponse(e:unknown){
 if(e instanceof PhotoError)return respond({error:e.message},e.status);
 console.error("Fotos: operação não concluída",(e as {code?:string}).code??"erro");
 return respond({error:"Não foi possível concluir a operação de fotos. Tente novamente."},500);
}
async function sanitize(bytes:Uint8Array){
 try{
  if(bytes.byteLength<12||bytes.byteLength>limit)throw Error("size");
  const source=sharp(Buffer.from(bytes),{limitInputPixels:32_000_000,failOn:"error",animated:false});
  const meta=await source.metadata();
  if(!["jpeg","png","webp"].includes(meta.format??"")||!meta.width||!meta.height||(meta.pages??1)>1)throw Error("format");
  // Re-encode only pixels: no EXIF, GPS, device identifiers, or embedded payload.
  return new Uint8Array(await source.rotate().resize({width:1600,height:1600,fit:"inside",withoutEnlargement:true}).flatten({background:"#ffffff"}).jpeg({quality:88,mozjpeg:true}).timeout({seconds:12}).toBuffer());
 }catch{throw new PhotoError("Imagem inválida ou muito grande. Use uma foto JPEG, PNG ou WebP de até 12 MB, com até 32 megapixels.",400)}
}
async function boundedForm(req:Request){
 const max=limit+65536;
 if(Number(req.headers.get("content-length")||0)>max)throw new PhotoError("A foto deve ter até 12 MB.",413);
 if(!req.headers.get("content-type")?.startsWith("multipart/form-data")||!req.body)throw new PhotoError("Arquivo inválido.");
 const reader=req.body.getReader(),chunks:Uint8Array[]=[];let total=0;
 try{
  while(true){const {value,done}=await reader.read();if(done)break;total+=value.byteLength;if(total>max){await reader.cancel();throw new PhotoError("A foto deve ter até 12 MB.",413)}chunks.push(value)}
 }finally{reader.releaseLock()}
 try{return await new Request(req.url,{method:"POST",headers:{"Content-Type":req.headers.get("content-type")!},body:Buffer.concat(chunks)}).formData()}catch{throw new PhotoError("Arquivo inválido.")}
}
async function locked<T>(s:Scope,fn:(c:PoolClient,consent:Consent)=>Promise<T>){
 const c=await database().connect();
 try{
  await c.query("BEGIN");await lockLinks(c,s.identity.owner);
  if(!await active(c,s.identity,s.studentId))throw new PhotoError("Acesso não autorizado.",403);
  const exists=await c.query("SELECT 1 FROM gym_entries WHERE owner=$1 AND id=$2 AND payload::jsonb->>'kind'='student'"+(s.demo?"":" AND COALESCE(payload::jsonb->>'demo','false')='false'"),[s.identity.owner,s.studentId]);
  if(!exists.rowCount)throw new PhotoError("Aluno não encontrado.",404);
  if(s.assessmentId&&!((await c.query("SELECT 1 FROM gym_entries WHERE owner=$1 AND id=$2 AND payload::jsonb->>'kind'='assessment' AND payload::jsonb->>'studentId'=$3",[s.identity.owner,s.assessmentId,s.studentId])).rowCount))throw new PhotoError("Avaliação não encontrada.",404);
  const r=await fn(c,await currentConsent(c,s));await c.query("COMMIT");return r;
 }catch(e){await c.query("ROLLBACK");throw e}finally{c.release()}
}
export async function GET(req:Request){
 try{
  const s=await scope(req),p=permissions(s,await currentConsent(database(),s));
  if(s.assessmentId){
   if(!s.view)return respond({...p,photos:p.canView||p.canDelete?await photoList(s):[]});
   if(!p.canView)throw new PhotoError("O aluno ainda não autorizou a equipe a consultar as fotos.",403);
   const photo=await BUCKET.get(key(s));
   if(!photo)throw new PhotoError("Foto não disponível.",404);
   // Original filenames and EXIF are never sent to the browser, including legacy photos.
   const bytes=photo.customMetadata?.sanitized==="yes"?photo.body:await sanitize(photo.body);
   // Recheck after I/O: revoked permissions do not yield new image responses.
   if(!await active(database(),s.identity,s.studentId)||!permissions(s,await currentConsent(database(),s)).canView)throw new PhotoError("Acesso à foto revogado.",403);
   return new Response(Buffer.from(bytes),{headers:{...headers,"Content-Type":"image/jpeg","Content-Disposition":"inline"}});
  }
  const offset=Number(new URL(req.url).searchParams.get("offset")??"0");
  if(!Number.isSafeInteger(offset)||offset<0||offset>100000)throw new PhotoError("Página inválida.");
  if(!p.canView&&!p.canDelete)return respond({...p,assessments:[],nextOffset:null});
  const data=await database().query<{id:string;date:string}>(`SELECT id,payload::jsonb->>'date' AS date FROM gym_entries WHERE owner=$1 AND payload::jsonb->>'kind'='assessment' AND payload::jsonb->>'studentId'=$2 ORDER BY payload::jsonb->>'date' DESC,id LIMIT $3 OFFSET $4`,[s.identity.owner,s.studentId,pageSize+1,offset]);
  const assessments=await Promise.all(data.rows.slice(0,pageSize).map(async a=>({...a,photos:await photoList({...s,assessmentId:a.id,view:null})})));
  const checked=permissions(s,await currentConsent(database(),s));
  return respond({...checked,assessments:checked.canView||checked.canDelete?assessments:[],nextOffset:checked.canView||checked.canDelete?data.rows.length>pageSize?offset+pageSize:null:null});
 }catch(e){return errorResponse(e)}
}
export async function POST(req:Request){
 if(!sameOrigin(req))return respond({error:"Origem inválida."},403);
 try{
  const s=await scope(req);
  if(!s.assessmentId){
   if(s.identity.role!=="student"||s.demo)throw new PhotoError("Somente o próprio aluno pode decidir a autorização.",403);
   if(Number(req.headers.get("content-length")||0)>4096)throw new PhotoError("Dados inválidos.",413);
   const text=await req.text();if(text.length>4096)throw new PhotoError("Dados inválidos.",413);
   let input:unknown;try{input=JSON.parse(text)}catch{throw new PhotoError("Dados inválidos.")}
   const parsed=permissionSchema.safeParse(input);if(!parsed.success)throw new PhotoError("Revise a autorização.");
   const data=parsed.data;
   return await locked(s,async(c,current)=>{
    if(data.version!==current.version)throw new PhotoError("A autorização mudou em outra tela. Atualize e confira.",409);
    if(current.allowed===data.allowed&&current.storedAllowed===data.allowed)return respond({ok:true,...permissions(s,current)});
    const version=current.version+1;
    await c.query(`INSERT INTO photo_consents(owner,student_id,allowed,version,actor_id) VALUES($1,$2,$3,$4,$5)
      ON CONFLICT(owner,student_id) DO UPDATE SET allowed=excluded.allowed,version=excluded.version,actor_id=excluded.actor_id,changed_at=now()`,[s.identity.owner,s.studentId,data.allowed,version,s.identity.id]);
    await c.query("INSERT INTO photo_consent_events(owner,student_id,version,allowed,actor_id) VALUES($1,$2,$3,$4,$5)",[s.identity.owner,s.studentId,version,data.allowed,s.identity.id]);
    return respond({ok:true,...permissions(s,await currentConsent(c,s))});
   });
  }
  if(!s.view||s.view==="side")throw new PhotoError("Escolha frente, costas, perfil esquerdo ou perfil direito.");
  if(!permissions(s,await currentConsent(database(),s)).canUpload)throw new PhotoError("O aluno precisa autorizar o registro fotográfico no portal.",403);
  const form=await boundedForm(req),file=form.get("file"),expected=form.get("expected"),version=Number(form.get("consentVersion"));
  if(typeof expected!=="string"||expected.length>160||!Number.isSafeInteger(version)||version<1)throw new PhotoError("Atualize a ficha antes de enviar.");
  if(!(file instanceof File)||file.size<12||file.size>limit)throw new PhotoError("Selecione uma foto de até 12 MB.");
  const bytes=await sanitize(new Uint8Array(await file.arrayBuffer()));
  return await locked(s,async(_,current)=>{
   if(!permissions(s,current).canUpload||current.version!==version)throw new PhotoError("A autorização mudou. Confira antes de enviar.",409);
   const old=await photoMeta(s,s.view!);
   if((old?.revision??"")!==expected)throw new PhotoError("A foto foi alterada em outra tela. Atualize antes de substituir.",409);
   await BUCKET.put(key(s),bytes,{httpMetadata:{contentType:"image/jpeg"},customMetadata:{sanitized:"yes",consentVersion:version,actorId:s.identity.id,recordedAt:new Date().toISOString()}});
   return respond({ok:true,photo:await photoMeta(s,s.view!)});
  });
 }catch(e){return errorResponse(e)}
}
export async function DELETE(req:Request){
 if(!sameOrigin(req))return respond({error:"Origem inválida."},403);
 try{
  const s=await scope(req),expected=new URL(req.url).searchParams.get("expected");
  if(!s.assessmentId||!s.view||!expected||expected.length>160)throw new PhotoError("Atualize a foto antes de remover.");
  return await locked(s,async(_,current)=>{
   if(!permissions(s,current).canDelete)throw new PhotoError("Somente o aluno ou a administração pode excluir fotos.",403);
   const old=await photoMeta(s,s.view!);if(!old||old.revision!==expected)throw new PhotoError("A foto mudou em outra tela. Atualize.",409);
   await BUCKET.delete(key(s));return respond({ok:true});
  });
 }catch(e){return errorResponse(e)}
}
