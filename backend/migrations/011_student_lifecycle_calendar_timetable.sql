ALTER TABLE students DROP CONSTRAINT IF EXISTS students_status_check;
ALTER TABLE students
  ADD CONSTRAINT students_status_check
  CHECK (status IN ('active', 'transferred', 'withdrawn', 'graduated'));
ALTER TABLE audit_logs ADD COLUMN IF NOT EXISTS details jsonb NOT NULL DEFAULT '{}'::jsonb;

CREATE TABLE student_lifecycle_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
  student_id uuid NOT NULL,
  event_type text NOT NULL CHECK (event_type IN ('admitted', 'class_changed', 'status_changed', 'note')),
  effective_date date NOT NULL DEFAULT CURRENT_DATE,
  from_class_id uuid,
  to_class_id uuid,
  from_status text,
  to_status text,
  details text,
  recorded_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (student_id, school_id) REFERENCES students(id, school_id),
  FOREIGN KEY (recorded_by, school_id) REFERENCES users(id, school_id)
);
CREATE INDEX student_lifecycle_school_student_date_idx
  ON student_lifecycle_events (school_id, student_id, effective_date DESC, created_at DESC);
ALTER TABLE student_lifecycle_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE student_lifecycle_events FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON student_lifecycle_events
  USING (school_id = NULLIF(current_setting('app.school_id', true), '')::uuid)
  WITH CHECK (school_id = NULLIF(current_setting('app.school_id', true), '')::uuid);

INSERT INTO student_lifecycle_events (school_id, student_id, event_type, effective_date, to_class_id, to_status, details)
SELECT school_id, id, 'admitted', created_at::date, class_id, status, 'Student record present when lifecycle tracking was enabled.'
  FROM students;

CREATE TABLE school_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
  title text NOT NULL CHECK (length(trim(title)) BETWEEN 1 AND 160),
  description text,
  event_type text NOT NULL CHECK (event_type IN ('event', 'holiday', 'meeting', 'closure')),
  start_date date NOT NULL,
  end_date date NOT NULL,
  start_time time,
  end_time time,
  class_id uuid,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (end_date >= start_date),
  CHECK (start_time IS NULL OR end_time IS NULL OR end_time > start_time),
  FOREIGN KEY (class_id, school_id) REFERENCES classes(id, school_id),
  FOREIGN KEY (created_by, school_id) REFERENCES users(id, school_id)
);
CREATE INDEX school_events_school_date_idx ON school_events (school_id, start_date, end_date);
ALTER TABLE school_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE school_events FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON school_events
  USING (school_id = NULLIF(current_setting('app.school_id', true), '')::uuid)
  WITH CHECK (school_id = NULLIF(current_setting('app.school_id', true), '')::uuid);

CREATE TABLE class_timetable_entries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
  class_id uuid NOT NULL,
  subject_id uuid,
  staff_id uuid,
  day_of_week smallint NOT NULL CHECK (day_of_week BETWEEN 1 AND 7),
  starts_at time NOT NULL,
  ends_at time NOT NULL CHECK (ends_at > starts_at),
  room text,
  effective_from date,
  effective_until date,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (effective_from IS NULL OR effective_until IS NULL OR effective_until >= effective_from),
  FOREIGN KEY (class_id, school_id) REFERENCES classes(id, school_id),
  FOREIGN KEY (subject_id, school_id) REFERENCES subjects(id, school_id),
  FOREIGN KEY (staff_id, school_id) REFERENCES staff(id, school_id)
);
CREATE INDEX class_timetable_school_class_day_idx
  ON class_timetable_entries (school_id, class_id, day_of_week, starts_at);
ALTER TABLE class_timetable_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE class_timetable_entries FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON class_timetable_entries
  USING (school_id = NULLIF(current_setting('app.school_id', true), '')::uuid)
  WITH CHECK (school_id = NULLIF(current_setting('app.school_id', true), '')::uuid);

CREATE TABLE library_books (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
  title text NOT NULL CHECK (length(trim(title)) BETWEEN 1 AND 200),
  author text NOT NULL CHECK (length(trim(author)) BETWEEN 1 AND 160),
  isbn text,
  publisher text,
  category text,
  published_year smallint CHECK (published_year IS NULL OR published_year BETWEEN 1000 AND 3000),
  shelf_location text,
  total_copies integer NOT NULL DEFAULT 1 CHECK (total_copies > 0),
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (id, school_id)
);
CREATE UNIQUE INDEX library_books_school_isbn_idx
  ON library_books (school_id, lower(isbn)) WHERE isbn IS NOT NULL;
CREATE INDEX library_books_school_title_idx ON library_books (school_id, lower(title));
ALTER TABLE library_books ENABLE ROW LEVEL SECURITY;
ALTER TABLE library_books FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON library_books
  USING (school_id = NULLIF(current_setting('app.school_id', true), '')::uuid)
  WITH CHECK (school_id = NULLIF(current_setting('app.school_id', true), '')::uuid);

CREATE TABLE library_loans (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
  book_id uuid NOT NULL,
  student_id uuid NOT NULL,
  issued_by uuid NOT NULL,
  due_date date NOT NULL,
  returned_at timestamptz,
  returned_by uuid,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (book_id, school_id) REFERENCES library_books(id, school_id),
  FOREIGN KEY (student_id, school_id) REFERENCES students(id, school_id),
  FOREIGN KEY (issued_by, school_id) REFERENCES users(id, school_id),
  FOREIGN KEY (returned_by, school_id) REFERENCES users(id, school_id)
);
CREATE INDEX library_loans_school_due_idx ON library_loans (school_id, due_date) WHERE returned_at IS NULL;
CREATE INDEX library_loans_school_student_idx ON library_loans (school_id, student_id, created_at DESC);
ALTER TABLE library_loans ENABLE ROW LEVEL SECURITY;
ALTER TABLE library_loans FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON library_loans
  USING (school_id = NULLIF(current_setting('app.school_id', true), '')::uuid)
  WITH CHECK (school_id = NULLIF(current_setting('app.school_id', true), '')::uuid);
