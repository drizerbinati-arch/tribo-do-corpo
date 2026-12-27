import {randomUUID} from "node:crypto";
import {database} from "@/db/portable";
import {currentUser,sameOrigin} from "@/lib/portable-auth";
import {cardPath} from "@/lib/student-card";
import {z} from "zod";
const respond=(v:unknown,status=200)=>Response.json(v,{status,headers:{"Cache-Control":"private, no-store","Referrer-Policy":"no-referrer"}});
const schema=z.object({action:z.enum(["card","rotate"]),studentId:z.string().min(1).max(160).optional()});
export async function POST(req:Request){
 if(!sameOrigin(req))return respond({error:"Origem inválida."},403);
 const u=await currentUser(req);if(!u)return respond({error:"Entre na sua conta."},401);
 let body:unknown;try{body=await req.json()}catch{return respond({error:"Dados inválidos."},400)}
 const parsed=schema.safeParse(body);if(!parsed.success)return respond({error:"Dados inválidos."},400);
 try{
  const db=database(),v=parsed.data;
  let owner=u.owner,id=v.studentId;
  if(u.role==="student"){
   const m=(await db.query<{owner:string;student_id:string}>("SELECT owner,student_id FROM club_members WHERE email=$1 AND enabled=1",[u.email])).rows[0];
   if(!m||(id&&id!==m.student_id))return respond({error:"Acesso não autorizado."},403);
   owner=m.owner;id=m.student_id;
  }else if(u.role!=="admin"){return respond({error:"Acesso não autorizado."},403)}
  if(!id)return respond({error:"Selecione o aluno."},400);
  const s=await db.query("SELECT 1 FROM gym_entries WHERE owner=$1 AND id=$2 AND payload::jsonb->>'kind'='student'",[owner,id]);
  if(!s.rowCount)return respond({error:"Aluno não encontrado."},404);
  const code=randomUUID();
  const result=await db.query<{code:string}>(
   v.action==="rotate"?
    "INSERT INTO student_cards(owner,student_id,code) VALUES($1,$2,$3) ON CONFLICT(owner,student_id) DO UPDATE SET code=EXCLUDED.code,rotated_at=now() RETURNING code::text AS code":
    "INSERT INTO student_cards(owner,student_id,code) VALUES($1,$2,$3) ON CONFLICT(owner,student_id) DO UPDATE SET code=student_cards.code RETURNING code::text AS code",
    [owner,id,code]);
   return respond({path:cardPath(result.rows[0].code)});
 }catch(e){console.error("Falha ao abrir cartão", (e as {code?:string}).code);return respond({error:"Não foi possível abrir o cartão. Tente novamente."},500)}
}
