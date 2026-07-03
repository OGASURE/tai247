module.exports = {
  organization: require('./organizationEngine'),
  workflow: require('./workflowEngine'),
  permissions: require('./permissionEngine'),
  context: require('./contextEngine'),
  authorization: require('./authorizationEngine'),
  productAccess: require('./productAccessEngine'),
  sessions: require('./sessionEngine'),
  activity: require('./activityEngine'),
  notifications: require('./notificationEngine'),
  approvals: require('./approvalEngine')
};
