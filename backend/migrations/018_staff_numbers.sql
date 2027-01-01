WITH existing_numbers AS (
  SELECT school_id,
         max(substring(staff_no FROM 5)::numeric) AS last_number
    FROM staff
   WHERE staff_no ~* '^STF-[0-9]+$'
   GROUP BY school_id
),
missing_staff AS (
  SELECT staff.id,
         COALESCE(existing_numbers.last_number, 0) +
           row_number() OVER (PARTITION BY staff.school_id ORDER BY staff.created_at, staff.id) AS generated_number
    FROM staff
    LEFT JOIN existing_numbers ON existing_numbers.school_id = staff.school_id
   WHERE staff.staff_no IS NULL OR btrim(staff.staff_no) = ''
)
UPDATE staff
   SET staff_no = 'STF-' ||
     CASE WHEN missing_staff.generated_number < 10000
       THEN lpad(missing_staff.generated_number::text, 4, '0')
       ELSE missing_staff.generated_number::text
     END
  FROM missing_staff
 WHERE staff.id = missing_staff.id;
