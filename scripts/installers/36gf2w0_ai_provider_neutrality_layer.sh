#!/usr/bin/env bash
set -e

echo "== Module 36G-F2-W0 : AI Provider Neutrality Layer =="

mkdir -p src/services/taiCore/aiProviderNeutralityEngine

cat > src/services/taiCore/aiProviderNeutralityEngine/index.js <<'JS'
'use strict';

const providers = new Map();

function normalize(v){
  return String(v || '').trim().toLowerCase();
}

function now(){
  return new Date().toISOString();
}

function registerProvider(input={}){

  if(!input.id)
    throw new Error('provider id required');

  const id = normalize(input.id);

  const provider = {

    id,

    name: input.name || id,

    enabled:
      input.enabled !== false,

    mode:
      input.mode || 'active',

    priority:
      Number(input.priority || 100),

    capabilities:
      [...new Set(input.capabilities || [])],

    models:
      input.models || [],

    routing:
      input.routing || {},

    pricing:
      input.pricing || {},

    limits:
      input.limits || {},

    regions:
      input.regions || [],

    health:{
      status:'healthy',
      latency:0,
      errors:0,
      updatedAt:now()
    },

    metadata:
      input.metadata || {}
  };

  providers.set(id,provider);

  return provider;
}

function removeProvider(id){

  return providers.delete(normalize(id));

}

function enableProvider(id){

  const p=providers.get(normalize(id));

  if(!p) return null;

  p.enabled=true;

  return p;

}

function disableProvider(id){

  const p=providers.get(normalize(id));

  if(!p) return null;

  p.enabled=false;

  return p;

}

function setMode(id,mode){

  const p=providers.get(normalize(id));

  if(!p) return null;

  p.mode=mode;

  return p;

}

function updateHealth(id,input={}){

  const p=providers.get(normalize(id));

  if(!p) return null;

  p.health={
    ...p.health,
    ...input,
    updatedAt:now()
  };

  return p.health;

}

function providersList(){

  return [...providers.values()]
    .sort((a,b)=>a.priority-b.priority);

}

function providersByCapability(capability){

  capability=normalize(capability);

  return providersList()
    .filter(p=>
      p.enabled &&
      p.capabilities.map(normalize).includes(capability)
    );

}

function resolveProvider(input={}){

  const capability=normalize(input.capability);

  const available=providersByCapability(capability);

  if(!available.length){

    return{
      success:false,
      reason:'no_provider_available'
    };

  }

  return{

    success:true,

    provider:available[0]

  };

}

function dashboardConfig(){

  return{

    providerModes:[
      'active',
      'standby',
      'maintenance',
      'disabled'
    ],

    routingStrategies:[
      'priority',
      'round_robin',
      'least_cost',
      'least_latency',
      'highest_quality',
      'weighted',
      'failover',
      'shadow',
      'canary'
    ],

    editableSections:[

      'providers',
      'models',
      'capabilities',
      'routing',
      'pricing',
      'limits',
      'regions',
      'health',
      'feature_flags',
      'credentials',
      'quotas',
      'metadata'

    ]

  };

}

registerProvider({

  id:'groq',

  capabilities:[
    'chat',
    'intent',
    'reasoning'
  ],

  priority:100

});

registerProvider({

  id:'gemini',

  capabilities:[
    'vision',
    'ocr',
    'audio'
  ],

  priority:110

});

registerProvider({

  id:'deepseek',

  capabilities:[
    'reasoning',
    'coding'
  ],

  priority:120

});

registerProvider({

  id:'openrouter',

  capabilities:[
    'router',
    'fallback'
  ],

  priority:130

});

registerProvider({

  id:'cerebras',

  capabilities:[
    'fast_inference'
  ],

  priority:140

});

module.exports={

  engine:'aiProviderNeutralityEngine',

  version:'1.0.0',

  initialized:true,

  registerProvider,

  removeProvider,

  enableProvider,

  disableProvider,

  setMode,

  updateHealth,

  providersList,

  providersByCapability,

  resolveProvider,

  dashboardConfig

};
JS

python3 <<'PY'
from pathlib import Path

p=Path("src/services/taiCore/index.js")

s=p.read_text()

if "aiProviders:" not in s:

    s=s.replace(
        "  secretAiDecision: require('./secretAiDecisionEngine')",
        "  secretAiDecision: require('./secretAiDecisionEngine'),\n  aiProviders: require('./aiProviderNeutralityEngine')"
    )

p.write_text(s)
PY

node -c src/services/taiCore/aiProviderNeutralityEngine/index.js
node -c src/services/taiCore/index.js

echo "Module 36G-F2-W0 installed successfully."
