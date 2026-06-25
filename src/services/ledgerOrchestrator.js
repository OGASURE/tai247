const ledgerSearchService = require('./ledgerSearchService');
const ledgerActionExecutor = require('./ledgerActionExecutor');
const ledgerReviewer = require('./ledgerReviewer');

function buildSearchCriteria(plan = {}) {
  const search = plan.search || {};
  const update = plan.update || plan.updates || {};

  return {
    ref: plan.target_ref || search.ref || null,
    item: plan.target_item || search.item || null,
    type: search.type || null,
    quantity: search.quantity ?? null,
    unit_price: search.unit_price ?? null,
    total: search.total ?? null,
    date_hint: search.date_hint ?? null,
    query: search.query || plan.original_message || plan.userMessage || plan.message || '',
    original_message: plan.original_message || plan.userMessage || plan.message || '',
    update
  };
}

function normalizePlan(rawPlan = {}) {
  const plan = rawPlan && typeof rawPlan === 'object' ? { ...rawPlan } : {};

  if (!plan.intent) {
    return {
      success: false,
      status: 'planner_failed',
      message: 'Planner did not return an intent.'
    };
  }

  if (!plan.update && plan.updates) plan.update = plan.updates;
  if (!plan.updates && plan.update) plan.updates = plan.update;

  plan.search = buildSearchCriteria(plan);

  return plan;
}

function isStrongTopMatch(candidates = [], intent = '') {
  const first = candidates[0];
  const second = candidates[1];
  if (!first) return false;

  const thresholds = {
    ledger_delete: { minScore: 130, gap: 50 },
    ledger_edit: { minScore: 85, gap: 25 },
    ledger_report: { minScore: 30, gap: 10 },
    ledger_receipt: { minScore: 100, gap: 35 }
  };

  const t = thresholds[intent] || { minScore: 80, gap: 25 };

  if ((first.score || 0) < t.minScore) return false;
  if (!second) return true;

  return (first.score || 0) >= ((second.score || 0) + t.gap);
}

async function executePlan(user, rawPlan = {}) {
  const plan = normalizePlan(rawPlan);

  const needsSearch = [
    'ledger_edit',
    'ledger_delete',
    'ledger_search',
    'ledger_group',
    'ledger_report',
    'ledger_receipt'
  ].includes(plan.intent);

  const searchResult = needsSearch
    ? await ledgerSearchService.findCandidates(user.id, plan.search)
    : null;

  let executionResult;

  switch (plan.intent) {
    case 'ledger_create':
      executionResult = await ledgerActionExecutor.createEntry(user, plan);
      break;

    case 'ledger_edit':
      executionResult = await ledgerActionExecutor.editEntry(user, {
        ...plan,
        searchResult,
        auto_pick: Array.isArray(searchResult) && isStrongTopMatch(searchResult, plan.intent)
      });
      break;

    case 'ledger_delete':
      executionResult = await ledgerActionExecutor.deleteEntry(user, {
        ...plan,
        searchResult,
        auto_pick: plan.confirmed === true && Array.isArray(searchResult) && isStrongTopMatch(searchResult, plan.intent)
      });
      break;

    case 'ledger_undo':
      executionResult = await ledgerActionExecutor.undoAction(user, plan);
      break;

    case 'ledger_redo':
      executionResult = await ledgerActionExecutor.redoAction(user, plan);
      break;

    case 'ledger_report':
      executionResult = await ledgerActionExecutor.generateReport(user, {
        ...plan,
        searchResult
      });
      break;

    default:
      executionResult = {
        success: false,
        status: 'unsupported_intent',
        message: null,
        intent: plan.intent
      };
  }

  return ledgerReviewer.review(plan, searchResult, executionResult);
}

module.exports = { executePlan };
