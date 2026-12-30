// Read-only aggregate adapter for MP Studio, commit 2d802368.
// This does not transmit or mutate CRM data. No credentials or raw client records.
(function (root, factory) {
  const api = factory(); if (typeof module === 'object' && module.exports) module.exports = api; else root.MPStudioLifeSnapshot = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  const finite = value => Number.isFinite(Number(value)) ? Number(value) : 0;
  const amount = value => Math.max(0, finite(value));
  const sum = (items, mapper) => items.reduce((total, item) => total + mapper(item), 0);
  function received(order) {
    const total = amount(order.amount);
    return order.status === 'paid' ? total : order.status === 'deposit50' ? Math.round(total * 0.5) : 0;
  }
  function snapshot(state, period, now = new Date()) {
    if (!state || !Array.isArray(state.orders) || !Array.isArray(state.expenses)) return null;
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(period)) throw new TypeError('Expected YYYY-MM');
    const inPeriod = item => typeof item?.date === 'string' && item.date.startsWith(period + '-');
    const orders = state.orders.filter(inPeriod);
    const expenses = state.expenses.filter(inPeriod);
    const revenue = sum(orders, received), spending = sum(expenses, x => amount(x.amount));
    const status = code => orders.filter(o => o.status === code).length;
    const goal = state.monthlyGoals?.[period];
    return {schema: 'mp-studio.aggregate.v1', period, asOf: now.toISOString(),
      revenue, spending, net: revenue - spending, orders: orders.length,
      paid: status('paid'), inProgress: status('progress') + status('deposit50') + status('review'),
      leads: status('lead'), avgCheck: orders.length ? Math.round(sum(orders, o => amount(o.amount)) / orders.length) : 0,
      outstanding: sum(orders, o => Math.max(0, amount(o.amount) - received(o))),
      goalRevenue: goal && Number.isFinite(Number(goal.money)) ? amount(goal.money) : null};
  }
  function fromLocalStorage(period, storage = localStorage) {
    // Never call loadState() or create sample/demo data. A missing record is disconnected, not zero revenue.
    const raw = storage.getItem('mp_studio_os_v2');
    if (raw == null) return null;
    let state; try {state = JSON.parse(raw);} catch {return null;}
    return snapshot(state, period);
  }
  return {received, snapshot, fromLocalStorage};
});
