DO $$
DECLARE
  table_name text;
BEGIN
  FOREACH table_name IN ARRAY ARRAY[
    'users',
    'staff',
    'classes',
    'students',
    'academic_terms',
    'subjects',
    'attendance',
    'exams',
    'marks',
    'fee_structures',
    'invoices',
    'payments',
    'announcements',
    'audit_logs',
    'stored_files',
    'staff_invitations'
  ]
  LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', table_name);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', table_name);
    EXECUTE format(
      'CREATE POLICY tenant_isolation ON %I USING (school_id = NULLIF(current_setting(''app.school_id'', true), '''')::uuid) WITH CHECK (school_id = NULLIF(current_setting(''app.school_id'', true), '''')::uuid)',
      table_name
    );
  END LOOP;

  ALTER TABLE sessions ENABLE ROW LEVEL SECURITY;
  ALTER TABLE sessions FORCE ROW LEVEL SECURITY;
  CREATE POLICY tenant_isolation ON sessions
    USING (
      EXISTS (
        SELECT 1
        FROM users
        WHERE users.id = sessions.user_id
          AND users.school_id = NULLIF(current_setting('app.school_id', true), '')::uuid
      )
    )
    WITH CHECK (
      EXISTS (
        SELECT 1
        FROM users
        WHERE users.id = sessions.user_id
          AND users.school_id = NULLIF(current_setting('app.school_id', true), '')::uuid
      )
    );

  ALTER TABLE schools ENABLE ROW LEVEL SECURITY;
  ALTER TABLE schools FORCE ROW LEVEL SECURITY;
  CREATE POLICY tenant_isolation ON schools
    USING (id = NULLIF(current_setting('app.school_id', true), '')::uuid)
    WITH CHECK (id = NULLIF(current_setting('app.school_id', true), '')::uuid);
END
$$;
