import { useState, useEffect, useCallback } from 'react';
import { createClient } from '@supabase/supabase-js';
import { today, thisMonth, DEFAULT_APPROVAL } from './lib';

const URL = import.meta.env.VITE_SUPABASE_URL;
const ANON = import.meta.env.VITE_SUPABASE_ANON_KEY;

export const configured = Boolean(URL && ANON && !URL.includes('YOUR-PROJECT'));
export const supabase = configured
  ? createClient(URL, ANON, { auth: { persistSession: true, autoRefreshToken: true } })
  : null;

/* ── row <-> app shape ─────────────────────────────────────── */
const toSettings = (r) => ({
  startBalance: Number(r.start_balance),
  trackingStart: r.tracking_start,
  cycleStart: r.cycle_start,
  approvalAssumption: Number(r.approval_assumption),
  perDonation: Number(r.per_donation),
  perBloodTest: Number(r.per_blood_test),
  monthlySupport: Number(r.monthly_support ?? 0),
  groceriesEstimate: Number(r.groceries_estimate ?? 0),
});
const fromSettings = (s) => ({
  start_balance: s.startBalance, tracking_start: s.trackingStart, cycle_start: s.cycleStart,
  approval_assumption: s.approvalAssumption, per_donation: s.perDonation, per_blood_test: s.perBloodTest,
  monthly_support: s.monthlySupport, groceries_estimate: s.groceriesEstimate,
});
const toTier   = (r) => ({ id: r.id, minApproved: r.min_approved, bonus: Number(r.bonus) });
const toFixed  = (r) => ({ id: r.id, name: r.name, amount: Number(r.amount), dueDay: r.due_day,
                           priority: r.priority ?? 100 });
const toSplit  = (r) => ({ id: r.id, name: r.name, percent: Number(r.percent), sortOrder: r.sort_order });
const toDon    = (r) => ({ id: r.id, date: r.donated_on });
const toPayout = (r) => ({ id: r.id, date: r.paid_on, base: Number(r.base), approved: r.approved,
                           bonus: Number(r.bonus), cycleDonations: r.cycle_donations });
const toSpend  = (r) => ({ id: r.id, date: r.spent_on, amount: Number(r.amount), note: r.note || 'Spending' });

export function useBudget(userId) {
  const [state, setState] = useState(null);
  const [error, setError] = useState(null);

  const load = useCallback(async () => {
    try {
      await supabase.rpc('seed_budget_defaults');
      const [settings, tiers, fixed, donations, payouts, spend, splits] = await Promise.all([
        supabase.from('budget_settings').select('*').single(),
        supabase.from('bonus_tiers').select('*').order('min_approved'),
        supabase.from('fixed_costs').select('*').eq('active', true),
        supabase.from('donations').select('*').order('donated_on'),
        supabase.from('payouts').select('*').order('paid_on'),
        supabase.from('spending').select('*').order('spent_on'),
        supabase.from('fun_splits').select('*').order('sort_order'),
      ]);
      /* fun_splits arrived after the first release, so a database that hasn't had
         the schema re-run yet is missing it. That shouldn't take the app down —
         the Plan tab just shows nothing to divide until the SQL is run. */
      const bad = [settings, tiers, fixed, donations, payouts, spend].find((r) => r.error);
      if (bad) throw bad.error;

      setState({
        settings: settings.data
          ? toSettings(settings.data)
          : { startBalance: 0, trackingStart: thisMonth(), cycleStart: today(),
              approvalAssumption: DEFAULT_APPROVAL, perDonation: 200, perBloodTest: 300,
              monthlySupport: 0, groceriesEstimate: 0 },
        tiers: tiers.data.map(toTier),
        fixed: fixed.data.map(toFixed),
        donations: donations.data.map(toDon),
        payouts: payouts.data.map(toPayout),
        spend: spend.data.map(toSpend),
        splits: (splits.data ?? []).map(toSplit),
      });
      setError(null);
    } catch (e) {
      setError(e.message || 'Could not reach the database.');
    }
  }, []);

  useEffect(() => { if (userId) load(); }, [userId, load]);

  /* Optimistic: update the screen first, then write. Reload on failure so
     what you see always matches what is actually stored. */
  const run = async (localPatch, write) => {
    setState((prev) => localPatch(prev));
    const { error: e } = await write();
    if (e) { setError(e.message); load(); } else { setError(null); }
  };

  const api = {
    reload: load,

    saveSettings: (bits) => run(
      (p) => ({ ...p, settings: { ...p.settings, ...bits } }),
      () => supabase.from('budget_settings')
        .update(fromSettings({ ...state.settings, ...bits })).eq('user_id', userId),
    ),

    addDonation: async () => {
      const d = today();
      const { data, error: e } = await supabase.from('donations')
        .insert({ user_id: userId, donated_on: d, amount: state.settings.perDonation })
        .select().single();
      if (e) return setError(e.message);
      setState((p) => ({ ...p, donations: [...p.donations, toDon(data)] }));
    },
    removeNewestDonation: () => {
      if (!state.donations.length) return;
      const newest = [...state.donations].sort((a, b) => (a.date < b.date ? 1 : -1))[0];
      return run(
        (p) => ({ ...p, donations: p.donations.filter((x) => x.id !== newest.id) }),
        () => supabase.from('donations').delete().eq('id', newest.id),
      );
    },

    addPayout: async ({ date, approved, bonus, cycleDonations }) => {
      const { data, error: e } = await supabase.from('payouts').insert({
        user_id: userId, paid_on: date, base: state.settings.perBloodTest,
        approved, bonus, cycle_donations: cycleDonations,
      }).select().single();
      if (e) return setError(e.message);
      await supabase.from('budget_settings').update({ cycle_start: date }).eq('user_id', userId);
      setState((p) => ({ ...p, payouts: [...p.payouts, toPayout(data)],
                              settings: { ...p.settings, cycleStart: date } }));
    },
    removePayout: (id) => run(
      (p) => ({ ...p, payouts: p.payouts.filter((x) => x.id !== id) }),
      () => supabase.from('payouts').delete().eq('id', id),
    ),

    addFixed: async ({ name, amount, dueDay }) => {
      const { data, error: e } = await supabase.from('fixed_costs')
        .insert({ user_id: userId, name, amount, due_day: dueDay }).select().single();
      if (e) return setError(e.message);
      setState((p) => ({ ...p, fixed: [...p.fixed, toFixed(data)] }));
    },
    saveFixed: (id, bits) => run(
      (p) => ({ ...p, fixed: p.fixed.map((f) => (f.id === id ? { ...f, ...bits } : f)) }),
      () => supabase.from('fixed_costs').update({
        ...(bits.name !== undefined ? { name: bits.name } : {}),
        ...(bits.amount !== undefined ? { amount: Number(bits.amount) || 0 } : {}),
        ...(bits.dueDay !== undefined ? { due_day: bits.dueDay } : {}),
      }).eq('id', id),
    ),
    removeFixed: (id) => run(
      (p) => ({ ...p, fixed: p.fixed.filter((f) => f.id !== id) }),
      () => supabase.from('fixed_costs').update({ active: false }).eq('id', id),
    ),

    /* Reordering rewrites the whole list's priorities, so the order you see
       is the order stored — no gaps to reason about later. */
    reorderFixed: (ids) => run(
      (p) => ({ ...p, fixed: p.fixed.map((f) => ({ ...f, priority: ids.indexOf(f.id) })) }),
      async () => {
        for (const [i, id] of ids.entries()) {
          const { error: e } = await supabase.from('fixed_costs').update({ priority: i }).eq('id', id);
          if (e) return { error: e };
        }
        return {};
      },
    ),

    addSplit: async ({ name, percent }) => {
      const order = state.splits.reduce((a, x) => Math.max(a, x.sortOrder), 0) + 1;
      const { data, error: e } = await supabase.from('fun_splits')
        .insert({ user_id: userId, name, percent, sort_order: order }).select().single();
      if (e) return setError(e.message);
      setState((p) => ({ ...p, splits: [...p.splits, toSplit(data)] }));
    },
    saveSplit: (id, bits) => run(
      (p) => ({ ...p, splits: p.splits.map((x) => (x.id === id ? { ...x, ...bits } : x)) }),
      () => supabase.from('fun_splits').update({
        ...(bits.name !== undefined ? { name: bits.name } : {}),
        ...(bits.percent !== undefined
          ? { percent: Math.min(100, Math.max(0, Number(bits.percent) || 0)) } : {}),
      }).eq('id', id),
    ),
    removeSplit: (id) => run(
      (p) => ({ ...p, splits: p.splits.filter((x) => x.id !== id) }),
      () => supabase.from('fun_splits').delete().eq('id', id),
    ),

    addSpend: async ({ amount, note }) => {
      const { data, error: e } = await supabase.from('spending')
        .insert({ user_id: userId, spent_on: today(), amount, note }).select().single();
      if (e) return setError(e.message);
      setState((p) => ({ ...p, spend: [...p.spend, toSpend(data)] }));
    },
    removeSpend: (id) => run(
      (p) => ({ ...p, spend: p.spend.filter((x) => x.id !== id) }),
      () => supabase.from('spending').delete().eq('id', id),
    ),
  };

  return { state, error, api, dismissError: () => setError(null) };
}
