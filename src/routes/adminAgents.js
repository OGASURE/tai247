const express = require('express');
const { z } = require('zod');
const config = require('../config/env');
const agentRegistry = require('../services/agentRegistry');

const router = express.Router();

function requireAdmin(req, res, next) {
  const key = req.headers['x-admin-key'];

  if (!config.ADMIN_API_KEY) {
    return res.status(503).json({ error: 'ADMIN_API_KEY is not configured' });
  }

  if (key !== config.ADMIN_API_KEY) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  next();
}

function normalizeKeywords(value) {
  if (Array.isArray(value)) return value.map(v => String(v).trim().toLowerCase()).filter(Boolean);
  return String(value || '')
    .split(',')
    .map(v => v.trim().toLowerCase())
    .filter(Boolean);
}

const AgentSchema = z.object({
  name: z.string().min(2).max(50),
  display_name: z.string().min(2).max(100),
  description: z.string().optional().nullable(),
  keywords: z.union([z.array(z.string()), z.string()]).transform(normalizeKeywords),
  default_keyword: z.string().optional().nullable(),
  system_prompt: z.string().min(10),
  welcome_message: z.string().min(5),
  llm_provider: z.string().default('deepseek'),
  llm_model: z.string().default('deepseek-chat-v3.2'),
  temperature: z.coerce.number().min(0).max(2).default(0.7),
  max_tokens: z.coerce.number().int().min(100).max(8000).default(2000),
  workflow_type: z.string().default('generic'),
  is_active: z.boolean().default(true),
  sort_order: z.coerce.number().int().default(999)
});

const AgentUpdateSchema = AgentSchema.partial();

router.get('/agents', requireAdmin, async (req, res) => {
  try {
    const agents = await agentRegistry.listAllAgents();
    res.json({ success: true, agents });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

router.post('/agents', requireAdmin, async (req, res) => {
  try {
    const payload = AgentSchema.parse(req.body);
    const agent = await agentRegistry.createAgent(payload);
    res.status(201).json({ success: true, agent });
  } catch (error) {
    res.status(400).json({ success: false, error: error.message });
  }
});

router.put('/agents/:id', requireAdmin, async (req, res) => {
  try {
    const payload = AgentUpdateSchema.parse(req.body);
    const agent = await agentRegistry.updateAgent(req.params.id, payload);
    res.json({ success: true, agent });
  } catch (error) {
    res.status(400).json({ success: false, error: error.message });
  }
});

router.post('/agents/:id/toggle', requireAdmin, async (req, res) => {
  try {
    const existing = await agentRegistry.getAgentById(req.params.id);
    if (!existing) return res.status(404).json({ success: false, error: 'Agent not found' });

    const agent = await agentRegistry.updateAgent(req.params.id, {
      is_active: !existing.is_active
    });

    res.json({ success: true, agent });
  } catch (error) {
    res.status(400).json({ success: false, error: error.message });
  }
});

module.exports = router;
