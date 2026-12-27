import {database} from "@/db/portable";
import {currentUser,sameOrigin} from "@/lib/portable-auth";
import {teacherDirectory,lockLinks,replaceForStudent,replaceForTeacher,linkId,linkIds,linkError} from "@/lib/teacher-links";
import {z} from "zod";
const json=(v:unknown,status=200)=>Response.json(v,{status,headers:{"Cache-Control":"private, no-store"}});
const schema=z.discriminatedUnion("action",[
 z.object({action:z.literal("student"),id:linkId,teacherIds:linkIds,expectedTeacherIds:linkIds}),
 z.object({action:z.literal("teacher"),id:linkId,studentIds:linkIds,expectedStudentIds:linkIds})
]);
export async function GET(req:Request){
 const u=await currentUser(req);
 if(!u)return json({error:"Sessão expirada."},401);
 if(u.role==="student")return json({error:"Acesso restrito à equipe."},403);
 return json({teachers:await teacherDirectory(u.owner)});
}
export async function POST(req:Request){
 if(!sameOrigin(req))return json({error:"Origem inválida."},403);
 const u=await currentUser(req);
 if(!u)return json({error:"Sessão expirada."},401);
 if(u.role!=="admin")return json({error:"Somente a administração pode alterar responsáveis."},403);
 let b:unknown;try{b=await req.json()}catch{return json({error:"Dados inválidos."},400)}
 const p=schema.safeParse(b);if(!p.success)return json({error:"Revise os vínculos."},400);
 const v=p.data,c=await database().connect();
 try{
  await c.query("BEGIN");await lockLinks(c,u.owner);
  if(v.action==="student")await replaceForStudent(c,u.owner,v.id,v.teacherIds,v.expectedTeacherIds);
  else await replaceForTeacher(c,u.owner,v.id,v.studentIds,v.expectedStudentIds);
  await c.query("COMMIT");
  return json({ok:true});
 }catch(e){await c.query("ROLLBACK");const [message,status]=linkError(e)||["Não foi possível atualizar os vínculos.",500];return json({error:message},status)}
 finally{c.release()}
}
