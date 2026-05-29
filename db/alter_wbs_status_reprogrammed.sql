ALTER TABLE wbs_items
MODIFY status ENUM(
  'not_started',
  'in_progress',
  'in_review',
  'observed',
  'completed',
  'delayed',
  'reprogrammed',
  'cancelled'
) NOT NULL DEFAULT 'not_started';
