async function review(plan, searchResult, executionResult) {
  return {
    success: true,
    message: executionResult?.message || 'Action completed.'
  };
}

module.exports = {
  review
};
