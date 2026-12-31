import type {Q} from "./academy-account";
import type {LineInfo} from "./live";

// A chamada organiza os avisos, sem mudar o direito de iniciar via QR ou NFC.
const windowSql="interval '2 minutes'";
const valid="expires_at>statement_timestamp() AND (call_at IS NULL OR call_at+"+windowSql+">statement_timestamp())";
export async function cleanLine(db:Q,owner:string,machine?:string){
  await db.query(`DELETE FROM live_line WHERE owner=$1 AND ($2::text IS NULL OR machine=$2)
    AND NOT (${valid})`,[owner,machine??null]);
}
export async function joinLine(db:Q,owner:string,student:string,machine:string){
  // O chamador já bloqueou o uso atual e verificou plano e vínculo.
  const r=await db.query(`INSERT INTO live_line(owner,student,machine) VALUES($1,$2,$3)
    ON CONFLICT(owner,student) DO NOTHING`,[owner,student,machine]);
  return !!r.rowCount;
}
// A mesma transação que encerra o uso também agenda a sequência de chamadas.
// Os intervalos já vencidos nunca voltam ao início da fila.
export async function releaseLine(db:Q,owner:string,machine:string){
  await cleanLine(db,owner,machine);
  await db.query(`WITH ranked AS (
    SELECT ticket,expires_at,row_number() OVER(ORDER BY ticket)-1 AS pos,
      first_value(call_at) OVER(ORDER BY ticket) AS first_call
    FROM live_line WHERE owner=$1 AND machine=$2
  )
  -- Uma espera que vence antes de dois minutos não segura quem vem depois.
  , slots AS (
    SELECT ticket,pos,least(first_call,statement_timestamp(),
      min(expires_at-(pos+1)*${windowSql}) OVER (ORDER BY ticket ROWS BETWEEN UNBOUNDED PRECEDING AND 1 PRECEDING)
    ) AS base FROM ranked
  )
  UPDATE live_line q SET call_at=slots.base+slots.pos*${windowSql}
  FROM slots WHERE q.owner=$1 AND q.ticket=slots.ticket`,[owner,machine]);
}
export async function startLine(db:Q,owner:string,machine:string,student:string){
  await cleanLine(db,owner,machine);
  await db.query("DELETE FROM live_line WHERE owner=$1 AND machine=$2 AND student=$3",[owner,machine,student]);
  await db.query("UPDATE live_line SET call_at=NULL WHERE owner=$1 AND machine=$2 AND call_at IS NOT NULL",[owner,machine]);
}
export async function leaveLine(db:Q,owner:string,student:string,ticket:string){
  // ticket protege contra um botão antigo removendo uma entrada recente.
  const r=await db.query(`DELETE FROM live_line WHERE owner=$1 AND student=$2 AND ticket::text=$3
     RETURNING machine,call_at`,[owner,student,ticket]);
  if(!r.rowCount)return false;
  if(r.rows[0].call_at)await releaseLine(db,owner,r.rows[0].machine);
  return true;
}
// Exibição pública. Não selecionar aluno, ticket, horários ou posição.
export async function publicLineCounts(db:Q,owner:string){
  const r=await db.query<{machine:string;total:number}>(`SELECT machine,count(*)::int AS total
    FROM live_line WHERE owner=$1 AND ${valid} GROUP BY machine`,[owner]);
  return new Map(r.rows.map(row=>[row.machine,row.total]));
}
export async function lines(db:Q,owner:string,student:string|null|undefined):Promise<LineInfo[]>{
  const r=await db.query(`WITH active AS (
    SELECT machine,student,ticket,call_at,expires_at,joined_at,
      row_number() OVER(PARTITION BY machine ORDER BY ticket)::int AS position
    FROM live_line WHERE owner=$1 AND ${valid}
  )
  SELECT q.machine,m.payload::jsonb->>'name' AS name,count(*)::int AS total,
    max(q.position) FILTER (WHERE student=$2) AS pos,
    max(q.ticket) FILTER (WHERE student=$2)::text AS ticket,
    max(q.call_at) FILTER (WHERE student=$2) AS called,
    max(q.expires_at) FILTER (WHERE student=$2) AS expires,
    extract(epoch FROM (statement_timestamp()-min(q.joined_at)))::int AS age,
    statement_timestamp() AS stamp
  FROM active q JOIN gym_entries m ON m.owner=$1 AND m.id=q.machine
  WHERE m.payload::jsonb->>'kind'='machine' AND m.payload::jsonb->>'status'='Disponível'
  GROUP BY q.machine,m.payload ORDER BY total DESC,age DESC,q.machine`,[owner,student??null]);
  return r.rows.map(row=>{
    const item={machine:row.machine,name:row.name,total:row.total};
    if(!student)return {...item,minutes:Math.max(0,Math.floor(row.age/60))};
    if(!row.pos)return item;
    const now=Date.parse(row.stamp),call=row.called?Date.parse(row.called):null;
    const called=call!==null&&call<=now;
    const until=Math.min(Date.parse(row.expires),called?call!+120000:Infinity);
    return {...item,mine:{ticket:row.ticket,position:row.pos,called,seconds:Math.max(0,Math.ceil((until-now)/1000))}};
  });
}
