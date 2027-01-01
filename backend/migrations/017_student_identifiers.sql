ALTER TABLE schools
  ADD COLUMN student_id_prefix text,
  ADD COLUMN student_id_next bigint NOT NULL DEFAULT 1 CHECK (student_id_next > 0);

UPDATE schools AS school
   SET student_id_prefix = COALESCE(
     NULLIF((
       SELECT upper(string_agg(left(regexp_replace(words.word, '^[^[:alnum:]]+', ''), 1), '' ORDER BY words.ordinality))
         FROM regexp_split_to_table(school.name, '[[:space:]]+') WITH ORDINALITY AS words(word, ordinality)
        WHERE regexp_replace(words.word, '^[^[:alnum:]]+', '') <> ''
     ), ''),
     'S'
   );

WITH existing_ids AS (
  SELECT student.school_id,
         max(substring(student.admission_no FROM length(school.student_id_prefix) + 1)::bigint) AS last_number
    FROM students AS student
    JOIN schools AS school ON school.id = student.school_id
   WHERE student.admission_no IS NOT NULL
     AND upper(left(student.admission_no, length(school.student_id_prefix))) = school.student_id_prefix
     AND substring(student.admission_no FROM length(school.student_id_prefix) + 1) ~ '^[0-9]{1,18}$'
   GROUP BY student.school_id
)
UPDATE schools AS school
   SET student_id_next = COALESCE(existing_ids.last_number, 0) + 1
  FROM existing_ids
 WHERE school.id = existing_ids.school_id;

WITH missing_ids AS (
  SELECT student.id,
         school.student_id_prefix,
         school.student_id_next + row_number() OVER (PARTITION BY student.school_id ORDER BY student.created_at, student.id) - 1 AS next_value
    FROM students AS student
    JOIN schools AS school ON school.id = student.school_id
   WHERE student.admission_no IS NULL
)
UPDATE students AS student
   SET admission_no = missing_ids.student_id_prefix ||
     CASE WHEN missing_ids.next_value < 10000
       THEN lpad(missing_ids.next_value::text, 4, '0')
       ELSE missing_ids.next_value::text
     END
  FROM missing_ids
 WHERE student.id = missing_ids.id;

UPDATE schools AS school
   SET student_id_next = COALESCE((
     SELECT max(substring(student.admission_no FROM length(school.student_id_prefix) + 1)::bigint) + 1
       FROM students AS student
      WHERE student.school_id = school.id
        AND upper(left(student.admission_no, length(school.student_id_prefix))) = school.student_id_prefix
        AND substring(student.admission_no FROM length(school.student_id_prefix) + 1) ~ '^[0-9]{1,18}$'
   ), 1);

ALTER TABLE students ALTER COLUMN admission_no SET NOT NULL;
