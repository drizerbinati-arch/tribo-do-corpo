import {database} from "@/db/portable";
import {currentUser} from "@/lib/portable-auth";
import {cardCodePattern} from "@/lib/student-card";

function redirect(path:string){
 return new Response(null,{status:303,headers:{Location:path,"Cache-Control":"private, no-store","Referrer-Policy":"no-referrer"}});
}
export async function GET(req:Request,{params}:{params:Promise<{code:string}>}){
 const {code}=await params;
 // Não revela se um código existe antes de autenticar o administrador.
 const u=await currentUser(req);
 if(!u||u.role==="student")return redirect(cardCodePattern.test(code)?"/login?ficha="+encodeURIComponent(code.toLowerCase()):"/login");
 if(!cardCodePattern.test(code))return redirect("/?qr=invalid");
 try{
  const r=await database().query<{student_id:string}>("SELECT c.student_id FROM student_cards c JOIN gym_entries e ON e.owner=c.owner AND e.id=c.student_id WHERE c.owner=$1 AND c.code=$2::uuid AND e.payload::jsonb->>'kind'='student' AND ($3='admin' OR EXISTS(SELECT 1 FROM staff_student_access a JOIN staff_accounts st ON st.user_id=a.teacher_id AND st.owner=a.owner WHERE a.owner=c.owner AND a.student_id=c.student_id AND a.teacher_id=$4 AND st.enabled AND st.activated_at IS NOT NULL))",[u.owner,code,u.role,u.id]);
  if(!r.rows[0])return redirect("/?qr=invalid");
  return redirect("/?student="+encodeURIComponent(r.rows[0].student_id)+"&qr=student");
 }catch(e){console.error("Falha ao abrir ficha pelo cartão",(e as {code?:string}).code);return redirect("/?qr=error")}
}
