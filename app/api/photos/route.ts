import { DB } from "@/db/portable";
import {currentUser,sameOrigin} from "@/lib/portable-auth";
import {BUCKET} from "@/lib/portable-photos";
const views = ["front","back","side"] as const;
const respond = (v:unknown,status=200) => Response.json(v,{status,headers:{"Cache-Control":"private, no-store"}});
async function scope(req:Request) {
  const identity = await currentUser(req);
  const user = identity?.role==="admin"?identity.owner:null;
  if(!user) return {error:respond({error:"Sessão expirada."},401)} as const;
  const id = new URL(req.url).searchParams.get("assessment") ?? "";
  if(!id || id.length>160) return {error:respond({error:"Avaliação inválida."},400)} as const;
  const row = await DB.prepare("SELECT id FROM gym_entries WHERE owner=? AND id=? AND json_extract(payload,'$.kind')='assessment'").bind(user,id).first();
  if(!row) return {error:respond({error:"Avaliação não encontrada."},404)} as const;
  if(!BUCKET) return {error:respond({error:"Armazenamento de fotos indisponível."},503)} as const;
  const prefix="assessment-photos/"+encodeURIComponent(user)+"/"+encodeURIComponent(id)+"/";
  const view=new URL(req.url).searchParams.get("view");
  return {bucket:BUCKET,prefix,view,validView:views.includes(view as typeof views[number])} as const;
}
export async function GET(req:Request) {
  const s=await scope(req); if(s.error) return s.error;
  if(!s.view) {
    const present=await Promise.all(views.map(async v=>({view:v,present:!!(await s.bucket.head(s.prefix+v))})));
    return respond({photos:present.filter(p=>p.present).map(p=>p.view)});
  }
  if(!s.validView) return respond({error:"Vista inválida."},400);
  const file=await s.bucket.get(s.prefix+s.view);
  if(!file) return respond({error:"Foto não disponível."},404);
  return new Response(file.body,{headers:{"Content-Type":file.httpMetadata?.contentType??"image/jpeg","Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff","Content-Disposition":"inline"}});
}
export async function POST(req:Request) {
  if(!sameOrigin(req)) return respond({error:"Origem inválida."},403);
  const s=await scope(req); if(s.error) return s.error;
  if(!s.validView) return respond({error:"Vista inválida."},400);
  const limit=8*1024*1024;
  if(Number(req.headers.get("content-length")||0)>limit+65536) return respond({error:"O arquivo deve ter até 8 MB."},413);
  let form:FormData;
  try {form=await req.formData();} catch{return respond({error:"Arquivo inválido."},400);}
  const file=form.get("file");
  if(form.get("consent")!=="yes") return respond({error:"Confirme a autorização do aluno."},400);
  if(!(file instanceof File)||file.size<12||file.size>limit) return respond({error:"Selecione uma imagem de até 8 MB."},400);
  const bytes=new Uint8Array(await file.arrayBuffer());
  let type="";
  if(bytes[0]===255&&bytes[1]===216&&bytes[2]===255) type="image/jpeg";
  else if(bytes[0]===137&&bytes[1]===80&&bytes[2]===78&&bytes[3]===71&&bytes[4]===13&&bytes[5]===10&&bytes[6]===26&&bytes[7]===10) type="image/png";
  else if(String.fromCharCode(...bytes.slice(0,4))==="RIFF"&&String.fromCharCode(...bytes.slice(8,12))==="WEBP") type="image/webp";
  if(!type) return respond({error:"Utilize uma imagem JPEG, PNG ou WebP."},400);
  await s.bucket.put(s.prefix+s.view,bytes,{httpMetadata:{contentType:type},customMetadata:{authorizationConfirmedAt:new Date().toISOString()}});
  return respond({ok:true});
}
export async function DELETE(req:Request) {
  if(!sameOrigin(req)) return respond({error:"Origem inválida."},403);
  const s=await scope(req); if(s.error) return s.error;
  if(!s.validView) return respond({error:"Vista inválida."},400);
  await s.bucket.delete(s.prefix+s.view);
  return respond({ok:true});
}
