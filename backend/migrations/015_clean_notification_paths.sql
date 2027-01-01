ALTER TABLE user_notifications
  DROP CONSTRAINT IF EXISTS user_notifications_href_check;

UPDATE user_notifications
   SET href = replace(href, '/#', '')
 WHERE href LIKE '/#/%';

ALTER TABLE user_notifications
  ALTER COLUMN href SET DEFAULT '/notifications';

ALTER TABLE user_notifications
  ADD CONSTRAINT user_notifications_href_check
  CHECK (href LIKE '/%' AND href NOT LIKE '//%' AND position('#' IN href) = 0);
