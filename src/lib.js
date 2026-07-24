/* Shared constants, formatting and the money maths. */

export const C = {
  bg: '#E8EAE4', card: '#F8F9F6', ink: '#171C19', mute: '#6E7973',
  faint: '#9AA39D', line: '#D3D7CE', proj: '#3D4BC7', gain: '#1E5C40', alert: '#A6402C',
};
export const MONO = "'IBM Plex Mono', ui-monospace, monospace";
export const SANS = "'IBM Plex Sans', system-ui, sans-serif";

export const DEFAULT_APPROVAL = 0.85;
export const LADDER_MAX = 36;

/* Categorical hues for the fun-fund split, in a fixed order that is never
   cycled — the order is itself the colour-blindness safeguard, since it keeps
   neighbouring pairs far apart. Checked against the card surface rather than
   eyeballed. Past the eighth a split goes grey instead of repeating a hue. */
export const SPLIT_TONES = ['#2a78d6', '#008300', '#e87ba4', '#eda100',
                            '#1baf7a', '#eb6834', '#4a3aa7', '#e34948'];
export const MAX_SPLITS = SPLIT_TONES.length;

const nf = new Intl.NumberFormat('da-DK');
export const fmt = (n) => nf.format(Math.round(n));
export const kr = (n) => `${fmt(n)} kr`;

export const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
export const ym = (iso) => iso.slice(0, 7);
export const thisMonth = () => today().slice(0, 7);
export const dayNow = () => new Date().getDate();

export const monthsBetween = (a, b) => {
  const [ay, am] = a.split('-').map(Number);
  const [by, bm] = b.split('-').map(Number);
  return (by - ay) * 12 + (bm - am);
};
export const daysInMonth = (mk) => {
  const [y, m] = mk.split('-').map(Number);
  return new Date(y, m, 0).getDate();
};

export const MONTHS = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
export const prettyDate = (iso) => {
  const [, m, d] = iso.split('-');
  return `${Number(d)} ${MONTHS[Number(m) - 1]}`;
};
export const ordinal = (n) => {
  const s = ['th','st','nd','rd'], v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
};

/* Tiers now live in the database, so they are passed in rather than hardcoded. */
export const bonusFor = (tiers, approved) => {
  let b = 0;
  for (const t of [...tiers].sort((x, y) => x.minApproved - y.minApproved)) {
    if (approved >= t.minApproved) b = t.bonus;
  }
  return b;
};
export const nextTierAbove = (tiers, approved) =>
  [...tiers].sort((x, y) => x.minApproved - y.minApproved).find((t) => t.minApproved > approved) || null;
export const topBonus = (tiers) => tiers.reduce((a, t) => Math.max(a, t.bonus), 0) || 1;

/* The waterfall. Money in pours down through the needs in priority order,
   each filled to the brim before the next sees anything, and whatever is
   still standing at the bottom is yours to divide.

   A need that empties the pot isn't quietly shrunk — it records the shortfall
   and everything below it simply gets nothing, which is what actually happens. */
export function waterfall(s, now, dThis) {
  const st = s.settings;
  const payTotal = (p) => (Number(p.base) || 0) + (Number(p.bonus) || 0);

  const support = Number(st.monthlySupport) || 0;
  const fromDonations = dThis * st.perDonation;
  const fromPayouts = s.payouts.filter((p) => ym(p.date) === now).reduce((a, p) => a + payTotal(p), 0);
  const income = support + fromDonations + fromPayouts;

  const groceries = Number(st.groceriesEstimate) || 0;
  const needs = [
    ...s.fixed
      .filter((f) => (Number(f.amount) || 0) > 0)
      .sort((a, b) => (a.priority - b.priority) || (a.dueDay - b.dueDay))
      .map((f) => ({ id: f.id, name: f.name, amount: Number(f.amount) || 0, kind: 'fixed' })),
    ...(groceries > 0 ? [{ id: 'groceries', name: 'Groceries', amount: groceries, kind: 'estimate' }] : []),
  ];

  let left = income;
  const stages = needs.map((n) => {
    const before = left;
    const funded = Math.min(before, n.amount);
    left = before - funded;
    return { ...n, before, funded, short: n.amount - funded, after: left };
  });

  const needsTotal = needs.reduce((a, n) => a + n.amount, 0);
  const fun = left;
  const splits = [...(s.splits || [])].sort((a, b) => a.sortOrder - b.sortOrder);
  const pctSum = splits.reduce((a, x) => a + (Number(x.percent) || 0), 0);
  const unclaimed = Math.max(0, 100 - pctSum);

  return {
    support, fromDonations, fromPayouts, income,
    stages, needsTotal, shortfall: Math.max(0, needsTotal - income),
    fun,
    parts: splits.map((x, i) => ({
      ...x,
      tone: SPLIT_TONES[i] || C.faint,
      amount: fun * ((Number(x.percent) || 0) / 100),
    })),
    pctSum, unclaimed, unclaimedAmount: fun * (unclaimed / 100),
  };
}

/* Everything the Overview and Income tabs display, derived in one place. */
export function derive(s) {
  const now = thisMonth();
  const day = dayNow();
  const dim = daysInMonth(now);
  const st = s.settings;
  const completed = Math.max(0, monthsBetween(st.trackingStart, now));

  const amt = (f) => Number(f.amount) || 0;
  const fixedMonthly = s.fixed.reduce((a, f) => a + amt(f), 0);
  const dueSoFar = s.fixed.filter((f) => f.dueDay <= day).reduce((a, f) => a + amt(f), 0);
  const stillDue = fixedMonthly - dueSoFar;
  const upcoming = s.fixed.filter((f) => f.dueDay > day && amt(f) > 0).sort((a, b) => a.dueDay - b.dueDay);

  const isBefore = (iso) => ym(iso) < now;
  const payTotal = (p) => (Number(p.base) || 0) + (Number(p.bonus) || 0);
  const inBefore = s.donations.filter((d) => isBefore(d.date)).length * st.perDonation
    + s.payouts.filter((p) => isBefore(p.date)).reduce((a, p) => a + payTotal(p), 0);
  const outBefore = s.spend.filter((e) => isBefore(e.date)).reduce((a, e) => a + (Number(e.amount) || 0), 0);
  const support = Number(st.monthlySupport) || 0;
  const carry = (Number(st.startBalance) || 0) + inBefore + support * completed
    - outBefore - fixedMonthly * completed;

  const dThis = s.donations.filter((d) => ym(d.date) === now).length;
  const pThis = s.payouts.filter((p) => ym(p.date) === now).reduce((a, p) => a + payTotal(p), 0);
  const inThis = dThis * st.perDonation + pThis + support;
  const spentThis = s.spend.filter((e) => ym(e.date) === now).reduce((a, e) => a + (Number(e.amount) || 0), 0);

  const account = carry + inThis - spentThis - dueSoFar;  // what the bank should say
  const pot = account - stillDue;                          // what is actually yours to spend

  const hist = s.payouts.filter((p) => p.cycleDonations > 0 && p.approved >= 0);
  const totD = hist.reduce((a, p) => a + p.cycleDonations, 0);
  const totA = hist.reduce((a, p) => a + Number(p.approved), 0);
  const observed = totD > 0 ? totA / totD : null;
  const rate = observed ?? (Number(st.approvalAssumption) || DEFAULT_APPROVAL);

  const cycleDonations = s.donations.filter((d) => d.date >= st.cycleStart).length;
  const projApproved = Math.floor(cycleDonations * rate);
  const projBonus = bonusFor(s.tiers, projApproved);
  const ceilingBonus = bonusFor(s.tiers, cycleDonations);

  const next = nextTierAbove(s.tiers, projApproved);
  const needDonations = next ? Math.ceil((next.minApproved - projApproved) / rate) : 0;
  const gain = next ? next.bonus - projBonus : 0;
  const nextWorth = st.perDonation
    + (bonusFor(s.tiers, Math.floor((cycleDonations + 1) * rate)) - projBonus);

  const elapsed = Math.max(1, completed + 1);
  const perMonth = s.donations.length / elapsed;
  /* Support counts as steady here: unlike a donation or a payout it turns up
     whether or not you did anything that month. */
  const steadyIncome = perMonth * st.perDonation + support;

  return {
    now, day, dim, elapsed, fixedMonthly, dueSoFar, stillDue, upcoming,
    carry, dThis, inThis, spentThis, account, pot, support,
    rate, observed, cycleDonations, projApproved, projBonus, ceilingBonus,
    next, needDonations, gain, nextWorth, perMonth, steadyIncome,
    bufferLow: st.perBloodTest,
    bufferMid: st.perBloodTest + projBonus,
    bufferHigh: st.perBloodTest + ceilingBonus,
    wf: waterfall(s, now, dThis),
  };
}
