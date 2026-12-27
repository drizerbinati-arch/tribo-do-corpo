CREATE TABLE IF NOT EXISTS gym_entries(owner text NOT NULL,id text NOT NULL,payload text NOT NULL,version integer NOT NULL,PRIMARY KEY(owner,id));
CREATE TABLE IF NOT EXISTS club_records(owner text NOT NULL,id text NOT NULL,payload text NOT NULL,PRIMARY KEY(owner,id));
CREATE TABLE IF NOT EXISTS club_members(email text PRIMARY KEY,owner text NOT NULL,student_id text NOT NULL,enabled integer NOT NULL DEFAULT 1);
CREATE TABLE IF NOT EXISTS equipment_use(owner text NOT NULL,id text NOT NULL,machine_id text NOT NULL,student_id text NOT NULL,started bigint NOT NULL,ended bigint,day text NOT NULL,payload text NOT NULL,PRIMARY KEY(owner,id));
CREATE UNIQUE INDEX IF NOT EXISTS equipment_open_machine ON equipment_use(owner,machine_id) WHERE ended IS NULL;
CREATE UNIQUE INDEX IF NOT EXISTS equipment_open_student ON equipment_use(owner,student_id) WHERE ended IS NULL;
CREATE UNIQUE INDEX IF NOT EXISTS assessment_unique_day ON gym_entries(owner,(payload::jsonb->>'studentId'),(payload::jsonb->>'date')) WHERE payload::jsonb->>'kind'='assessment';
CREATE TABLE IF NOT EXISTS auth_users(id text PRIMARY KEY,email text NOT NULL UNIQUE,password_hash text NOT NULL,role text NOT NULL CHECK(role IN('admin','student')),created_at timestamptz DEFAULT now());
CREATE TABLE IF NOT EXISTS auth_sessions(token_hash text PRIMARY KEY,user_id text NOT NULL REFERENCES auth_users(id) ON DELETE CASCADE,expires_at timestamptz NOT NULL);
CREATE TABLE IF NOT EXISTS auth_invites(token_hash text PRIMARY KEY,email text NOT NULL,owner text NOT NULL,expires_at timestamptz NOT NULL,used_at timestamptz);
CREATE TABLE IF NOT EXISTS auth_attempts(subject text PRIMARY KEY,attempts integer NOT NULL,reset_at timestamptz NOT NULL);

-- Financeiro: tabelas adicionais, sem alterar os dados existentes.
CREATE TABLE IF NOT EXISTS finance_suppliers (
 owner text NOT NULL, id text NOT NULL, name text NOT NULL, contact text NOT NULL DEFAULT '',
 document text NOT NULL DEFAULT '', notes text NOT NULL DEFAULT '', version integer NOT NULL DEFAULT 1,
 PRIMARY KEY(owner,id)
);
CREATE TABLE IF NOT EXISTS finance_entries (
 owner text NOT NULL, id text NOT NULL, direction text NOT NULL CHECK(direction IN ('expense','income')),
 description text NOT NULL, category text NOT NULL, supplier_id text, amount_cents integer NOT NULL CHECK(amount_cents BETWEEN 1 AND 100000000),
 due date NOT NULL, settled_on date, method text, cancelled boolean NOT NULL DEFAULT false,
 notes text NOT NULL DEFAULT '', series_id text NOT NULL, installment integer NOT NULL, installments integer NOT NULL,
 version integer NOT NULL DEFAULT 1, created_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(owner,id), UNIQUE(owner,series_id,installment),
 FOREIGN KEY(owner,supplier_id) REFERENCES finance_suppliers(owner,id),
 CHECK(installment BETWEEN 1 AND installments AND installments BETWEEN 1 AND 24),
 CHECK((settled_on IS NULL AND method IS NULL) OR (settled_on IS NOT NULL AND method IS NOT NULL AND NOT cancelled)),
 CHECK(direction='expense' OR supplier_id IS NULL)
);
CREATE INDEX IF NOT EXISTS finance_due ON finance_entries(owner,due);
CREATE INDEX IF NOT EXISTS finance_settled ON finance_entries(owner,settled_on);
CREATE TABLE IF NOT EXISTS finance_events (
 owner text NOT NULL, entry_id text NOT NULL, event_id bigint GENERATED ALWAYS AS IDENTITY,
 action text NOT NULL CHECK(action IN ('create','edit','settle','reverse','cancel')),
 snapshot jsonb NOT NULL, created_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(owner,event_id), FOREIGN KEY(owner,entry_id) REFERENCES finance_entries(owner,id)
);

-- Cartão do aluno: identificador opaco de navegação, não uma credencial de acesso.
CREATE TABLE IF NOT EXISTS student_cards (
 owner text NOT NULL, student_id text NOT NULL, code uuid NOT NULL UNIQUE,
 created_at timestamptz NOT NULL DEFAULT now(), rotated_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(owner,student_id),
 FOREIGN KEY(owner,student_id) REFERENCES gym_entries(owner,id) ON DELETE CASCADE
);

-- Equipe: migração aditiva e compatível com contas e fichas já existentes.
ALTER TABLE auth_users ADD COLUMN IF NOT EXISTS display_name text NOT NULL DEFAULT '';
DO $$ BEGIN
 IF EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid='auth_users'::regclass AND conname='auth_users_role_check' AND pg_get_constraintdef(oid) NOT LIKE '%teacher%') THEN
  ALTER TABLE auth_users DROP CONSTRAINT auth_users_role_check;
  ALTER TABLE auth_users ADD CONSTRAINT auth_users_role_check CHECK(role IN('admin','student','teacher'));
 END IF;
END $$;
CREATE TABLE IF NOT EXISTS staff_accounts (
 user_id text PRIMARY KEY REFERENCES auth_users(id) ON DELETE CASCADE,
 owner text NOT NULL REFERENCES auth_users(id),
 enabled boolean NOT NULL DEFAULT true,
 activated_at timestamptz,
 UNIQUE(owner,user_id), CHECK(owner<>user_id)
);
CREATE TABLE IF NOT EXISTS staff_student_access (
 owner text NOT NULL, teacher_id text NOT NULL, student_id text NOT NULL,
 PRIMARY KEY(owner,teacher_id,student_id),
 FOREIGN KEY(owner,teacher_id) REFERENCES staff_accounts(owner,user_id) ON DELETE CASCADE,
 FOREIGN KEY(owner,student_id) REFERENCES gym_entries(owner,id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS staff_invites (
 token_hash text PRIMARY KEY,
 user_id text NOT NULL REFERENCES staff_accounts(user_id) ON DELETE CASCADE,
 expires_at timestamptz NOT NULL, used_at timestamptz
);

-- Vínculos pedagógicos: consulta inversa aluno -> professores, sem alterar os vínculos existentes.
CREATE INDEX IF NOT EXISTS staff_student_access_student ON staff_student_access(owner,student_id,teacher_id);
