import type {PoolClient} from "pg";
import {z} from "zod";
import {database} from "@/db/portable";

export type TeacherLink={id:string;name:string;enabled:boolean;activated:boolean;studentIds:string[]};
export const linkId=z.string().min(1).max(160);
export const linkIds=z.array(linkId).max(10000).transform(a=>[...new Set(a)]);
export const linkSelection=z.object({teacherIds:linkIds,expectedTeacherIds:linkIds});
export type LinkSelection=z.infer<typeof linkSelection>;

export async function teacherDirectory(owner:string):Promise<TeacherLink[]>{
 const r=await database().query<TeacherLink>(`
 SELECT u.id,COALESCE(NULLIF(u.display_name,''),'Professor') AS name,s.enabled,
        (s.activated_at IS NOT NULL) AS activated,
        COALESCE((SELECT json_agg(a.student_id ORDER BY a.student_id) FROM staff_student_access a
                   WHERE a.owner=s.owner AND a.teacher_id=s.user_id),'[]'::json) AS "studentIds"
   FROM staff_accounts s JOIN auth_users u ON u.id=s.user_id
  WHERE s.owner=$1 AND u.role='teacher' ORDER BY u.display_name,u.id`,[owner]);
 return r.rows;
}
// Both directions acquire the same lock before reading/replacing links.
// Staff creation/disable and student edits use this lock too.
export async function lockLinks(c:PoolClient,owner:string){
 await c.query("SELECT id FROM auth_users WHERE id=$1 FOR UPDATE",[owner]);
}
const equal=(a:string[],b:string[])=>{const sorted=[...b].sort();return a.length===sorted.length&&[...a].sort().every((v,i)=>v===sorted[i])};
async function checkStudent(c:PoolClient,owner:string,id:string){
 const r=await c.query("SELECT id FROM gym_entries WHERE owner=$1 AND id=$2 AND payload::jsonb->>'kind'='student' AND COALESCE(payload::jsonb->>'demo','false')='false'",[owner,id]);
 if(!r.rowCount)throw Error("invalid_students");
}
export async function replaceForStudent(c:PoolClient,owner:string,studentId:string,teacherIds:string[],expected:string[]){
 await checkStudent(c,owner,studentId);
 const current=(await c.query<{teacher_id:string}>("SELECT teacher_id FROM staff_student_access WHERE owner=$1 AND student_id=$2",[owner,studentId])).rows.map(r=>r.teacher_id);
 if(!equal(current,expected))throw Error("links_changed");
 const found=(await c.query<{id:string;enabled:boolean}>("SELECT u.id,s.enabled FROM staff_accounts s JOIN auth_users u ON u.id=s.user_id WHERE s.owner=$1 AND u.role='teacher' AND u.id=ANY($2::text[])",[owner,teacherIds])).rows;
 if(found.length!==teacherIds.length||found.some(r=>!r.enabled&&!current.includes(r.id)))throw Error("invalid_teachers");
 await c.query("DELETE FROM staff_student_access WHERE owner=$1 AND student_id=$2",[owner,studentId]);
 await c.query("INSERT INTO staff_student_access(owner,teacher_id,student_id) SELECT $1,unnest($2::text[]),$3",[owner,teacherIds,studentId]);
}
export async function replaceForTeacher(c:PoolClient,owner:string,teacherId:string,studentIds:string[],expected?:string[]){
 const t=(await c.query<{enabled:boolean}>("SELECT s.enabled FROM staff_accounts s JOIN auth_users u ON u.id=s.user_id WHERE s.owner=$1 AND s.user_id=$2 AND u.role='teacher'",[owner,teacherId])).rows[0];
 if(!t)throw Error("invalid_teachers");
 const current=(await c.query<{student_id:string}>("SELECT student_id FROM staff_student_access WHERE owner=$1 AND teacher_id=$2",[owner,teacherId])).rows.map(r=>r.student_id);
 if(expected&&!equal(current,expected))throw Error("links_changed");
 if(!t.enabled&&studentIds.some(id=>!current.includes(id)))throw Error("invalid_teachers");
 const found=await c.query("SELECT id FROM gym_entries WHERE owner=$1 AND id=ANY($2::text[]) AND payload::jsonb->>'kind'='student' AND COALESCE(payload::jsonb->>'demo','false')='false'",[owner,studentIds]);
 if(found.rows.length!==studentIds.length)throw Error("invalid_students");
 await c.query("DELETE FROM staff_student_access WHERE owner=$1 AND teacher_id=$2",[owner,teacherId]);
 await c.query("INSERT INTO staff_student_access(owner,teacher_id,student_id) SELECT $1,$2,unnest($3::text[])",[owner,teacherId,studentIds]);
}
export function linkError(e:unknown):[string,number] | undefined {
 const code=(e as Error)?.message;
 const map:Record<string,[string,number]>={invalid_students:["Selecione apenas alunos reais desta academia.",400],invalid_teachers:["Selecione professores habilitados desta academia.",400],links_changed:["Os vínculos foram alterados em outra tela. Atualize e tente novamente.",409]};
 return map[code];
}
