import { DB } from "@/db/portable";
import {currentUser,sameOrigin} from "@/lib/portable-auth";
import { demoData, entrySchema, today } from "@/lib/gym";
const json = (v: unknown, status = 200) =>
  Response.json(v, { status, headers: { "Cache-Control": "no-store" } });
export async function GET(req: Request) {
  const identity = await currentUser(req);
  const user = identity?.id;
  if (!user) return json({ error: "Faça login para abrir sua academia." }, 401);
  if(identity.role!=="admin") return json({error:"Acesso administrativo restrito."},403);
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
    rows: rows.results.map((r) => ({
      data: JSON.parse(r.payload),
      version: r.version,
    })),
  });
}
export async function POST(req: Request) {
  const identity = await currentUser(req);
  const user = identity?.id;
  if (!user) return json({ error: "Sessão expirada." }, 401);
  if(identity.role!=="admin") return json({error:"Acesso administrativo restrito."},403);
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
  const guard = e.kind === "assessment" ? "NOT EXISTS (" + sameDate + ")" : "1";
  const values = JSON.stringify(e);
  const result =
    body.version === 0
      ? await db
          .prepare(
            "INSERT OR IGNORE INTO gym_entries(owner,id,payload,version) SELECT ?,?,?,1 WHERE " +
              guard,
          )
          .bind(user, e.id, values, ...dateParams)
          .run()
      : await db
          .prepare(
            "UPDATE gym_entries SET payload=?,version=version+1 WHERE owner=? AND id=? AND version=? AND json_extract(payload,'$.kind')=? AND " +
              guard,
          )
          .bind(values, user, e.id, body.version, e.kind, ...dateParams)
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
