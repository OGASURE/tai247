const { createClient } = require('@supabase/supabase-js');
const config = require('../config/env');

const supabase = createClient(config.SUPABASE_URL, config.SUPABASE_SERVICE_ROLE_KEY, {
  auth: { autoRefreshToken: false, persistSession: false }
});

class AgentRegistry {
  constructor() {
    this.cache = new Map();
    this.cacheTTL = 300000;
  }

  clearCache() {
    this.cache.clear();
  }

  async listActiveAgents() {
    const { data, error } = await supabase
      .from('agents')
      .select('*')
      .eq('is_active', true)
      .order('sort_order', { ascending: true });

    if (error) throw error;
    return data || [];
  }

  async listAllAgents() {
    const { data, error } = await supabase
      .from('agents')
      .select('*')
      .order('sort_order', { ascending: true });

    if (error) throw error;
    return data || [];
  }

  async getAgentById(id) {
    if (!id) return null;

    const { data, error } = await supabase
      .from('agents')
      .select('*')
      .eq('id', id)
      .maybeSingle();

    if (error) throw error;
    return data || null;
  }

  async getAgentByKeyword(input) {
    const text = String(input || '').toLowerCase().trim();
    if (!text) return null;

    const agents = await this.listActiveAgents();

    return agents.find(agent => {
      const keywords = Array.isArray(agent.keywords) ? agent.keywords : [];
      return keywords.some(keyword => {
        const k = String(keyword || '').toLowerCase().trim();
        return k && (text === k || text.includes(k));
      });
    }) || null;
  }

  async createAgent(payload) {
    const { data, error } = await supabase
      .from('agents')
      .insert(payload)
      .select()
      .single();

    if (error) throw error;
    this.clearCache();
    return data;
  }

  async updateAgent(id, payload) {
    const { data, error } = await supabase
      .from('agents')
      .update({ ...payload, updated_at: new Date().toISOString() })
      .eq('id', id)
      .select()
      .single();

    if (error) throw error;
    this.clearCache();
    return data;
  }
}

module.exports = new AgentRegistry();
