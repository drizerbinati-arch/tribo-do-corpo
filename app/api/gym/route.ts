import { DB, database } from "@/db/portable";
import {currentUser,sameOrigin} from "@/lib/portable-auth";
import { demoData, entrySchema, today } from "@/lib/gym";
const json = (v: unknown, status = 200) =>
  Response.json(v, { status, headers: { "Cache-Control": "no-store" } });
export async function GET(req: Request) {
  const identity = await currentUser(req);
  const user = identity?.owner;
  if (!identity || !user) return json({ error: "Faça login para abrir sua academia." }, 401);
  if(identity.role==="student") return json({error:"Acesso restrito à equipe."},403);
  if(identity.role==="teacher"){
    const r=await database().query<{payload:string;version:number}>("SELECT e.payload,e.version FROM gym_entries e WHERE e.owner=$1 AND (e.payload::jsonb->>'kind'='machine' OR EXISTS(SELECT 1 FROM staff_student_access a JOIN staff_accounts s ON s.owner=a.owner AND s.user_id=a.teacher_id WHERE a.owner=e.owner AND a.teacher_id=$2 AND s.enabled AND s.activated_at IS NOT NULL AND a.student_id=CASE WHEN e.payload::jsonb->>'kind'='student' THEN e.id ELSE e.payload::jsonb->>'studentId' END)) ORDER BY e.id",[user,identity.id]);
    return json({profile:identity,rows:r.rows.map(row=>{const data=JSON.parse(row.payload);if(data.kind==="student")delete data.membership;if(data.kind==="machine")data.checks=[];return {data,version:row.version}})});
  }
  const db = DB;
  const read = () =>
    db
      .prepare(
        "SELECT payload,version FROM gym_entries WHERE owner=? ORDER BY id",
      )
      .bind(user)
      .all<{ payload: string; version: number }>();
  let rows = await read();
  if (!rows.results.length) {
    const email=identity.email;
    if(email && await db.prepare("SELECT email FROM club_members WHERE email=?").bind(email).first())
      return json({error:"Acesse sua área de aluno em /aluno."},403);
  }
  if (!rows.results.length) {
    await db.batch(
      demoData(today()).map((e) =>
        db
          .prepare(
            "INSERT OR IGNORE INTO gym_entries(owner,id,payload,version) VALUES(?,?,?,1)",
          )
          .bind(user, e.id, JSON.stringify(e)),
      ),
    );
    rows = await read();
  }
  return json({
    profile:identity,
    rows: rows.results.map((r) => ({
      data: JSON.parse(r.payload),
      version: r.version,
    })),
  });
}
export async function POST(req: Request) {
  const identity = await currentUser(req);
  const user = identity?.owner;
  if (!identity || !user) return json({ error: "Sessão expirada." }, 401);
  if(identity.role==="student") return json({error:"Acesso restrito à equipe."},403);
  if (
    !sameOrigin(req)
  )
    return json({ error: "Origem inválida." }, 403);
  let body;
  try {
    body = (await req.json()) as { data: unknown; version: number };
  } catch {
    return json({ error: "Dados inválidos." }, 400);
  }
  const parsed = entrySchema.safeParse(body?.data);
  if (
    !parsed.success ||
    !Number.isSafeInteger(body.version) ||
    body.version < 0
  )
    return json({ error: "Revise os campos informados." }, 400);
  const e = parsed.data,
    db = DB;
  const teacher=identity.role==="teacher";
  const assignment="EXISTS(SELECT 1 FROM staff_student_access a JOIN staff_accounts s ON s.owner=a.owner AND s.user_id=a.teacher_id WHERE a.owner=? AND a.teacher_id=? AND a.student_id=? AND s.enabled AND s.activated_at IS NOT NULL)";
  if(teacher&&(!("studentId" in e)||!await db.prepare("SELECT 1 WHERE "+assignment).bind(user,identity.id,e.studentId).first()))return json({error:"Você não tem acesso a este registro."},403);
  const mail=identity.email;
  if(mail && await db.prepare("SELECT email FROM club_members WHERE email=?").bind(mail).first() &&
    !await db.prepare("SELECT id FROM gym_entries WHERE owner=? LIMIT 1").bind(user).first())
      return json({error:"Acesso administrativo não autorizado."},403);
  if ("studentId" in e) {
    const st = await db
      .prepare(
        "SELECT id FROM gym_entries WHERE owner=? AND id=? AND json_extract(payload,'$.kind')='student'",
      )
      .bind(user, e.studentId)
      .first();
    if (!st) return json({ error: "Aluno não encontrado." }, 400);
  }
  if (e.kind === "checkin" && (e.date !== today() || e.id !== "checkin:"+e.studentId+":"+e.date)) return json({error:"O check-in deve corresponder ao dia de hoje."},422);
  if (e.kind === "assessment") {
    if (e.date > today())
      return json({ error: "A data da avaliação não pode ser futura." }, 422);
    if (e.nextDate && e.nextDate <= e.date)
      return json(
        { error: "A reavaliação deve ser posterior à data desta ficha." },
        422,
      );
    if (e.muscle != null && e.muscle > e.weight)
      return json(
        { error: "A massa muscular não pode ultrapassar o peso corporal." },
        422,
      );
  }
  // Check date uniqueness within the write so simultaneous requests cannot both insert.
  const sameDate =
    "SELECT 1 FROM gym_entries WHERE owner=? AND id<>? AND json_extract(payload,'$.kind')='assessment' AND json_extract(payload,'$.studentId')=? AND json_extract(payload,'$.date')=?";
  const dateParams =
    e.kind === "assessment" ? [user, e.id, e.studentId, e.date] : [];
  const accessParams=teacher&&"studentId" in e?[user,identity.id,e.studentId]:[];
  const guard = (e.kind === "assessment" ? "NOT EXISTS (" + sameDate + ")" : "TRUE")+(teacher?" AND "+assignment:"");
  const values = JSON.stringify(e);
  const result =
    body.version === 0
      ? await db
          .prepare(
            "INSERT OR IGNORE INTO gym_entries(owner,id,payload,version) SELECT ?,?,?,1 WHERE " +
              guard,
          )
          .bind(user, e.id, values, ...dateParams,...accessParams)
          .run()
      : await db
          .prepare(
            "UPDATE gym_entries SET payload=?,version=version+1 WHERE owner=? AND id=? AND version=? AND json_extract(payload,'$.kind')=? AND " +
              guard+(teacher?" AND json_extract(payload,'$.studentId')=?":""),
          )
          .bind(values, user, e.id, body.version, e.kind, ...dateParams,...accessParams,...(teacher&&"studentId" in e?[e.studentId]:[]))
          .run();
  if (
    !result.meta.changes &&
    e.kind === "assessment" &&
    (await db
      .prepare(sameDate)
      .bind(...dateParams)
      .first())
  ) {
    return json(
      {
        error:
          "Já existe uma avaliação deste aluno nesta data. Escolha outra data ou edite a ficha pelo histórico.",
      },
      422,
    );
  }
  return result.meta.changes === 1
    ? json({ version: body.version + 1 })
    : json(
        {
          error:
            "Esta ficha foi atualizada em outra aba. Confira a versão mais recente e repita a alteração.",
        },
        409,
      );
}
