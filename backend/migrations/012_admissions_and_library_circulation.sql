CREATE TABLE admission_applications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
  application_no text NOT NULL,
  first_name text NOT NULL CHECK (length(trim(first_name)) BETWEEN 1 AND 100),
  last_name text NOT NULL CHECK (length(trim(last_name)) BETWEEN 1 AND 100),
  date_of_birth date,
  gender text CHECK (gender IS NULL OR gender IN ('male', 'female', 'other')),
  guardian_name text,
  guardian_phone text,
  guardian_email text,
  desired_class_id uuid,
  status text NOT NULL DEFAULT 'submitted' CHECK (status IN ('submitted', 'under_review', 'accepted', 'waitlisted', 'rejected', 'withdrawn', 'enrolled')),
  review_notes text,
  reviewed_by uuid,
  reviewed_at timestamptz,
  converted_student_id uuid,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (school_id, application_no),
  FOREIGN KEY (desired_class_id, school_id) REFERENCES classes(id, school_id),
  FOREIGN KEY (reviewed_by, school_id) REFERENCES users(id, school_id),
  FOREIGN KEY (created_by, school_id) REFERENCES users(id, school_id),
  FOREIGN KEY (converted_student_id, school_id) REFERENCES students(id, school_id)
);
CREATE INDEX admission_applications_school_status_idx ON admission_applications (school_id, status, created_at DESC);
ALTER TABLE admission_applications ENABLE ROW LEVEL SECURITY;
ALTER TABLE admission_applications FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON admission_applications
  USING (school_id = NULLIF(current_setting('app.school_id', true), '')::uuid)
  WITH CHECK (school_id = NULLIF(current_setting('app.school_id', true), '')::uuid);

CREATE UNIQUE INDEX IF NOT EXISTS admission_applications_id_school_idx
  ON admission_applications (id, school_id);
CREATE UNIQUE INDEX IF NOT EXISTS stored_files_id_school_idx ON stored_files (id, school_id);
CREATE TABLE admission_application_documents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
  application_id uuid NOT NULL,
  file_id uuid NOT NULL,
  document_type text NOT NULL CHECK (length(trim(document_type)) BETWEEN 1 AND 80),
  verified_at timestamptz,
  verified_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (application_id, school_id) REFERENCES admission_applications(id, school_id) ON DELETE CASCADE,
  FOREIGN KEY (file_id, school_id) REFERENCES stored_files(id, school_id),
  FOREIGN KEY (verified_by, school_id) REFERENCES users(id, school_id)
);
CREATE INDEX admission_documents_application_idx ON admission_application_documents (school_id, application_id);
ALTER TABLE admission_application_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE admission_application_documents FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON admission_application_documents
  USING (school_id = NULLIF(current_setting('app.school_id', true), '')::uuid)
  WITH CHECK (school_id = NULLIF(current_setting('app.school_id', true), '')::uuid);
ALTER TABLE announcements ADD COLUMN class_id uuid;
ALTER TABLE announcements ADD CONSTRAINT announcements_class_school_fk
  FOREIGN KEY (class_id, school_id) REFERENCES classes(id, school_id);
CREATE INDEX announcements_school_class_idx ON announcements (school_id, class_id, created_at DESC);

CREATE TABLE library_settings (
  school_id uuid PRIMARY KEY REFERENCES schools(id) ON DELETE CASCADE,
  loan_period_days smallint NOT NULL DEFAULT 14 CHECK (loan_period_days BETWEEN 1 AND 365),
  max_renewals smallint NOT NULL DEFAULT 1 CHECK (max_renewals BETWEEN 0 AND 10),
  daily_fine numeric(12,4) NOT NULL DEFAULT 0 CHECK (daily_fine >= 0),
  max_books_per_student smallint NOT NULL DEFAULT 5 CHECK (max_books_per_student BETWEEN 1 AND 50),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE library_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE library_settings FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON library_settings
  USING (school_id = NULLIF(current_setting('app.school_id', true), '')::uuid)
  WITH CHECK (school_id = NULLIF(current_setting('app.school_id', true), '')::uuid);
INSERT INTO library_settings (school_id) SELECT id FROM schools ON CONFLICT DO NOTHING;
ALTER TABLE library_loans ADD COLUMN renewal_count smallint NOT NULL DEFAULT 0 CHECK (renewal_count >= 0);
ALTER TABLE library_loans ADD COLUMN fine_amount numeric(12,4) NOT NULL DEFAULT 0 CHECK (fine_amount >= 0);
ALTER TABLE library_loans ADD COLUMN fine_paid_amount numeric(12,4) NOT NULL DEFAULT 0 CHECK (fine_paid_amount >= 0 AND fine_paid_amount <= fine_amount);
CREATE TABLE library_reservations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
  book_id uuid NOT NULL,
  student_id uuid NOT NULL,
  requested_by uuid NOT NULL,
  status text NOT NULL DEFAULT 'waiting' CHECK (status IN ('waiting', 'ready', 'fulfilled', 'cancelled')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (book_id, school_id) REFERENCES library_books(id, school_id),
  FOREIGN KEY (student_id, school_id) REFERENCES students(id, school_id),
  FOREIGN KEY (requested_by, school_id) REFERENCES users(id, school_id)
);
CREATE UNIQUE INDEX library_reservation_one_active_idx ON library_reservations (school_id, book_id, student_id) WHERE status IN ('waiting', 'ready');
CREATE INDEX library_reservation_queue_idx ON library_reservations (school_id, book_id, status, created_at);
ALTER TABLE library_reservations ENABLE ROW LEVEL SECURITY;
ALTER TABLE library_reservations FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON library_reservations
  USING (school_id = NULLIF(current_setting('app.school_id', true), '')::uuid)
  WITH CHECK (school_id = NULLIF(current_setting('app.school_id', true), '')::uuid);

CREATE TABLE student_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
  student_id uuid NOT NULL,
  sender_id uuid NOT NULL,
  recipient_id uuid NOT NULL,
  body text NOT NULL CHECK (length(trim(body)) BETWEEN 1 AND 8000),
  read_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (student_id, school_id) REFERENCES students(id, school_id),
  FOREIGN KEY (sender_id, school_id) REFERENCES users(id, school_id),
  FOREIGN KEY (recipient_id, school_id) REFERENCES users(id, school_id)
);
CREATE INDEX student_messages_inbox_idx ON student_messages (school_id, recipient_id, read_at, created_at DESC);
CREATE INDEX student_messages_student_idx ON student_messages (school_id, student_id, created_at DESC);
ALTER TABLE student_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE student_messages FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON student_messages
  USING (school_id = NULLIF(current_setting('app.school_id', true), '')::uuid)
  WITH CHECK (school_id = NULLIF(current_setting('app.school_id', true), '')::uuid);
