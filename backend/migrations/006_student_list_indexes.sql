CREATE INDEX students_school_created_id_idx
  ON students (school_id, created_at DESC, id ASC);

CREATE INDEX students_school_class_status_name_idx
  ON students (school_id, class_id, status, first_name, id);
