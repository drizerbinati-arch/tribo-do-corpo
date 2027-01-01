import {currentUser,sameOrigin} from "@/lib/portable-auth";
import {database,initDb} from "@/db/portable";
import {request} from "@/lib/store";
import {shop,transact,StoreIssue} from "@/lib/store-server";
import {activeSession,lockAcademy} from "@/lib/academy-account";
const reply=(v:unknown,status=200)=>Response.json(v,{status,headers:{"Cache-Control":"private, no-store"}});
async function run(req:Request,write:boolean){
 try{
  if(write&&!sameOrigin(req))return reply({error:"Origem inválida."},403);
  const u=await currentUser(req);
  if(!u||!["admin","student"].includes(u.role))return reply({error:"Acesso restrito."},403);
  const body=write?request.safeParse(await req.json().catch(()=>null)):null;
  if(body&&!body.success)return reply({error:"Confira quantidades, valores e campos obrigatórios."},422);
  await initDb();const c=await database().connect();
  try{
   await c.query(write?"BEGIN":"BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY");
   if(write)await lockAcademy(c,u.owner);
   if(!await activeSession(c,req,u))throw new StoreIssue("Sessão expirada.",403);
   const result=body?await transact(c,u,body.data):await shop(c,u);
   await c.query("COMMIT");return reply(result);
  }catch(e){await c.query("ROLLBACK");throw e}finally{c.release()}
 }catch(e){
  if(e instanceof StoreIssue)return reply({error:e.message},e.status);
  if((e as {code?:string}).code==="23505")return reply({error:"Operação ou Pix duplicado. Atualize a loja."},409);
  return reply({error:"Operação indisponível. Consulte o histórico antes de repetir."},500);
 }
}
export function GET(req:Request){return run(req,false)}
export function POST(req:Request){return run(req,true)}
