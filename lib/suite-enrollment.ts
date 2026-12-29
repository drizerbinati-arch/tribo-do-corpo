import type {Q} from "./academy-account";
// Only a signed designated agreement and a paid invoice for the original cycle activate a CRM enrollment.
export async function activateEnrollment(c:Q,owner:string,studentId:string){
 await c.query(`UPDATE suite_enrollments e SET activated_at=now()
 WHERE e.owner=$1 AND e.student_id=$2 AND e.activated_at IS NULL
 AND EXISTS(SELECT 1 FROM suite_contracts d WHERE d.owner=e.owner AND d.id=e.contract_id AND d.student_id=e.student_id AND d.status='signed')
 AND EXISTS(SELECT 1 FROM pay_invoices p WHERE p.owner=e.owner AND p.student_id=e.student_id AND p.due=e.first_due AND p.status='paid')`,[owner,studentId]);
}
export async function enrollmentPending(c:Q,owner:string,studentId:string){
 return !!(await c.query("SELECT 1 FROM suite_enrollments WHERE owner=$1 AND student_id=$2 AND activated_at IS NULL",[owner,studentId])).rowCount;
}
