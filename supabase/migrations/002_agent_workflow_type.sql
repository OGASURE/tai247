ALTER TABLE agents
ADD COLUMN IF NOT EXISTS workflow_type TEXT DEFAULT 'generic';

UPDATE agents
SET workflow_type = 'cv'
WHERE default_keyword = 'cv' OR 'cv' = ANY(keywords);
