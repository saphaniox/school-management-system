CREATE TABLE support_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL,
  school_code text NOT NULL,
  requester_id uuid NOT NULL,
  requester_name text NOT NULL,
  requester_email text NOT NULL,
  subject text NOT NULL CHECK (length(trim(subject)) BETWEEN 4 AND 160),
  category text NOT NULL CHECK (category IN ('account', 'data', 'billing', 'technical', 'other')),
  message text NOT NULL CHECK (length(trim(message)) BETWEEN 10 AND 8000),
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'in_progress', 'waiting_on_school', 'resolved')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  resolved_at timestamptz
);
CREATE INDEX support_requests_school_status_date_idx
  ON support_requests (school_id, status, created_at DESC);
CREATE INDEX support_requests_queue_date_idx
  ON support_requests (status, updated_at DESC);

CREATE TABLE support_request_replies (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  request_id uuid NOT NULL REFERENCES support_requests(id) ON DELETE CASCADE,
  author_id uuid NOT NULL,
  author_name text NOT NULL,
  author_role text NOT NULL CHECK (author_role IN ('school_user', 'platform_admin')),
  message text NOT NULL CHECK (length(trim(message)) BETWEEN 1 AND 8000),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX support_request_replies_request_date_idx
  ON support_request_replies (request_id, created_at);
