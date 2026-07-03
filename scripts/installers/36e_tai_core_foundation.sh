#!/usr/bin/env bash
set -euo pipefail

echo "========================================"
echo " Module 36E : TAI Core Foundation"
echo "========================================"

BASE="src/services/taiCore"

mkdir -p "$BASE"

mkdir -p "$BASE/common"
mkdir -p "$BASE/organizationEngine"
mkdir -p "$BASE/workflowEngine"
mkdir -p "$BASE/permissionEngine"
mkdir -p "$BASE/activityEngine"
mkdir -p "$BASE/notificationEngine"
mkdir -p "$BASE/approvalEngine"

cat > "$BASE/index.js" <<'JS'
module.exports = {
  organization: require('./organizationEngine'),
  workflow: require('./workflowEngine'),
  permissions: require('./permissionEngine'),
  activity: require('./activityEngine'),
  notifications: require('./notificationEngine'),
  approvals: require('./approvalEngine')
};
JS

cat > "$BASE/common/constants.js" <<'JS'
module.exports = {
  PLATFORM_NAME: 'TAI',
  CORE_VERSION: '1.0.0'
};
JS

for ENGINE in \
organizationEngine \
workflowEngine \
permissionEngine \
activityEngine \
notificationEngine \
approvalEngine
do

cat > "$BASE/$ENGINE/index.js" <<JS
module.exports = {
  engine: '$ENGINE',
  version: '1.0.0',
  initialized: true
};
JS

done

echo
echo "Running syntax checks..."

node -c "$BASE/index.js"

for ENGINE in \
organizationEngine \
workflowEngine \
permissionEngine \
activityEngine \
notificationEngine \
approvalEngine
do
    node -c "$BASE/$ENGINE/index.js"
done

node -c "$BASE/common/constants.js"

echo
echo "========================================"
echo " TAI Core Foundation Installed"
echo "========================================"
