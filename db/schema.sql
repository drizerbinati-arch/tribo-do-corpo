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

-- Agenda de atendimentos: datas/horas locais da academia, sem modificar registros existentes.
CREATE TABLE IF NOT EXISTS gym_appointments (
 owner text NOT NULL REFERENCES auth_users(id),
 id text NOT NULL, student_id text NOT NULL, professional_id text NOT NULL REFERENCES auth_users(id),
 day date NOT NULL, start_min integer NOT NULL, end_min integer NOT NULL,
 kind text NOT NULL CHECK(kind IN ('assessment','reassessment','training','orientation','other')),
 status text NOT NULL DEFAULT 'scheduled' CHECK(status IN ('scheduled','confirmed','completed','missed','cancelled')),
 notes text NOT NULL DEFAULT '', version integer NOT NULL DEFAULT 1,
 created_by text NOT NULL REFERENCES auth_users(id), updated_by text NOT NULL REFERENCES auth_users(id),
 created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(owner,id),
 FOREIGN KEY(owner,student_id) REFERENCES gym_entries(owner,id),
 CHECK(start_min>=0 AND end_min<=1440 AND end_min-start_min BETWEEN 15 AND 180 AND start_min%5=0 AND end_min%5=0)
);
CREATE INDEX IF NOT EXISTS gym_appointments_day ON gym_appointments(owner,day,start_min);
CREATE INDEX IF NOT EXISTS gym_appointments_professional ON gym_appointments(owner,professional_id,day,start_min) WHERE status IN ('scheduled','confirmed');
CREATE INDEX IF NOT EXISTS gym_appointments_student ON gym_appointments(owner,student_id,day,start_min);
CREATE TABLE IF NOT EXISTS gym_appointment_events (
 owner text NOT NULL, appointment_id text NOT NULL, event_id bigint GENERATED ALWAYS AS IDENTITY,
 actor_id text NOT NULL REFERENCES auth_users(id),
 action text NOT NULL CHECK(action IN ('create','edit','confirm','complete','miss','cancel')),
 day date NOT NULL, start_min integer NOT NULL, end_min integer NOT NULL,
 professional_id text NOT NULL REFERENCES auth_users(id),
 status text NOT NULL CHECK(status IN ('scheduled','confirmed','completed','missed','cancelled')),
 at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(owner,event_id),
 FOREIGN KEY(owner,appointment_id) REFERENCES gym_appointments(owner,id)
);
CREATE INDEX IF NOT EXISTS gym_appointment_events_by_id ON gym_appointment_events(owner,appointment_id,event_id);

-- Frequência: confirmação pela equipe separada do check-in diário existente.
-- A presença canônica permanece em gym_entries (inclusive ranking e histórico).
CREATE TABLE IF NOT EXISTS attendance_confirmations (
 owner text NOT NULL REFERENCES auth_users(id),
 student_id text NOT NULL,
 day date NOT NULL,
 method text NOT NULL CHECK(method IN ('qr','manual')),
 confirmed_by text NOT NULL REFERENCES auth_users(id),
 confirmed_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(owner,student_id,day),
 FOREIGN KEY(owner,student_id) REFERENCES gym_entries(owner,id)
);
CREATE INDEX IF NOT EXISTS attendance_confirmations_day ON attendance_confirmations(owner,day);
CREATE INDEX IF NOT EXISTS gym_attendance_student_day ON gym_entries(owner,(payload::jsonb->>'studentId'),(payload::jsonb->>'date')) WHERE payload::jsonb->>'kind'='checkin';

-- Relacionamento: telefone e dia/mês de aniversário separados das fichas de treino.
-- A autorização é por finalidade e concedida somente pelo aluno autenticado.
CREATE TABLE IF NOT EXISTS relationship_contacts (
 owner text NOT NULL, student_id text NOT NULL,
 phone text NOT NULL DEFAULT '', birth_month smallint, birth_day smallint,
 birthday_consent_at timestamptz, renewal_consent_at timestamptz,
 version integer NOT NULL DEFAULT 1, updated_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(owner,student_id),
 FOREIGN KEY(owner,student_id) REFERENCES gym_entries(owner,id) ON DELETE CASCADE,
 CHECK(phone='' OR phone ~ '^[1-9][0-9]{7,14}$'),
 CHECK((birth_month IS NULL AND birth_day IS NULL) OR (birth_month IS NOT NULL AND birth_day IS NOT NULL AND birth_month BETWEEN 1 AND 12 AND birth_day BETWEEN 1 AND CASE WHEN birth_month=2 THEN 29 WHEN birth_month IN (4,6,9,11) THEN 30 ELSE 31 END)),
 CHECK(phone<>'' OR (birthday_consent_at IS NULL AND renewal_consent_at IS NULL))
);
CREATE TABLE IF NOT EXISTS relationship_contact_audit (
 owner text NOT NULL, student_id text NOT NULL, version integer NOT NULL,
 actor_id text NOT NULL REFERENCES auth_users(id), actor_role text NOT NULL CHECK(actor_role IN ('admin','student')),
 birthday_allowed boolean NOT NULL, renewal_allowed boolean NOT NULL,
 phone_last4 text NOT NULL, phone_changed boolean NOT NULL,
 recorded_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(owner,student_id,version),
 FOREIGN KEY(owner,student_id) REFERENCES relationship_contacts(owner,student_id) ON DELETE CASCADE
);
-- Preparação é distinta de envio manual informado; não há confirmação de entrega.
CREATE TABLE IF NOT EXISTS relationship_messages (
 owner text NOT NULL, student_id text NOT NULL, purpose text NOT NULL CHECK(purpose IN ('birthday','renewal')),
 event_day date NOT NULL, draft_id uuid NOT NULL UNIQUE,
 prepared_at timestamptz NOT NULL DEFAULT now(), prepared_by text NOT NULL REFERENCES auth_users(id),
 consent_version integer NOT NULL, sent_at timestamptz, sent_by text REFERENCES auth_users(id),
 PRIMARY KEY(owner,student_id,purpose,event_day),
 FOREIGN KEY(owner,student_id) REFERENCES gym_entries(owner,id) ON DELETE CASCADE,
 CHECK((sent_at IS NULL)=(sent_by IS NULL))
);
CREATE INDEX IF NOT EXISTS relationship_messages_recent ON relationship_messages(owner,prepared_at DESC);

-- Rascunhos de avaliação: dados preliminares privados por profissional, aluno e ficha.
-- Um rascunho não é uma avaliação concluída, nem aparece no portal/ranking.
CREATE TABLE IF NOT EXISTS assessment_drafts (
 owner text NOT NULL, actor_id text NOT NULL REFERENCES auth_users(id), student_id text NOT NULL,
 target text NOT NULL, base_version integer NOT NULL CHECK(base_version>=0),
 revision integer NOT NULL DEFAULT 1 CHECK(revision>=1), payload jsonb NOT NULL,
 updated_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(owner,actor_id,student_id,target),
 FOREIGN KEY(owner,student_id) REFERENCES gym_entries(owner,id) ON DELETE CASCADE,
 CHECK((target='new' AND base_version=0) OR (target LIKE 'edit:%' AND base_version>0))
);

-- Autorização fotográfica: decisão explícita do aluno, sem consentimento implícito.
CREATE TABLE IF NOT EXISTS photo_consents (
 owner text NOT NULL, student_id text NOT NULL,
 allowed boolean NOT NULL, version integer NOT NULL CHECK(version>=1),
 actor_id text NOT NULL REFERENCES auth_users(id), changed_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(owner,student_id),
 FOREIGN KEY(owner,student_id) REFERENCES gym_entries(owner,id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS photo_consent_events (
 owner text NOT NULL, student_id text NOT NULL, version integer NOT NULL CHECK(version>=1),
 allowed boolean NOT NULL, actor_id text NOT NULL REFERENCES auth_users(id),
 changed_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(owner,student_id,version),
 FOREIGN KEY(owner,student_id) REFERENCES photo_consents(owner,student_id) ON DELETE CASCADE
);

-- Portal instalável: comprovantes idempotentes, avisos e inscrições Web Push.
CREATE TABLE IF NOT EXISTS series_receipts (
 owner text NOT NULL, student_id text NOT NULL, request_id uuid NOT NULL,
 command jsonb NOT NULL, result_version integer NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(owner,student_id,request_id),
 FOREIGN KEY(owner,student_id) REFERENCES gym_entries(owner,id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS portal_notice_reads (
 owner text NOT NULL, student_id text NOT NULL, notice_id text NOT NULL,
 read_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(owner,student_id,notice_id),
 FOREIGN KEY(owner,student_id) REFERENCES gym_entries(owner,id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS portal_push_keys (
 singleton boolean PRIMARY KEY CHECK(singleton), public_key text NOT NULL, private_key text NOT NULL
);
CREATE TABLE IF NOT EXISTS portal_push_subscriptions (
 endpoint text PRIMARY KEY, owner text NOT NULL, student_id text NOT NULL, user_id text NOT NULL REFERENCES auth_users(id) ON DELETE CASCADE,
 subscription jsonb NOT NULL, last_push_day date, updated_at timestamptz NOT NULL DEFAULT now(),
 FOREIGN KEY(owner,student_id) REFERENCES gym_entries(owner,id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS portal_push_student ON portal_push_subscriptions(owner,student_id);

-- Tribo Evolution: classificação técnica independente dos pontos do Clube VIP.
CREATE TABLE IF NOT EXISTS evolution_config (
 owner text PRIMARY KEY REFERENCES auth_users(id) ON DELETE CASCADE,
 rules jsonb NOT NULL, version integer NOT NULL CHECK(version>=0),
 updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS evolution_students (
 owner text NOT NULL, student_id text NOT NULL,
 level text NOT NULL CHECK(level IN ('beginner','junior','experienced','master')),
 level_day date NOT NULL, version integer NOT NULL CHECK(version>0),
 updated_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(owner,student_id),
 FOREIGN KEY(owner,student_id) REFERENCES gym_entries(owner,id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS evolution_events (
 owner text NOT NULL, student_id text NOT NULL, event_id uuid NOT NULL UNIQUE,
 version integer NOT NULL CHECK(version>0),
 from_level text NOT NULL CHECK(from_level IN ('beginner','junior','experienced','master')),
 to_level text NOT NULL CHECK(to_level IN ('beginner','junior','experienced','master')),
 mode text NOT NULL CHECK(mode IN ('promotion','placement','correction')),
 reason text NOT NULL, actor_id text NOT NULL REFERENCES auth_users(id),
 actor_name text NOT NULL, day date NOT NULL, occurred_at timestamptz NOT NULL DEFAULT now(),
 snapshot jsonb NOT NULL,
 PRIMARY KEY(owner,student_id,version),
 FOREIGN KEY(owner,student_id) REFERENCES gym_entries(owner,id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS evolution_event_recent ON evolution_events(owner,student_id,day DESC);

-- Tribo Rewards: carteira de pontos não monetários; razão imutável e resgates auditáveis.
CREATE TABLE IF NOT EXISTS rewards_config (
 owner text PRIMARY KEY REFERENCES auth_users(id) ON DELETE CASCADE,
 rules jsonb NOT NULL, active boolean NOT NULL DEFAULT false, start_day date,
 version integer NOT NULL DEFAULT 0 CHECK(version>=0),
 updated_at timestamptz NOT NULL DEFAULT now(),
 CHECK(NOT active OR start_day IS NOT NULL)
);
CREATE TABLE IF NOT EXISTS rewards_catalog (
 owner text NOT NULL REFERENCES auth_users(id) ON DELETE CASCADE,
 id uuid NOT NULL, title text NOT NULL, description text NOT NULL,
 category text NOT NULL CHECK(category IN ('gift','service','experience','benefit')),
 cost integer NOT NULL CHECK(cost BETWEEN 1 AND 1000000),
 stock integer CHECK(stock>=0), active boolean NOT NULL,
 version integer NOT NULL DEFAULT 1 CHECK(version>0),
 created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(owner,id)
);
CREATE TABLE IF NOT EXISTS rewards_redemptions (
 owner text NOT NULL, id uuid NOT NULL, student_id text NOT NULL, reward_id uuid NOT NULL,
 request_id uuid NOT NULL, title text NOT NULL, cost integer NOT NULL CHECK(cost>0),
 reserved_stock boolean NOT NULL, status text NOT NULL CHECK(status IN ('requested','approved','delivered','cancelled')),
 version integer NOT NULL DEFAULT 1 CHECK(version>0), requested_day date NOT NULL, updated_day date NOT NULL,
 requested_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(owner,id), UNIQUE(owner,student_id,request_id),
 FOREIGN KEY(owner,student_id) REFERENCES gym_entries(owner,id) ON DELETE CASCADE,
 FOREIGN KEY(owner,reward_id) REFERENCES rewards_catalog(owner,id)
);
CREATE INDEX IF NOT EXISTS rewards_redemptions_status ON rewards_redemptions(owner,status,requested_at DESC);
CREATE INDEX IF NOT EXISTS rewards_redemptions_student ON rewards_redemptions(owner,student_id,requested_at DESC);
CREATE TABLE IF NOT EXISTS rewards_ledger (
 owner text NOT NULL, student_id text NOT NULL, source_key text NOT NULL,
 kind text NOT NULL CHECK(kind IN ('attendance','workout','achievement','promotion','challenge','redeem','refund','adjustment')),
 amount integer NOT NULL CHECK(amount<>0),
 label text NOT NULL, day date NOT NULL, actor_id text REFERENCES auth_users(id),
 recorded_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(owner,student_id,source_key),
 FOREIGN KEY(owner,student_id) REFERENCES gym_entries(owner,id) ON DELETE CASCADE,
 CHECK((kind='redeem' AND amount<0) OR kind='adjustment' OR (kind<>'redeem' AND amount>0))
);
CREATE INDEX IF NOT EXISTS rewards_ledger_recent ON rewards_ledger(owner,student_id,recorded_at DESC);
CREATE TABLE IF NOT EXISTS rewards_redemption_events (
 owner text NOT NULL, redemption_id uuid NOT NULL, version integer NOT NULL CHECK(version>0),
 status text NOT NULL CHECK(status IN ('requested','approved','delivered','cancelled')),
 actor_id text NOT NULL REFERENCES auth_users(id), actor_name text NOT NULL,
 reason text NOT NULL DEFAULT '', day date NOT NULL, recorded_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(owner,redemption_id,version),
 FOREIGN KEY(owner,redemption_id) REFERENCES rewards_redemptions(owner,id) ON DELETE CASCADE
);

-- Passkeys (WebAuthn): somente credenciais públicas e desafios descartáveis.
CREATE TABLE IF NOT EXISTS auth_passkey_users (
 user_id text PRIMARY KEY REFERENCES auth_users(id) ON DELETE CASCADE,
 handle text NOT NULL UNIQUE
);
CREATE TABLE IF NOT EXISTS auth_passkeys (
 id text PRIMARY KEY,
 user_id text NOT NULL REFERENCES auth_users(id) ON DELETE CASCADE,
 label text NOT NULL,
 public_key text NOT NULL,
 counter bigint NOT NULL CHECK(counter BETWEEN 0 AND 4294967295),
 transports jsonb NOT NULL DEFAULT '[]',
 device_type text NOT NULL,
 backed_up boolean NOT NULL DEFAULT false,
 created_at timestamptz NOT NULL DEFAULT now(),
 last_used_at timestamptz
);
CREATE INDEX IF NOT EXISTS auth_passkeys_user_idx ON auth_passkeys(user_id);
CREATE TABLE IF NOT EXISTS auth_passkey_challenges (
 flow_hash text PRIMARY KEY,
 kind text NOT NULL CHECK(kind IN ('registration','authentication')),
 challenge text NOT NULL,
 user_id text REFERENCES auth_users(id) ON DELETE CASCADE,
 session_hash text,
 label text,
 expires_at timestamptz NOT NULL
);
CREATE INDEX IF NOT EXISTS auth_passkey_challenges_exp_idx ON auth_passkey_challenges(expires_at);
CREATE INDEX IF NOT EXISTS auth_passkey_challenges_user_idx ON auth_passkey_challenges(user_id);

-- Tribo Pay: cobranças estáticas Pix e baixa auditável. Sem gravar recebimentos
-- em duplicidade: a baixa usa a mesma chave de renovação de club_records.
CREATE TABLE IF NOT EXISTS pay_settings (
 owner text PRIMARY KEY REFERENCES auth_users(id),
 pix_key text NOT NULL, merchant text NOT NULL, city text NOT NULL,
 version integer NOT NULL DEFAULT 1, updated_at timestamptz NOT NULL DEFAULT now(),
 updated_by text NOT NULL REFERENCES auth_users(id)
);
CREATE TABLE IF NOT EXISTS pay_invoices (
 owner text NOT NULL REFERENCES auth_users(id), id uuid NOT NULL,
 student_id text NOT NULL, due date NOT NULL, next_due date NOT NULL CHECK(next_due>due),
 amount_cents integer NOT NULL CHECK(amount_cents BETWEEN 1 AND 10000000),
 txid text NOT NULL UNIQUE, pix_payload text NOT NULL, merchant text NOT NULL,
 status text NOT NULL DEFAULT 'open' CHECK(status IN ('open','paid','cancelled')),
 version integer NOT NULL DEFAULT 1, created_at timestamptz NOT NULL DEFAULT now(),
 created_by text NOT NULL REFERENCES auth_users(id),
 paid_on date, bank_reference text, paid_by text REFERENCES auth_users(id),
 closed_at timestamptz, closed_by text REFERENCES auth_users(id), cancel_reason text,
 PRIMARY KEY(owner,id), FOREIGN KEY(owner,student_id) REFERENCES gym_entries(owner,id),
 CHECK((status='paid')=(paid_on IS NOT NULL AND bank_reference IS NOT NULL AND paid_by IS NOT NULL))
);
CREATE UNIQUE INDEX IF NOT EXISTS pay_invoice_cycle ON pay_invoices(owner,student_id,due) WHERE status<>'cancelled';
CREATE UNIQUE INDEX IF NOT EXISTS pay_bank_reference ON pay_invoices(owner,bank_reference) WHERE bank_reference IS NOT NULL;
CREATE INDEX IF NOT EXISTS pay_invoice_student ON pay_invoices(owner,student_id,due DESC);
CREATE TABLE IF NOT EXISTS pay_events (
 owner text NOT NULL, invoice_id uuid NOT NULL, event_id bigint GENERATED ALWAYS AS IDENTITY,
 actor_id text NOT NULL REFERENCES auth_users(id), action text NOT NULL CHECK(action IN ('issue','settle','cancel')),
 details text NOT NULL DEFAULT '', created_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(owner,event_id), FOREIGN KEY(owner,invoice_id) REFERENCES pay_invoices(owner,id)
);

-- Tribo Access: QR efêmero, dispositivos revogáveis, entradas e saídas.
CREATE TABLE IF NOT EXISTS access_settings (
 owner text PRIMARY KEY REFERENCES auth_users(id),
 block_overdue boolean NOT NULL DEFAULT false, grace_days integer NOT NULL DEFAULT 0 CHECK(grace_days BETWEEN 0 AND 30),
 version integer NOT NULL DEFAULT 1, updated_at timestamptz NOT NULL DEFAULT now(),
 updated_by text NOT NULL REFERENCES auth_users(id)
);
CREATE TABLE IF NOT EXISTS access_devices (
 owner text NOT NULL REFERENCES auth_users(id), id uuid NOT NULL,
 label text NOT NULL, direction text NOT NULL CHECK(direction IN ('entry','exit')),
 token_hash text NOT NULL UNIQUE, enabled boolean NOT NULL DEFAULT true,
 created_at timestamptz NOT NULL DEFAULT now(), last_seen_at timestamptz,
 PRIMARY KEY(owner,id)
);
CREATE TABLE IF NOT EXISTS access_tokens (
 token_hash text PRIMARY KEY, owner text NOT NULL, student_id text NOT NULL,
 user_id text NOT NULL REFERENCES auth_users(id) ON DELETE CASCADE,
 session_hash text NOT NULL, expires_at timestamptz NOT NULL,
 FOREIGN KEY(owner,student_id) REFERENCES gym_entries(owner,id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS access_tokens_exp ON access_tokens(expires_at);
CREATE INDEX IF NOT EXISTS access_tokens_session ON access_tokens(user_id,session_hash);
CREATE TABLE IF NOT EXISTS access_visits (
 owner text NOT NULL, id uuid NOT NULL, student_id text NOT NULL,
 entered_at timestamptz NOT NULL DEFAULT now(), exited_at timestamptz,
 entry_source text NOT NULL CHECK(entry_source IN ('qr','manual','device')),
 exit_source text CHECK(exit_source IN ('qr','manual','device')),
 PRIMARY KEY(owner,id), FOREIGN KEY(owner,student_id) REFERENCES gym_entries(owner,id),
 CHECK(exited_at IS NULL OR exited_at>=entered_at)
);
CREATE UNIQUE INDEX IF NOT EXISTS access_one_open_visit ON access_visits(owner,student_id) WHERE exited_at IS NULL;
CREATE TABLE IF NOT EXISTS access_events (
 owner text NOT NULL, id uuid NOT NULL, student_id text,
 direction text NOT NULL CHECK(direction IN ('entry','exit')),
 source text NOT NULL CHECK(source IN ('qr','manual','device')),
 allowed boolean NOT NULL, reason text NOT NULL, actor_id text REFERENCES auth_users(id), device_id uuid,
 at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(owner,id)
);
CREATE INDEX IF NOT EXISTS access_events_recent ON access_events(owner,at DESC);

-- Asaas: integração opt-in, reservas locais e notificações persistidas.
CREATE TABLE IF NOT EXISTS pay_asaas_customers (
 owner text NOT NULL REFERENCES auth_users(id), student_id text NOT NULL,
 mode text NOT NULL CHECK(mode IN ('sandbox','production')), customer_id text NOT NULL,
 customer_name text NOT NULL, linked_by text NOT NULL REFERENCES auth_users(id),
 linked_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(owner,student_id,mode), UNIQUE(owner,mode,customer_id),
 FOREIGN KEY(owner,student_id) REFERENCES gym_entries(owner,id)
);
CREATE TABLE IF NOT EXISTS pay_asaas_jobs (
 owner text NOT NULL, invoice_id uuid NOT NULL,
 mode text NOT NULL CHECK(mode IN ('sandbox','production')), customer_id text NOT NULL,
 external_ref text NOT NULL UNIQUE, remote_id text,
 remote_due date NOT NULL, state text NOT NULL DEFAULT 'queued'
 CHECK(state IN ('queued','creating','unknown','ready','confirmed','review','received','sandbox_received','cancelled')),
 message text NOT NULL DEFAULT '', remote_status text, qr_expires_at timestamptz,
 net_cents integer, attempted boolean NOT NULL DEFAULT false,
 next_run timestamptz DEFAULT now(), request_version integer NOT NULL DEFAULT 0,
 lease_id uuid, lease_until timestamptz, updated_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(owner,invoice_id), UNIQUE(mode,remote_id),
 FOREIGN KEY(owner,invoice_id) REFERENCES pay_invoices(owner,id)
);
CREATE INDEX IF NOT EXISTS pay_asaas_queue ON pay_asaas_jobs(next_run) WHERE next_run IS NOT NULL;
CREATE TABLE IF NOT EXISTS pay_asaas_webhooks (
 mode text NOT NULL CHECK(mode IN ('sandbox','production')), owner text NOT NULL REFERENCES auth_users(id),
 event_id text NOT NULL, event_type text NOT NULL, remote_id text NOT NULL, external_ref text,
 received_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(owner,mode,event_id)
);
CREATE INDEX IF NOT EXISTS pay_asaas_webhooks_payment ON pay_asaas_webhooks(owner,mode,remote_id);
ALTER TABLE access_devices ADD COLUMN IF NOT EXISTS last_heartbeat_at timestamptz;

-- Tribo Suite: CRM, aceite eletrônico, loja, aulas, unidades e auditoria.
CREATE TABLE IF NOT EXISTS suite_units (
 owner text NOT NULL REFERENCES auth_users(id), id uuid NOT NULL, name text NOT NULL,
 address text NOT NULL DEFAULT '', active boolean NOT NULL DEFAULT true,
 created_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(owner,id)
);
CREATE UNIQUE INDEX IF NOT EXISTS suite_unit_name ON suite_units(owner,lower(name));
CREATE TABLE IF NOT EXISTS suite_leads (
 owner text NOT NULL REFERENCES auth_users(id), id uuid NOT NULL, name text NOT NULL,
 email text NOT NULL DEFAULT '', phone text NOT NULL DEFAULT '', contact_allowed boolean NOT NULL DEFAULT false,
 consent_at timestamptz, source text NOT NULL DEFAULT '', stage text NOT NULL
 CHECK(stage IN ('new','contact','trial','proposal','won','lost')), next_contact date, trial_day date,
 notes text NOT NULL DEFAULT '', unit_id uuid, student_id text, version integer NOT NULL DEFAULT 1,
 created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(owner,id), FOREIGN KEY(owner,unit_id) REFERENCES suite_units(owner,id),
 FOREIGN KEY(owner,student_id) REFERENCES gym_entries(owner,id), CHECK((stage='won')=(student_id IS NOT NULL))
);
CREATE INDEX IF NOT EXISTS suite_lead_stage ON suite_leads(owner,stage,next_contact);
CREATE TABLE IF NOT EXISTS suite_contracts (
 owner text NOT NULL, id uuid NOT NULL, student_id text NOT NULL, title text NOT NULL,
 body text NOT NULL, document_hash text NOT NULL, status text NOT NULL DEFAULT 'pending'
 CHECK(status IN ('pending','signed','void')), created_by text NOT NULL REFERENCES auth_users(id),
 created_at timestamptz NOT NULL DEFAULT now(), signed_at timestamptz, signed_by text REFERENCES auth_users(id),
 signed_name text, void_reason text, PRIMARY KEY(owner,id),
 FOREIGN KEY(owner,student_id) REFERENCES gym_entries(owner,id),
 CHECK((status='signed')=(signed_at IS NOT NULL AND signed_by IS NOT NULL AND signed_name IS NOT NULL))
);
CREATE TABLE IF NOT EXISTS suite_enrollments (
 owner text NOT NULL, student_id text NOT NULL, lead_id uuid NOT NULL, first_due date NOT NULL, contract_id uuid,
 activated_at timestamptz, created_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(owner,student_id), UNIQUE(owner,lead_id),
 FOREIGN KEY(owner,student_id) REFERENCES gym_entries(owner,id), FOREIGN KEY(owner,lead_id) REFERENCES suite_leads(owner,id),
 FOREIGN KEY(owner,contract_id) REFERENCES suite_contracts(owner,id)
);
CREATE TABLE IF NOT EXISTS suite_followups (
 owner text NOT NULL, id uuid NOT NULL, student_id text NOT NULL, note text NOT NULL,
 followup_day date, actor_id text NOT NULL REFERENCES auth_users(id), created_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(owner,id), FOREIGN KEY(owner,student_id) REFERENCES gym_entries(owner,id)
);
CREATE INDEX IF NOT EXISTS suite_followup_student ON suite_followups(owner,student_id,created_at DESC);
CREATE TABLE IF NOT EXISTS suite_products (
 owner text NOT NULL REFERENCES auth_users(id), id uuid NOT NULL, sku text NOT NULL, name text NOT NULL,
 price_cents integer NOT NULL CHECK(price_cents BETWEEN 1 AND 10000000),
 stock integer NOT NULL DEFAULT 0 CHECK(stock BETWEEN 0 AND 1000000),
 min_stock integer NOT NULL DEFAULT 0 CHECK(min_stock BETWEEN 0 AND 1000000),
 active boolean NOT NULL DEFAULT true, version integer NOT NULL DEFAULT 1,
 PRIMARY KEY(owner,id), UNIQUE(owner,sku)
);
CREATE TABLE IF NOT EXISTS suite_stock (
 owner text NOT NULL, id uuid NOT NULL, product_id uuid NOT NULL, quantity integer NOT NULL CHECK(quantity<>0),
 reason text NOT NULL, actor_id text NOT NULL REFERENCES auth_users(id),
 created_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(owner,id),
 FOREIGN KEY(owner,product_id) REFERENCES suite_products(owner,id)
);
CREATE TABLE IF NOT EXISTS suite_sales (
 owner text NOT NULL, id uuid NOT NULL, product_id uuid NOT NULL, student_id text,
 product_name text NOT NULL, quantity integer NOT NULL CHECK(quantity>0), unit_cents integer NOT NULL CHECK(unit_cents>0),
 total_cents integer NOT NULL CHECK(total_cents=quantity*unit_cents), method text NOT NULL,
 day date NOT NULL, actor_id text NOT NULL REFERENCES auth_users(id), unit_id uuid,
 created_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(owner,id),
 FOREIGN KEY(owner,product_id) REFERENCES suite_products(owner,id),
 FOREIGN KEY(owner,student_id) REFERENCES gym_entries(owner,id), FOREIGN KEY(owner,unit_id) REFERENCES suite_units(owner,id)
);
CREATE TABLE IF NOT EXISTS suite_classes (
 owner text NOT NULL REFERENCES auth_users(id), id uuid NOT NULL, name text NOT NULL,
 day date NOT NULL, start_min integer NOT NULL, end_min integer NOT NULL,
 capacity integer NOT NULL CHECK(capacity BETWEEN 1 AND 200), unit_id uuid, teacher_id text NOT NULL REFERENCES auth_users(id),
 status text NOT NULL DEFAULT 'open' CHECK(status IN ('open','cancelled','done')),
 PRIMARY KEY(owner,id), FOREIGN KEY(owner,unit_id) REFERENCES suite_units(owner,id),
 CHECK(start_min>=0 AND end_min<=1440 AND start_min<end_min)
);
CREATE INDEX IF NOT EXISTS suite_classes_day ON suite_classes(owner,day);
CREATE TABLE IF NOT EXISTS suite_bookings (
 owner text NOT NULL, class_id uuid NOT NULL, student_id text NOT NULL,
 status text NOT NULL CHECK(status IN ('booked','waiting','cancelled','attended','missed')),
 booked_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(owner,class_id,student_id), FOREIGN KEY(owner,class_id) REFERENCES suite_classes(owner,id),
 FOREIGN KEY(owner,student_id) REFERENCES gym_entries(owner,id)
);
CREATE INDEX IF NOT EXISTS suite_bookings_wait ON suite_bookings(owner,class_id,status,booked_at);
CREATE TABLE IF NOT EXISTS suite_audit (
 owner text NOT NULL REFERENCES auth_users(id), id bigint GENERATED ALWAYS AS IDENTITY, actor_id text NOT NULL REFERENCES auth_users(id),
 module text NOT NULL, action text NOT NULL, entity text NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(owner,id)
);
CREATE INDEX IF NOT EXISTS suite_audit_recent ON suite_audit(owner,created_at DESC);
CREATE TABLE IF NOT EXISTS suite_ai_quota (
 owner text NOT NULL REFERENCES auth_users(id), day date NOT NULL, requests integer NOT NULL DEFAULT 0,
 PRIMARY KEY(owner,day)
);
CREATE TABLE IF NOT EXISTS suite_returns (
 owner text NOT NULL, id uuid NOT NULL, sale_id uuid NOT NULL, reason text NOT NULL,
 restock boolean NOT NULL, day date NOT NULL, actor_id text NOT NULL REFERENCES auth_users(id),
 created_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(owner,id), UNIQUE(owner,sale_id),
 FOREIGN KEY(owner,sale_id) REFERENCES suite_sales(owner,id)
);

-- Layout independent of equipment records. Removing a footprint never deletes a machine.
CREATE TABLE IF NOT EXISTS gym_floor_maps (
 owner text PRIMARY KEY REFERENCES auth_users(id),
 plan jsonb NOT NULL,
 version integer NOT NULL CHECK(version>0),
 updated_at timestamptz NOT NULL DEFAULT now(),
 updated_by text NOT NULL REFERENCES auth_users(id)
);


-- Operação dos aparelhos, avisos e autorização de exibição.
CREATE TABLE IF NOT EXISTS studio_service (
 owner text NOT NULL, id uuid NOT NULL, machine text NOT NULL,
 kind text NOT NULL CHECK(kind IN ('preventive','defect')),
 note text NOT NULL, due date NOT NULL, created_at timestamptz NOT NULL DEFAULT now(),
 created_by text NOT NULL REFERENCES auth_users(id), blocked boolean NOT NULL DEFAULT false,
 closed_at timestamptz, closed_by text REFERENCES auth_users(id),
 resolution text, supplier text, cents integer CHECK(cents>=0), photo bytea,
 PRIMARY KEY(owner,id), FOREIGN KEY(owner,machine) REFERENCES gym_entries(owner,id)
);
CREATE UNIQUE INDEX IF NOT EXISTS studio_pending ON studio_service(owner,machine) WHERE closed_at IS NULL;
CREATE INDEX IF NOT EXISTS studio_usage ON equipment_use(owner,started);
CREATE TABLE IF NOT EXISTS studio_interval (
 owner text NOT NULL, machine text NOT NULL, hours integer NOT NULL CHECK(hours BETWEEN 0 AND 50000),
 PRIMARY KEY(owner,machine), FOREIGN KEY(owner,machine) REFERENCES gym_entries(owner,id)
);
CREATE TABLE IF NOT EXISTS studio_screen (
 owner text PRIMARY KEY REFERENCES auth_users(id), digest text UNIQUE, notice text NOT NULL DEFAULT '',
 promo text NOT NULL DEFAULT '', show_map boolean NOT NULL DEFAULT false, version integer NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS studio_consent (
 owner text NOT NULL, student_id text NOT NULL, user_id text NOT NULL REFERENCES auth_users(id),
 alias text NOT NULL, enabled boolean NOT NULL, updated_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(owner,student_id), FOREIGN KEY(owner,student_id) REFERENCES gym_entries(owner,id)
);

-- Tribo Live. Uma regulagem por aluno/aparelho. Pedidos temporários ligados ao uso original.
CREATE TABLE IF NOT EXISTS live_fit (
 owner text NOT NULL, student text NOT NULL, machine text NOT NULL,
 seat text NOT NULL, backrest text NOT NULL, height text NOT NULL,
 PRIMARY KEY(owner,student,machine),
 FOREIGN KEY(owner,student) REFERENCES gym_entries(owner,id) ON DELETE CASCADE,
 FOREIGN KEY(owner,machine) REFERENCES gym_entries(owner,id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS live_request (
 owner text NOT NULL, id uuid NOT NULL, student text NOT NULL, machine text NOT NULL,
 usage_id text NOT NULL, kind text NOT NULL CHECK(kind IN ('help','watch','share')),
 state text NOT NULL DEFAULT 'pending' CHECK(state IN ('pending','taken','accepted','declined','done')),
 actor text, created timestamptz NOT NULL DEFAULT now(), expires timestamptz NOT NULL,
 PRIMARY KEY(owner,id), UNIQUE(owner,student,machine),
 FOREIGN KEY(owner,student) REFERENCES gym_entries(owner,id) ON DELETE CASCADE,
 FOREIGN KEY(owner,machine) REFERENCES gym_entries(owner,id) ON DELETE CASCADE,
 FOREIGN KEY(owner,usage_id) REFERENCES equipment_use(owner,id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS live_by_usage ON live_request(owner,usage_id);
CREATE INDEX IF NOT EXISTS live_by_time ON live_request(owner,expires);

-- Jornada do aluno e observações internas. Não entram nas fichas públicas.
CREATE TABLE IF NOT EXISTS journey_events (
 owner text NOT NULL, student_id text NOT NULL, id uuid NOT NULL,
 kind text NOT NULL CHECK(kind IN ('visit','guided','note')),
 actor_id text NOT NULL REFERENCES auth_users(id),
 body text NOT NULL DEFAULT '' CHECK(char_length(body)<=800),
 created_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(owner,id),
 FOREIGN KEY(owner,student_id) REFERENCES gym_entries(owner,id) ON DELETE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS journey_milestones ON journey_events(owner,student_id,kind) WHERE kind <> 'note';
CREATE INDEX IF NOT EXISTS journey_recent ON journey_events(owner,student_id,created_at DESC);

-- Fila de chamadas do salão. A ocupação continua em equipment_use.
CREATE TABLE IF NOT EXISTS live_line (
  owner text NOT NULL,
  student text NOT NULL,
  machine text NOT NULL,
  ticket bigint GENERATED ALWAYS AS IDENTITY,
  joined_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  expires_at timestamptz NOT NULL DEFAULT (clock_timestamp() + interval '30 minutes'),
  call_at timestamptz,
  PRIMARY KEY(owner,student),
  UNIQUE(owner,ticket),
  FOREIGN KEY(owner,student) REFERENCES gym_entries(owner,id) ON DELETE CASCADE,
  FOREIGN KEY(owner,machine) REFERENCES gym_entries(owner,id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS live_line_order ON live_line(owner,machine,ticket);

ALTER TABLE studio_screen ADD COLUMN IF NOT EXISTS theme text NOT NULL DEFAULT 'dark' CHECK (theme IN ('dark','light','auto'));
ALTER TABLE live_fit ADD COLUMN IF NOT EXISTS positions jsonb NOT NULL DEFAULT '[]'::jsonb;

-- Informações complementares ficam fora da carga geral dos alunos e das TVs.
ALTER TABLE relationship_contacts ADD COLUMN IF NOT EXISTS birth_year smallint CHECK (birth_year BETWEEN 1900 AND 9999);
CREATE TABLE IF NOT EXISTS student_registration (
 owner text NOT NULL, student_id text NOT NULL, code text NOT NULL DEFAULT '',
 details jsonb NOT NULL DEFAULT '{}', version integer NOT NULL DEFAULT 1,
 updated_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(owner,student_id),
 FOREIGN KEY(owner,student_id) REFERENCES gym_entries(owner,id) ON DELETE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS unique_registration_code
 ON student_registration(owner,lower(code)) WHERE code<>'';

-- Matrícula digital. Dados privados ficam fora do diretório compartilhado com os professores.
CREATE TABLE IF NOT EXISTS smart_terms (
 owner text PRIMARY KEY REFERENCES auth_users(id), contract text NOT NULL, privacy text NOT NULL, unit text NOT NULL,
 version integer NOT NULL DEFAULT 1
);
CREATE TABLE IF NOT EXISTS smart_invites (
 token_hash text PRIMARY KEY, owner text NOT NULL REFERENCES auth_users(id), version integer NOT NULL,
 due date NOT NULL, expires_at timestamptz NOT NULL, issuer text NOT NULL REFERENCES auth_users(id)
);
CREATE TABLE IF NOT EXISTS smart_profiles (
 owner text NOT NULL, student_id text NOT NULL, cpf text NOT NULL, rg text NOT NULL, photo text NOT NULL,
 experience text NOT NULL, health jsonb NOT NULL, PRIMARY KEY(owner,student_id),
 FOREIGN KEY(owner,student_id) REFERENCES gym_entries(owner,id) ON DELETE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS smart_cpf ON smart_profiles(owner,cpf) WHERE cpf<>'';
CREATE TABLE IF NOT EXISTS smart_requests (
 owner text NOT NULL REFERENCES auth_users(id), id uuid NOT NULL, student_id text, actor text REFERENCES auth_users(id),
 kind text NOT NULL CHECK(kind IN ('join','update')), state text NOT NULL DEFAULT 'pending' CHECK(state IN ('pending','approved','rejected')),
 data jsonb, base text, email text, password_hash text, offer jsonb, due date, version integer, submitted timestamptz NOT NULL DEFAULT now(),
 reason text, reviewer text REFERENCES auth_users(id), reviewed timestamptz, PRIMARY KEY(owner,id),
 FOREIGN KEY(owner,student_id) REFERENCES gym_entries(owner,id) ON DELETE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS smart_email_pending ON smart_requests(lower(email)) WHERE state='pending' AND kind='join';
CREATE UNIQUE INDEX IF NOT EXISTS smart_cpf_pending ON smart_requests(owner,(data->>'cpf')) WHERE state='pending' AND kind='join';
CREATE UNIQUE INDEX IF NOT EXISTS smart_update_pending ON smart_requests(owner,student_id) WHERE state='pending' AND kind='update';
CREATE INDEX IF NOT EXISTS smart_queue ON smart_requests(owner,state,submitted);
CREATE TABLE IF NOT EXISTS smart_audit (
 owner text NOT NULL, student_id text, event text NOT NULL, actor text NOT NULL, at timestamptz NOT NULL DEFAULT now(),
 request_id uuid, changes jsonb NOT NULL, reason text NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS smart_log ON smart_audit(owner,student_id,at DESC);
CREATE TABLE IF NOT EXISTS catalog_photos (
 owner text NOT NULL REFERENCES auth_users(id), category text NOT NULL CHECK(category IN ('machine','product')),
 item text NOT NULL, revision uuid NOT NULL UNIQUE, image bytea NOT NULL, PRIMARY KEY(owner,category,item)
);

-- Loja 2.0. Saldo dos lotes faz parte do estoque existente, não se soma a ele.
ALTER TABLE suite_products ADD COLUMN IF NOT EXISTS category text NOT NULL DEFAULT 'Geral';
ALTER TABLE suite_products ADD COLUMN IF NOT EXISTS cost integer NOT NULL DEFAULT 0;
ALTER TABLE suite_products ADD COLUMN IF NOT EXISTS promo integer NOT NULL DEFAULT 0;
ALTER TABLE suite_products ADD COLUMN IF NOT EXISTS reward_cost integer NOT NULL DEFAULT 0;
ALTER TABLE suite_products ADD COLUMN IF NOT EXISTS vendor text;
CREATE TABLE IF NOT EXISTS store_rules(
 owner text PRIMARY KEY REFERENCES auth_users(id), rules jsonb NOT NULL, version int NOT NULL DEFAULT 1
);
CREATE TABLE IF NOT EXISTS store_limits(
 owner text NOT NULL, student_id text NOT NULL, credit int NOT NULL CHECK(credit>=0),
 changed_by text NOT NULL REFERENCES auth_users(id), changed_at timestamptz DEFAULT now(),
 PRIMARY KEY(owner,student_id), FOREIGN KEY(owner,student_id) REFERENCES gym_entries(owner,id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS store_favorites(
 owner text NOT NULL, student_id text NOT NULL, product uuid NOT NULL,
 PRIMARY KEY(owner,student_id,product), FOREIGN KEY(owner,student_id) REFERENCES gym_entries(owner,id) ON DELETE CASCADE,
 FOREIGN KEY(owner,product) REFERENCES suite_products(owner,id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS store_lots(
 owner text NOT NULL, product uuid NOT NULL, code text NOT NULL, qty int NOT NULL CHECK(qty>=0), expires date NOT NULL,
 PRIMARY KEY(owner,product,code), FOREIGN KEY(owner,product) REFERENCES suite_products(owner,id)
);
CREATE TABLE IF NOT EXISTS store_shifts(
 owner text NOT NULL, id uuid NOT NULL, actor text NOT NULL REFERENCES auth_users(id),
 opened timestamptz NOT NULL DEFAULT now(), closed timestamptz, opening int NOT NULL, counted int, expected bigint,
 PRIMARY KEY(owner,id)
);
CREATE UNIQUE INDEX IF NOT EXISTS store_open_shift ON store_shifts(owner,actor) WHERE closed IS NULL;
CREATE TABLE IF NOT EXISTS store_orders(
 owner text NOT NULL REFERENCES auth_users(id), id uuid NOT NULL, actor text NOT NULL REFERENCES auth_users(id),
 student_id text, unit_id uuid, channel text NOT NULL CHECK(channel IN ('pix','pickup','counter','tab')),
 stage text NOT NULL CHECK(stage IN ('pending','open','paid','ready','done','cancelled','returned')),
 created_at timestamptz NOT NULL DEFAULT now(), day date NOT NULL, paid date, delivered timestamptz,
 items jsonb NOT NULL, allocations jsonb NOT NULL, total int NOT NULL CHECK(total>=0), discount int NOT NULL, cost bigint NOT NULL,
 spent int NOT NULL, earned int NOT NULL, coupon text, pix text, reason text, tender jsonb, cashier text, payment_group uuid,
 PRIMARY KEY(owner,id), FOREIGN KEY(owner,student_id) REFERENCES gym_entries(owner,id), FOREIGN KEY(owner,unit_id) REFERENCES suite_units(owner,id)
);
CREATE INDEX IF NOT EXISTS store_account ON store_orders(owner,student_id,stage,created_at DESC);
CREATE UNIQUE INDEX IF NOT EXISTS store_birthday ON store_orders(owner,student_id,coupon) WHERE stage NOT IN ('cancelled','returned');
CREATE TABLE IF NOT EXISTS store_tenders(
 owner text NOT NULL, id uuid NOT NULL, payment_group uuid NOT NULL, shift_id uuid NOT NULL, finance_id text NOT NULL,
 method text NOT NULL, amount int NOT NULL CHECK(amount<>0), reference text, day date NOT NULL,
 PRIMARY KEY(owner,id), FOREIGN KEY(owner,shift_id) REFERENCES store_shifts(owner,id), FOREIGN KEY(owner,finance_id) REFERENCES finance_entries(owner,id),
 UNIQUE(owner,reference)
);
CREATE INDEX IF NOT EXISTS store_tender_shift ON store_tenders(owner,shift_id);
CREATE TABLE IF NOT EXISTS store_operations(
 owner text NOT NULL, id uuid NOT NULL, actor text NOT NULL REFERENCES auth_users(id), action text NOT NULL, target text,
 digest text NOT NULL, created_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(owner,id)
);
