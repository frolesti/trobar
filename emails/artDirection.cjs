'use strict';

const designs = {
  service: { layout: 'letter' },
  'email-verification': { layout: 'action' },
  'password-reset': { layout: 'action' },
  welcome: { layout: 'warm-letter' },
  'bar-onboarding': { layout: 'editorial' },
  'bar-activated': { layout: 'deadline', summary: 'date', featuredDetail: 1 },
  'trial-reminder-7': { layout: 'deadline', summary: 'amount', featuredDetail: 0 },
  'trial-reminder-1': { layout: 'attention', summary: 'amount', featuredDetail: 0 },
  'payment-received': { layout: 'receipt', summary: 'amount' },
  'payment-failed': { layout: 'attention', summary: 'amount' },
  'payment-action-required': { layout: 'attention', summary: 'amount' },
  'subscription-cancelled': { layout: 'deadline', summary: 'date' },
  'subscription-ended': { layout: 'confirmation' },
  'subscription-updated': { layout: 'receipt', summary: 'amount', featuredDetail: 1 },
  'refund-confirmed': { layout: 'receipt', summary: 'amount' },
  'support-received': { layout: 'letter' },
  'support-reply': { layout: 'reply' },
  'account-deleted': { layout: 'confirmation' },
  'security-alert': { layout: 'attention', summary: 'change' },
};

function getEmailDesign(kind) {
  if (!Object.hasOwn(designs, kind)) throw new TypeError('Unknown email design');
  return designs[kind];
}

module.exports = { designs, getEmailDesign };
