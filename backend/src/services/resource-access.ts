const assignedClassIds = `SELECT assigned_class.id FROM classes assigned_class
  JOIN staff assigned_staff ON assigned_staff.id = assigned_class.class_teacher_id
    AND assigned_staff.school_id = assigned_class.school_id
  WHERE assigned_class.school_id = $1 AND assigned_staff.user_id = $2`;

export function teacherResourceScope(table: string) {
  const scopes: Record<string, string> = {
    students: `class_id IN (${assignedClassIds})`,
    classes: `id IN (${assignedClassIds})`,
    attendance: `class_id IN (${assignedClassIds})`,
    exams: `(class_id IS NULL OR class_id IN (${assignedClassIds}))`,
    'school_events': `(class_id IS NULL OR class_id IN (${assignedClassIds}))`,
    'class_timetable_entries': `class_id IN (${assignedClassIds})`,
    marks: `student_id IN (SELECT assigned_student.id FROM students assigned_student
      WHERE assigned_student.school_id = $1 AND assigned_student.class_id IN (${assignedClassIds}))
      AND exam_id IN (SELECT assigned_exam.id FROM exams assigned_exam
        WHERE assigned_exam.school_id = $1 AND (assigned_exam.class_id IS NULL
          OR assigned_exam.class_id IN (${assignedClassIds})))`,
  };
  return scopes[table];
}
