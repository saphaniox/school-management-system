CREATE TABLE schools (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL CHECK (length(trim(name)) BETWEEN 1 AND 160),
  short_name text,
  country text NOT NULL DEFAULT 'Uganda',
  currency char(3) NOT NULL DEFAULT 'UGX',
  grading_scale text NOT NULL DEFAULT 'letter',
  motto text,
  address text,
  phone text,
  email text,
  logo_url text,
  plan text NOT NULL DEFAULT 'trial' CHECK (plan IN ('trial','basic','pro')),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','suspended')),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (id)
);

CREATE TABLE users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
  email text NOT NULL,
  password_hash text NOT NULL,
  full_name text NOT NULL,
  phone text,
  role text NOT NULL DEFAULT 'school_admin'
    CHECK (role IN ('school_owner','school_admin','headteacher','bursar','teacher','parent','student')),
  disabled_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (id, school_id)
);
CREATE UNIQUE INDEX users_email_unique ON users (lower(email));
CREATE INDEX users_school_idx ON users (school_id);

CREATE TABLE sessions (
  token_hash char(64) PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX sessions_expiry_idx ON sessions (expires_at);

CREATE TABLE staff (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
  user_id uuid,
  full_name text NOT NULL,
  staff_no text,
  department text,
  role_title text,
  phone text,
  email text,
  is_teaching boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (id, school_id),
  FOREIGN KEY (user_id, school_id) REFERENCES users(id, school_id)
);
CREATE INDEX staff_school_name_idx ON staff (school_id, full_name);

CREATE TABLE classes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
  name text NOT NULL,
  level text,
  stream text,
  capacity integer NOT NULL DEFAULT 40 CHECK (capacity > 0),
  class_teacher_id uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (id, school_id),
  FOREIGN KEY (class_teacher_id, school_id) REFERENCES staff(id, school_id)
);
CREATE INDEX classes_school_name_idx ON classes (school_id, name);

CREATE TABLE students (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
  admission_no text,
  first_name text NOT NULL,
  last_name text NOT NULL,
  gender text CHECK (gender IN ('male','female','other')),
  date_of_birth date,
  class_id uuid,
  guardian_name text,
  guardian_phone text,
  guardian_email text,
  address text,
  photo_url text,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','transferred','withdrawn')),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (id, school_id),
  FOREIGN KEY (class_id, school_id) REFERENCES classes(id, school_id)
);
CREATE UNIQUE INDEX students_admission_per_school_idx ON students (school_id, lower(admission_no)) WHERE admission_no IS NOT NULL;
CREATE INDEX students_school_name_idx ON students (school_id, first_name, last_name);
CREATE INDEX students_school_class_idx ON students (school_id, class_id);

CREATE TABLE academic_terms (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
  name text NOT NULL,
  start_date date,
  end_date date,
  is_current boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (id, school_id),
  CHECK (start_date IS NULL OR end_date IS NULL OR end_date >= start_date)
);
CREATE UNIQUE INDEX one_current_term_per_school ON academic_terms (school_id) WHERE is_current;

CREATE TABLE subjects (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
  name text NOT NULL,
  code text,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (id, school_id)
);

CREATE TABLE attendance (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
  student_id uuid NOT NULL,
  class_id uuid,
  date date NOT NULL DEFAULT CURRENT_DATE,
  status text NOT NULL DEFAULT 'present' CHECK (status IN ('present','absent','late','excused')),
  recorded_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (student_id, date),
  FOREIGN KEY (student_id, school_id) REFERENCES students(id, school_id) ON DELETE CASCADE,
  FOREIGN KEY (class_id, school_id) REFERENCES classes(id, school_id),
  FOREIGN KEY (recorded_by, school_id) REFERENCES users(id, school_id)
);
CREATE INDEX attendance_school_date_class_idx ON attendance (school_id, date, class_id);

CREATE TABLE exams (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
  name text NOT NULL,
  term_id uuid,
  class_id uuid,
  subject_id uuid,
  max_marks numeric(6,2) NOT NULL DEFAULT 100 CHECK (max_marks > 0),
  exam_date date,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (id, school_id),
  FOREIGN KEY (term_id, school_id) REFERENCES academic_terms(id, school_id),
  FOREIGN KEY (class_id, school_id) REFERENCES classes(id, school_id),
  FOREIGN KEY (subject_id, school_id) REFERENCES subjects(id, school_id)
);
CREATE INDEX exams_school_created_idx ON exams (school_id, created_at DESC);

CREATE TABLE marks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
  exam_id uuid NOT NULL,
  student_id uuid NOT NULL,
  score numeric(6,2) CHECK (score IS NULL OR score >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (exam_id, student_id),
  FOREIGN KEY (exam_id, school_id) REFERENCES exams(id, school_id) ON DELETE CASCADE,
  FOREIGN KEY (student_id, school_id) REFERENCES students(id, school_id) ON DELETE CASCADE
);

CREATE TABLE fee_structures (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
  class_id uuid,
  term_id uuid,
  title text NOT NULL,
  amount numeric(14,4) NOT NULL DEFAULT 0 CHECK (amount >= 0),
  category text NOT NULL DEFAULT 'tuition',
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (class_id, school_id) REFERENCES classes(id, school_id),
  FOREIGN KEY (term_id, school_id) REFERENCES academic_terms(id, school_id)
);

CREATE TABLE invoices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
  student_id uuid NOT NULL,
  term_id uuid,
  total_amount numeric(14,4) NOT NULL DEFAULT 0 CHECK (total_amount >= 0),
  paid_amount numeric(14,4) NOT NULL DEFAULT 0 CHECK (paid_amount >= 0 AND paid_amount <= total_amount),
  status text NOT NULL DEFAULT 'unpaid' CHECK (status IN ('unpaid','partial','paid')),
  category text NOT NULL DEFAULT 'tuition',
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (id, school_id),
  FOREIGN KEY (student_id, school_id) REFERENCES students(id, school_id) ON DELETE CASCADE,
  FOREIGN KEY (term_id, school_id) REFERENCES academic_terms(id, school_id)
);
CREATE INDEX invoices_school_created_idx ON invoices (school_id, created_at DESC);

CREATE TABLE payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
  invoice_id uuid,
  student_id uuid NOT NULL,
  amount numeric(14,4) NOT NULL CHECK (amount > 0),
  method text NOT NULL DEFAULT 'cash' CHECK (method IN ('cash','bank','mobile_money','card')),
  reference text,
  recorded_by uuid,
  paid_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (invoice_id, school_id) REFERENCES invoices(id, school_id) ON DELETE CASCADE,
  FOREIGN KEY (student_id, school_id) REFERENCES students(id, school_id) ON DELETE CASCADE,
  FOREIGN KEY (recorded_by, school_id) REFERENCES users(id, school_id)
);
CREATE INDEX payments_school_paid_idx ON payments (school_id, paid_at DESC);

CREATE TABLE announcements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
  title text NOT NULL,
  body text NOT NULL,
  pinned boolean NOT NULL DEFAULT false,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (created_by, school_id) REFERENCES users(id, school_id)
);
CREATE INDEX announcements_school_date_idx ON announcements (school_id, pinned DESC, created_at DESC);

CREATE TABLE audit_logs (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  school_id uuid NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
  actor_id uuid REFERENCES users(id) ON DELETE SET NULL,
  action text NOT NULL,
  entity text NOT NULL,
  entity_id text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX audit_logs_school_date_idx ON audit_logs (school_id, created_at DESC);

CREATE TABLE stored_files (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
  uploaded_by uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  storage_key text NOT NULL UNIQUE,
  original_name text NOT NULL,
  mime_type text NOT NULL,
  size_bytes integer NOT NULL CHECK (size_bytes > 0),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX stored_files_school_idx ON stored_files (school_id, created_at DESC);
