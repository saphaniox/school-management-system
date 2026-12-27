ALTER TABLE schools
  ADD COLUMN grading_bands jsonb NOT NULL
    DEFAULT '[{"label":"A","min_percent":80},{"label":"B","min_percent":70},{"label":"C","min_percent":60},{"label":"D","min_percent":50},{"label":"F","min_percent":0}]'::jsonb
    CHECK (jsonb_typeof(grading_bands) = 'array');
