const {
  subscribeScanEvent,
  dispatchScanEvent,
  getScanSubscribers
} = require('./scanEventBus');

const { handleScanAlert } = require('./alertSubscriber');
const { handleQrScanGrowthEvent } = require('../../growthIntelligence/growthEventService');

if (!getScanSubscribers().includes('whatsapp-alerts')) {
  subscribeScanEvent('whatsapp-alerts', handleScanAlert);
}

if (!getScanSubscribers().includes('growth-intelligence')) {
  subscribeScanEvent('growth-intelligence', handleQrScanGrowthEvent);
}

module.exports = {
  subscribeScanEvent,
  dispatchScanEvent,
  getScanSubscribers
};
