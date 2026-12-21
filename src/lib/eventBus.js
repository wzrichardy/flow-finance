/**
 * Flow Finance — Event Bus (MIA v1.0 §7)
 * Decouples Core modules from Connectors.
 * Subscribers register handlers; Connectors emit events after sync.
 */

const subscribers = {};

export const EventBus = {
  /** Subscribe to an event. Returns unsubscribe function. */
  on(event, handler) {
    if (!subscribers[event]) subscribers[event] = [];
    subscribers[event].push(handler);
    return () => {
      subscribers[event] = subscribers[event].filter(h => h !== handler);
    };
  },

  /** Emit an event with optional payload. */
  emit(event, payload) {
    (subscribers[event] || []).forEach(h => {
      try { h(payload); } catch {}
    });
  },
};

/** Canonical event names — MIA §7 */
export const Events = {
  AccountUpdated:      'AccountUpdated',
  TransactionCreated:  'TransactionCreated',
  TransactionUpdated:  'TransactionUpdated',
  BalanceUpdated:      'BalanceUpdated',
  InvestmentUpdated:   'InvestmentUpdated',
  GoalUpdated:         'GoalUpdated',
  SyncCompleted:       'SyncCompleted',
  ConnectorFailed:     'ConnectorFailed',
};
