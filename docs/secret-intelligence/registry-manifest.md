# Secret Intelligence Registry Manifest

Generated: 2026-07-05T13:24:47.492Z
Version: 1.0.0
Valid: true
Modules: 17

## Modules

### W0 — w0-ai-provider-neutrality

- Export: `aiProviders`
- Engine: `aiProviderNeutralityEngine`
- Installer: `36gf2w0_ai_provider_neutrality_layer.sh`
- Tag: `tai-ai-provider-neutrality-v1`
- Category: `provider`
- Dependencies: none
- Exports: 13

### W0 — w0-copilot-kernel

- Export: `copilotKernel`
- Engine: `copilotKernelEngine`
- Installer: `36gf2w0_copilot_kernel.sh`
- Tag: `tai-copilot-kernel-v1`
- Category: `kernel`
- Dependencies: `aiProviders`
- Exports: 24

### W1 — w1-secret-copilot

- Export: `secretCopilot`
- Engine: `secretIntelligenceCopilotEngine`
- Installer: `36gf2w1_secret_intelligence_copilot_engine.sh`
- Tag: `tai-secret-intelligence-copilot-v1`
- Category: `copilot`
- Dependencies: `copilotKernel`, `aiProviders`
- Exports: 15

### W2 — w2-memory

- Export: `secretMemory`
- Engine: `secretIntelligenceMemoryEngine`
- Installer: `36gf2w2_secret_intelligence_memory_learning_engine.sh`
- Tag: `tai-secret-intelligence-memory-v1`
- Category: `memory`
- Dependencies: `secretCopilot`
- Exports: 14

### W3 — w3-reasoning

- Export: `secretReasoning`
- Engine: `secretIntelligenceReasoningEngine`
- Installer: `36gf2w3_secret_intelligence_reasoning_strategy_engine.sh`
- Tag: `tai-secret-intelligence-reasoning-v1`
- Category: `reasoning`
- Dependencies: `secretMemory`, `secretCopilot`, `aiProviders`
- Exports: 16

### W4 — w4-policy

- Export: `secretPolicy`
- Engine: `secretIntelligencePolicyEngine`
- Installer: `36gf2w4_secret_intelligence_policy_constraint_engine.sh`
- Tag: `tai-secret-intelligence-policy-v1`
- Category: `policy`
- Dependencies: `secretReasoning`
- Exports: 21

### W5 — w5-prediction

- Export: `secretPrediction`
- Engine: `secretIntelligencePredictionEngine`
- Installer: `36gf2w5_secret_intelligence_prediction_forecast_engine.sh`
- Tag: `tai-secret-intelligence-prediction-v1`
- Category: `prediction`
- Dependencies: `secretPolicy`, `secretMemory`
- Exports: 19

### W6 — w6-optimization

- Export: `secretOptimization`
- Engine: `secretIntelligenceOptimizationEngine`
- Installer: `36gf2w6_secret_intelligence_optimization_engine.sh`
- Tag: `tai-secret-intelligence-optimization-v1`
- Category: `optimization`
- Dependencies: `secretPrediction`, `secretPolicy`
- Exports: 16

### W7 — w7-planning

- Export: `secretPlanning`
- Engine: `secretIntelligencePlanningEngine`
- Installer: `36gf2w7_secret_intelligence_planning_execution_engine.sh`
- Tag: `tai-secret-intelligence-planning-v1`
- Category: `planning`
- Dependencies: `secretOptimization`, `secretPolicy`
- Exports: 17

### W8 — w8-autonomous

- Export: `secretAutonomous`
- Engine: `secretIntelligenceAutonomousEngine`
- Installer: `36gf2w8_secret_intelligence_autonomous_orchestration_engine.sh`
- Tag: `tai-secret-intelligence-autonomous-v1`
- Category: `autonomous`
- Dependencies: `secretPlanning`
- Exports: 13

### W9 — w9-monitoring

- Export: `secretMonitoring`
- Engine: `secretIntelligenceMonitoringEngine`
- Installer: `36gf2w9_secret_intelligence_monitoring_event_engine.sh`
- Tag: `tai-secret-intelligence-monitoring-v1`
- Category: `monitoring`
- Dependencies: `secretAutonomous`
- Exports: 19

### W10 — w10-scheduler

- Export: `secretScheduler`
- Engine: `secretIntelligenceSchedulerEngine`
- Installer: `36gf2w10_secret_intelligence_scheduler_continuous_ops_engine.sh`
- Tag: `tai-secret-intelligence-scheduler-v1`
- Category: `scheduler`
- Dependencies: `secretMonitoring`
- Exports: 21

### W11 — w11-executive-command

- Export: `secretExecutive`
- Engine: `secretIntelligenceExecutiveCommandEngine`
- Installer: `36gf2w11_secret_intelligence_executive_command_center_engine.sh`
- Tag: `tai-secret-intelligence-executive-command-v1`
- Category: `executive`
- Dependencies: `secretScheduler`, `secretMonitoring`
- Exports: 16

### W12 — w12-delivery-router

- Export: `secretDelivery`
- Engine: `secretIntelligenceDeliveryRouterEngine`
- Installer: `36gf2w12_secret_intelligence_delivery_router_engine.sh`
- Tag: `tai-secret-intelligence-delivery-router-v1`
- Category: `delivery`
- Dependencies: `secretExecutive`
- Exports: 19

### W13 — w13-channel-adapter

- Export: `secretChannels`
- Engine: `secretIntelligenceChannelAdapterEngine`
- Installer: `36gf2w13_secret_intelligence_channel_adapter_engine.sh`
- Tag: `tai-secret-intelligence-channel-adapter-v1`
- Category: `channel`
- Dependencies: `secretDelivery`
- Exports: 13

### W14 — w14-action-orchestration

- Export: `secretActions`
- Engine: `secretIntelligenceActionOrchestrationEngine`
- Installer: `36gf2w14_secret_intelligence_action_orchestration_engine.sh`
- Tag: `tai-secret-intelligence-action-orchestration-v1`
- Category: `action`
- Dependencies: `secretWorkflow`, `secretChannels`, `secretDelivery`
- Exports: 18

### W15 — w15-workflow-orchestrator

- Export: `secretWorkflow`
- Engine: `secretIntelligenceWorkflowOrchestratorEngine`
- Installer: `36gf2w15_secret_intelligence_workflow_orchestrator_engine.sh`
- Tag: `tai-secret-intelligence-workflow-orchestrator-v1`
- Category: `workflow`
- Dependencies: `secretActions`, `secretExecutive`, `secretPrediction`, `secretOptimization`, `secretPlanning`
- Exports: 14
