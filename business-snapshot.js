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
  // Same week-key and month logic as calculateMonthRating/getWeeklyLogsSumForMonth.
  function monthWeeks(period) {
    const [y,m] = period.split('-').map(Number);
    const last = new Date(Date.UTC(y,m,0)).getUTCDate(), seen = new Set();
    for (let d=1;d<=last;d++) {
      const date=new Date(Date.UTC(y,m-1,d)), weekday=date.getUTCDay()||7;
      date.setUTCDate(date.getUTCDate()-weekday+1);
      const year=date.getUTCFullYear(), start=new Date(Date.UTC(year,0,1));
      const n=Math.ceil((((date-start)/86400000)+1)/7);
      seen.add(year+'-W'+String(n).padStart(2,'0'));
    }
    return seen;
  }
  function actionTotals(state,period) {
    // Omit unsupported or broken data, rather than fabricate a zero.
    const obj=v=>v&&typeof v==='object'&&!Array.isArray(v);
    if(!Array.isArray(state.habits)||!obj(state.dailyLogs)||!obj(state.weeklyLogs)||!obj(state.monthlyActionLogs))return {};
    if(state.habits.some(h=>!h||typeof h.id!=='string')||new Set(state.habits.map(h=>h.id)).size!==state.habits.length)return {};
    const amount=v=>{if(v===undefined||v===null)return 0;const n=Number(v);if(!Number.isFinite(n)||n<0||n>1e12)throw new Error('invalid action count');return n;};
    const goalAmount=v=>v!==undefined&&v!==null&&Number.isFinite(Number(v))&&Number(v)>=0?Number(v):null;
    const goal=state.monthlyGoals?.[period];
    let outreachActions=0,growthActions=0,weeklyOutreachActions=0,weeklyGrowthActions=0;
    const apply=(log,horizon)=>{
      if(log!==undefined&&!obj(log))throw new Error('invalid action log');
      for(const h of state.habits.filter(h=>(h.horizon||'day')===horizon)){
        const n=amount(log?.[h.id]),lead=(h.category||'leadgen')==='leadgen';
        if(lead){outreachActions+=n;if(horizon==='week')weeklyOutreachActions+=n;}
        else{growthActions+=n;if(horizon==='week')weeklyGrowthActions+=n;}
      }
    };
    try{
      for(const [date,log] of Object.entries(state.dailyLogs))if(date.startsWith(period+'-'))apply(log,'day');
      for(const week of monthWeeks(period))apply(state.weeklyLogs[week],'week');
      apply(state.monthlyActionLogs[period],'month');
      return {outreachActions,growthActions,weeklyOutreachActions,weeklyGrowthActions,goalOutreach:goalAmount(goal?.outreach),goalGrowth:goalAmount(goal?.lessons)};
    }catch{return {}};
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
      goalRevenue: goal && Number.isFinite(Number(goal.money)) ? amount(goal.money) : null,...actionTotals(state,period)};
  }
  function fromLocalStorage(period, storage = localStorage) {
    // Never call loadState() or create sample/demo data. A missing record is disconnected, not zero revenue.
    const raw = storage.getItem('mp_studio_os_v2');
    if (raw == null) return null;
    let state; try {state = JSON.parse(raw);} catch {return null;}
    return snapshot(state, period);
  }
  return {received, snapshot, fromLocalStorage, actionTotals, monthWeeks};
});
