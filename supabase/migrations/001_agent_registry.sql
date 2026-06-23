CREATE TABLE IF NOT EXISTS agents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL UNIQUE,
  display_name TEXT NOT NULL,
  description TEXT,
  keywords TEXT[] NOT NULL DEFAULT '{}',
  default_keyword TEXT,
  system_prompt TEXT NOT NULL,
  welcome_message TEXT,
  llm_provider TEXT DEFAULT 'deepseek',
  llm_model TEXT DEFAULT 'deepseek-chat-v3.2',
  temperature FLOAT DEFAULT 0.7,
  max_tokens INTEGER DEFAULT 2000,
  is_active BOOLEAN DEFAULT true,
  sort_order INTEGER DEFAULT 999,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_agents_active ON agents(is_active);
CREATE INDEX IF NOT EXISTS idx_agents_keywords ON agents USING GIN(keywords);

INSERT INTO agents (
  name, display_name, description, keywords, default_keyword,
  system_prompt, welcome_message, llm_provider, llm_model, is_active, sort_order
)
VALUES (
  'Aisha',
  'CV Expert',
  'Professional CV consultant',
  ARRAY['cv','resume','make cv','create cv','edit cv','build cv'],
  'cv',
  'You are Aisha, a friendly CV consultant helping Nigerians build professional CVs.',
  '👋 Hi! I am Aisha, your CV consultant.

Send me anything about yourself:
• Work experience
• Education
• Skills
• Business

Type DONE when ready.',
  'deepseek',
  'deepseek-chat-v3.2',
  true,
  1
)
ON CONFLICT (name) DO UPDATE SET
  display_name = EXCLUDED.display_name,
  keywords = EXCLUDED.keywords,
  welcome_message = EXCLUDED.welcome_message,
  updated_at = NOW();
