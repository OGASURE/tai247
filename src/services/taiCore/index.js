module.exports = {
  organization: require('./organizationEngine'),
  workflow: require('./workflowEngine'),
  taskAssignments: require('./taskAssignmentEngine'),
  permissions: require('./permissionEngine'),
  context: require('./contextEngine'),
  authorization: require('./authorizationEngine'),
  productAccess: require('./productAccessEngine'),
  sessions: require('./sessionEngine'),
  activity: require('./activityEngine'),
  audit: require('./auditEngine'),
  notifications: require('./notificationEngine'),
  approvals: require('./approvalEngine'),
  apiKeys: require('./apiKeyEngine'),
  crypto: require('./cryptoEngine'),
  secretVault: require('./secretVaultEngine'),
  secretResolver: require('./secretResolverEngine'),
  secretImport: require('./secretImportEngine')
};
