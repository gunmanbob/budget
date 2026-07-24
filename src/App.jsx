import { useState, useEffect, useMemo } from 'react';
import { supabase, configured, useBudget } from './data';
import Auth from './Auth';
import { C, SANS, MONO, kr, fmt, today, prettyDate, ordinal, MONTHS, derive, MAX_SPLITS } from './lib';
import { Card, Eyebrow, Figure, Btn, Field, Row, Key, TierLadder, MonthStrip,
         Waterfall, SplitBar } from './ui';

export default function App() {
  const [session, setSession] = useState(undefined);

  useEffect(() => {
    if (!configured) { setSession(null); return; }
    supabase.auth.getSession().then(({ data }) => setSession(data.session ?? null));
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => sub.subscription.unsubscribe();
  }, []);

  const wrap = (kids) => (
    <div style={{ background: C.bg, minHeight: '100%', padding: '22px 16px 44px' }}>
      <div style={{ maxWidth: 520, margin: '0 auto' }}>{kids}</div>
    </div>
  );

  if (!configured) return wrap(<Misconfigured />);
  if (session === undefined) return wrap(<Muted>Checking your session…</Muted>);
  if (!session) return wrap(<Auth />);
  return wrap(<Shell userId={session.user.id} email={session.user.email} />);
}

const Muted = ({ children }) => (
  <div style={{ font: `400 13px ${SANS}`, color: C.mute, padding: 40, textAlign: 'center' }}>{children}</div>
);

function Misconfigured() {
  return (
    <Card style={{ marginTop: 60 }}>
      <Eyebrow tone={C.alert}>Not connected yet</Eyebrow>
      <div style={{ font: `400 12px/1.7 ${SANS}`, color: C.ink }}>
        This build has no Supabase address. Set <code style={{ font: `500 11px ${MONO}` }}>VITE_SUPABASE_URL</code> and{' '}
        <code style={{ font: `500 11px ${MONO}` }}>VITE_SUPABASE_ANON_KEY</code>, then deploy again.
        Locally that means a <code style={{ font: `500 11px ${MONO}` }}>.env</code> file; on GitHub they are repository secrets.
      </div>
    </Card>
  );
}

/* ── signed in ─────────────────────────────────────────────── */

function Shell({ userId, email }) {
  const { state, error, api, dismissError } = useBudget(userId);
  const [tab, setTab] = useState('overview');
  const m = useMemo(() => (state ? derive(state) : null), [state]);

  if (!state || !m) return <Muted>Loading your figures…</Muted>;

  const tabs = [['overview','Overview'],['plan','Plan'],['income','Income'],
                ['costs','Costs'],['setup','Setup']];

  return (
    <>
      <div style={{ display: 'flex', gap: 4, marginBottom: 18, flexWrap: 'wrap', alignItems: 'center' }}>
        {tabs.map(([k, label]) => (
          <Btn key={k} variant={tab === k ? 'solid' : 'quiet'} onClick={() => setTab(k)}>{label}</Btn>
        ))}
        <span style={{ flex: 1 }} />
        <Btn variant="ghost" onClick={() => supabase.auth.signOut()} title={email}>Sign out</Btn>
      </div>

      {error && (
        <div onClick={dismissError} style={{ font: `400 11px/1.4 ${SANS}`, color: C.alert,
             border: `1px solid ${C.alert}`, padding: '8px 10px', marginBottom: 14, borderRadius: 2, cursor: 'pointer' }}>
          {error} — tap to dismiss.
        </div>
      )}

      {tab === 'overview' && <Overview s={state} m={m} />}
      {tab === 'plan'     && <Plan     s={state} m={m} api={api} />}
      {tab === 'income'   && <Income   s={state} m={m} api={api} />}
      {tab === 'costs'    && <Costs    s={state} m={m} api={api} />}
      {tab === 'setup'    && <Setup    s={state} m={m} api={api} />}
    </>
  );
}

/* ── overview ──────────────────────────────────────────────── */

function Overview({ s, m }) {
  const short = m.pot < 0;
  const scale = Math.max(m.account + m.stillDue, m.dueSoFar + m.spentThis + m.stillDue, 1);
  const w = (v) => `${Math.max(0, Math.min(100, (v / scale) * 100))}%`;
  const nb = m.upcoming[0];
  const pct = (m.bufferMid / Math.max(m.bufferHigh, 1)) * 100;

  return (
    <>
      <Card>
        <Eyebrow>Free to spend</Eyebrow>
        <Figure value={kr(m.pot)} size={40} weight={600} tone={short ? C.alert : C.ink} />
        <div style={{ font: `400 11px/1.5 ${SANS}`, color: C.mute, margin: '6px 0 18px' }}>
          {m.stillDue > 0
            ? <>Your account should read <strong style={{ color: C.ink }}>{kr(m.account)}</strong>, but {kr(m.stillDue)} of
               it is already spoken for before month end.</>
            : <>Everything fixed has gone out for this month. This is all yours.</>}
        </div>
        <div style={{ display: 'flex', height: 26, borderRadius: 2, overflow: 'hidden',
                      border: `1px solid ${C.line}`, marginBottom: 10 }}>
          <div style={{ width: w(m.dueSoFar), background: C.ink }} />
          <div style={{ width: w(m.spentThis), background: C.faint }} />
          <div style={{ width: w(m.stillDue),
                        background: `repeating-linear-gradient(90deg, ${C.line} 0 1px, ${C.card} 1px 5px)` }} />
          <div style={{ flex: 1, background: short ? C.alert : C.card }} />
        </div>
        <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', font: `400 10px/1.6 ${SANS}`, color: C.mute }}>
          <Key color={C.ink}   label="Paid"      value={kr(m.dueSoFar)} />
          <Key color={C.faint} label="Spent"     value={kr(m.spentThis)} />
          <Key color={C.line}  label="Still due" value={kr(m.stillDue)} outline />
          <Key color={C.card}  label="Left"      value={kr(Math.max(0, m.pot))} outline />
        </div>
      </Card>

      <Card>
        <Eyebrow tone={C.proj}>Buffer — not yet in your account</Eyebrow>
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 10 }}>
          <Figure value={kr(m.pot + m.bufferMid)} size={28} tone={C.proj} weight={600} />
          <span style={{ font: `400 11px ${SANS}`, color: C.mute }}>if the payout lands as projected</span>
        </div>
        <div style={{ margin: '18px 0 10px' }}>
          <div style={{ position: 'relative', height: 22 }}>
            <div style={{ position: 'absolute', top: 9, left: 0, right: 0, height: 4,
                          background: C.line, borderRadius: 2 }} />
            <div style={{ position: 'absolute', top: 9, left: 0, height: 4, width: `${pct}%`, borderRadius: 2,
                          background: `repeating-linear-gradient(45deg, ${C.proj} 0 3px, ${C.card} 3px 6px)`,
                          border: `1px solid ${C.proj}`, boxSizing: 'border-box' }} />
            <div style={{ position: 'absolute', top: 4, left: `calc(${pct}% - 5px)`, width: 10, height: 14,
                          background: C.proj, borderRadius: 1 }} />
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between',
                        font: `500 10px ${MONO}`, color: C.mute, marginTop: 4 }}>
            <span>{kr(m.bufferLow)} floor</span>
            <span style={{ color: C.proj }}>{kr(m.bufferMid)} likely</span>
            <span>{kr(m.bufferHigh)} ceiling</span>
          </div>
        </div>
        <div style={{ font: `400 11px/1.6 ${SANS}`, color: C.mute, marginTop: 14 }}>
          {m.cycleDonations} donation{m.cycleDonations === 1 ? '' : 's'} this cycle at {Math.round(m.rate * 100)}% approval
          {m.observed !== null ? ' — your own measured rate' : ' — an assumption you can change in Setup'}.
          The floor assumes nothing is approved. This never touches the number above it.
        </div>
      </Card>

      <Card>
        <Eyebrow>{MONTHS[Number(m.now.slice(5)) - 1]} — the shape of the month</Eyebrow>
        <MonthStrip fixed={s.fixed} day={m.day} dim={m.dim} />
        <div style={{ font: `400 11px/1.6 ${SANS}`, color: C.mute, marginTop: 8 }}>
          {nb ? <>Next out: <strong style={{ color: C.ink }}>{nb.name}</strong>, {kr(nb.amount)} on
                 the {ordinal(nb.dueDay)} — {nb.dueDay - m.day} day{nb.dueDay - m.day === 1 ? '' : 's'} away.</>
              : <>Nothing fixed left to go out this month.</>}
        </div>
      </Card>

      <Card>
        <Eyebrow>This month</Eyebrow>
        <Row left="Carried in from last month" right={kr(m.carry)} />
        {m.support > 0 && <Row left="Support from your parents" right={`+ ${kr(m.support)}`} tone={C.gain} />}
        <Row left={`Donations logged (${m.dThis})`} right={`+ ${kr(m.dThis * s.settings.perDonation)}`} tone={C.gain} />
        <Row left="Fixed costs paid so far" right={`- ${kr(m.dueSoFar)}`} />
        <Row left="Spent on everything else" right={`- ${kr(m.spentThis)}`} />
        <Row left="Fixed costs still to come" right={`- ${kr(m.stillDue)}`} tone={C.mute} />
        <div style={{ display: 'flex', justifyContent: 'space-between', paddingTop: 12 }}>
          <span style={{ font: `500 12px/1 ${SANS}`, color: C.ink }}>Free to spend</span>
          <Figure value={kr(m.pot)} size={15} weight={600} tone={short ? C.alert : C.ink} />
        </div>
      </Card>

      <Card>
        <Eyebrow>Does a normal month stand up on its own?</Eyebrow>
        <Row left="Support from your parents" right={kr(m.support)} />
        <Row left="Donations, typical month" sub={`${m.perMonth.toFixed(1)} per month so far`}
             right={kr(m.steadyIncome - m.support)} />
        <Row left="Payout, spread over 3 months" right={kr(m.bufferMid / 3)} tone={C.proj} />
        <Row left="Fixed costs" right={`- ${kr(m.fixedMonthly)}`} />
        <div style={{ paddingTop: 12, font: `400 11px/1.6 ${SANS}`, color: C.mute }}>
          {m.steadyIncome >= m.fixedMonthly
            ? <>Support and donations together cover your fixed costs. The quarterly payout is
               genuinely spare money.</>
            : <>Support and donations cover <strong style={{ color: C.ink }}>{kr(m.steadyIncome)}</strong> of{' '}
               <strong style={{ color: C.ink }}>{kr(m.fixedMonthly)}</strong> in fixed costs. The rest leans on a payout
               you can't predict — worth keeping about{' '}
               <strong style={{ color: C.ink }}>{kr(Math.max(0, (m.fixedMonthly - m.steadyIncome) * 3))}</strong> in reserve.</>}
        </div>
      </Card>
    </>
  );
}

/* ── plan ──────────────────────────────────────────────────── */

function Plan({ s, m, api }) {
  const w = m.wf;
  const [name, setName] = useState('');
  const [pct, setPct] = useState('');
  const [draft, setDraft] = useState({});

  const val = (x, k) => (draft[x.id]?.[k] ?? x[k]);
  const edit = (id, k, v) => setDraft((d) => ({ ...d, [id]: { ...d[id], [k]: v } }));
  const commit = (x, k) => {
    const v = draft[x.id]?.[k];
    if (v === undefined || v === x[k]) return;
    api.saveSplit(x.id, { [k]: k === 'percent' ? Number(v) || 0 : v });
  };

  const add = () => {
    if (!name.trim() || w.parts.length >= MAX_SPLITS) return;
    api.addSplit({ name: name.trim(), percent: Number(pct) || 0 });
    setName(''); setPct('');
  };

  /* Only the real fixed costs can be reordered; the grocery estimate is not a
     bill and always sits last, just before whatever is left becomes fun. */
  const fixedIds = w.stages.filter((x) => x.kind === 'fixed').map((x) => x.id);
  const move = (id, dir) => {
    const i = fixedIds.indexOf(id), j = i + dir;
    if (i < 0 || j < 0 || j >= fixedIds.length) return;
    const next = [...fixedIds];
    [next[i], next[j]] = [next[j], next[i]];
    api.reorderFixed(next);
  };

  return (
    <>
      <Card>
        <Eyebrow>Where this month's money goes</Eyebrow>
        <Waterfall wf={w} />
        <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap',
                      font: `400 10px/1.6 ${SANS}`, color: C.mute, margin: '10px 0 16px' }}>
          <Key color={C.gain} label="In" value={kr(w.income)} />
          <Key color={C.ink}  label="To needs" value={kr(w.income - w.fun)} />
          <Key color={C.proj} label="Left over" value={kr(w.fun)} />
        </div>
        <Row left="From your parents" sub="every month, automatically" right={`+ ${kr(w.support)}`}
             tone={C.gain} />
        <Row left={`Donations logged (${m.dThis})`} right={`+ ${kr(w.fromDonations)}`} tone={C.gain} />
        {w.fromPayouts > 0 && <Row left="Blood test payout" right={`+ ${kr(w.fromPayouts)}`} tone={C.gain} />}
        <div style={{ display: 'flex', justifyContent: 'space-between', paddingTop: 12 }}>
          <span style={{ font: `500 12px/1 ${SANS}`, color: C.ink }}>Money in this month</span>
          <Figure value={kr(w.income)} size={15} weight={600} />
        </div>
      </Card>

      <Card>
        <Eyebrow>Needs, in the order they get filled</Eyebrow>
        <div style={{ font: `400 11px/1.6 ${SANS}`, color: C.mute, marginBottom: 14 }}>
          Each one fills completely before the next sees anything. Move a row up to
          protect it when a month comes up short.
        </div>
        {w.stages.map((st) => (
          <div key={st.id} style={{ display: 'flex', alignItems: 'baseline', gap: 10,
                                    padding: '9px 0', borderBottom: `1px solid ${C.line}` }}>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ font: `400 13px/1.3 ${SANS}`, color: C.ink, overflow: 'hidden',
                            textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {st.name}
                {st.kind === 'estimate' && (
                  <span style={{ font: `400 10px ${SANS}`, color: C.faint }}> · estimate</span>
                )}
              </div>
              {st.short > 0 && (
                <div style={{ font: `400 10px/1.3 ${SANS}`, color: C.alert, marginTop: 2 }}>
                  {kr(st.short)} short
                </div>
              )}
            </div>
            <div style={{ font: `500 13px/1 ${MONO}`, color: st.short > 0 ? C.alert : C.ink,
                          fontVariantNumeric: 'tabular-nums', flexShrink: 0 }}>{kr(st.amount)}</div>
            {st.kind === 'fixed' ? (
              <span style={{ display: 'flex', flexShrink: 0 }}>
                <Btn variant="ghost" onClick={() => move(st.id, -1)} title="Fill this earlier"
                     style={{ fontSize: 13, lineHeight: 1, padding: '4px 5px' }}>↑</Btn>
                <Btn variant="ghost" onClick={() => move(st.id, 1)} title="Fill this later"
                     style={{ fontSize: 13, lineHeight: 1, padding: '4px 5px' }}>↓</Btn>
              </span>
            ) : <span style={{ width: 46, flexShrink: 0 }} />}
          </div>
        ))}
        <div style={{ display: 'flex', justifyContent: 'space-between', padding: '14px 0 0' }}>
          <span style={{ font: `500 12px/1 ${SANS}`, color: C.ink }}>Needs altogether</span>
          <Figure value={kr(w.needsTotal)} size={15} weight={600}
                  tone={w.shortfall > 0 ? C.alert : C.ink} />
        </div>
        {w.shortfall > 0 && (
          <div style={{ font: `400 11px/1.6 ${SANS}`, color: C.alert, marginTop: 12 }}>
            This month's income is <strong>{kr(w.shortfall)}</strong> short of covering your needs,
            so the bottom of the list goes unfunded and there is nothing to divide. Savings have to
            cover the gap — or something in the list has to give.
          </div>
        )}
      </Card>

      <Card>
        <Eyebrow tone={C.proj}>The fun fund — what's left to divide</Eyebrow>
        <Figure value={kr(w.fun)} size={34} weight={600} tone={w.fun > 0 ? C.proj : C.mute} />
        <SplitBar parts={w.parts} unclaimed={w.unclaimed} empty={w.fun <= 0} />
        {w.fun <= 0 && (
          <div style={{ font: `400 11px/1.6 ${SANS}`, color: C.mute, marginBottom: 4 }}>
            Nothing reaches the bottom this month, so every share below is worth nothing yet.
            The percentages still stand — they'll divide whatever a better month leaves.
          </div>
        )}
        {w.parts.map((p) => (
          <div key={p.id} style={{ display: 'flex', gap: 10, alignItems: 'flex-end',
                                   padding: '7px 0', borderBottom: `1px solid ${C.line}` }}>
            <span style={{ width: 9, height: 9, borderRadius: 1, background: p.tone,
                           flexShrink: 0, marginBottom: 7 }} />
            <Field type="text" value={val(p, 'name')} onChange={(v) => edit(p.id, 'name', v)}
                   onBlur={() => commit(p, 'name')} />
            <Field value={val(p, 'percent')} onChange={(v) => edit(p.id, 'percent', v)}
                   onBlur={() => commit(p, 'percent')} suffix="%" width="72px" />
            <span style={{ font: `500 13px/1 ${MONO}`, color: C.ink, width: 78, textAlign: 'right',
                           flexShrink: 0, marginBottom: 7, fontVariantNumeric: 'tabular-nums' }}>
              {kr(p.amount)}
            </span>
            <Btn variant="ghost" onClick={() => api.removeSplit(p.id)} title="Remove"
                 style={{ fontSize: 15, lineHeight: 1, paddingBottom: 6 }}>x</Btn>
          </div>
        ))}

        <div style={{ font: `400 11px/1.6 ${SANS}`, color: w.pctSum > 100 ? C.alert : C.mute,
                      padding: '12px 0 16px' }}>
          {w.pctSum > 100
            ? <>Your splits add up to <strong>{fmt(w.pctSum)}%</strong> — more than there is.
               Trim {fmt(w.pctSum - 100)}% somewhere.</>
            : w.unclaimed > 0
              ? <><strong style={{ color: C.ink }}>{fmt(w.unclaimed)}%</strong> ({kr(w.unclaimedAmount)})
                 is still unassigned — the hatched slice above.</>
              : <>Every krone of the leftover has a home.</>}
        </div>

        {w.parts.length < MAX_SPLITS && (
          <div style={{ display: 'flex', gap: 10, alignItems: 'flex-end' }}>
            <Field label="Add a split" type="text" value={name} onChange={setName}
                   placeholder="Travel, guitar…" />
            <Field label="Share" value={pct} onChange={setPct} suffix="%" width="72px" />
            <Btn onClick={add} style={{ padding: '9px 12px' }}>Add</Btn>
          </div>
        )}
      </Card>
    </>
  );
}

/* ── income ────────────────────────────────────────────────── */

function Income({ s, m, api }) {
  const [approved, setApproved] = useState('');
  const [bonus, setBonus] = useState('');
  const [date, setDate] = useState(today());

  const onApproved = (v) => {
    setApproved(v);
    const n = Number(v);
    if (v !== '' && !Number.isNaN(n)) {
      let b = 0;
      for (const t of [...s.tiers].sort((x, y) => x.minApproved - y.minApproved)) if (n >= t.minApproved) b = t.bonus;
      setBonus(String(b));
    }
  };

  const log = () => {
    const a = Number(approved), b = Number(bonus);
    if (approved === '' || Number.isNaN(a) || Number.isNaN(b)) return;
    api.addPayout({ date, approved: a, bonus: b,
      cycleDonations: s.donations.filter((d) => d.date >= s.settings.cycleStart && d.date <= date).length });
    setApproved(''); setBonus(''); setDate(today());
  };

  return (
    <>
      <Card>
        <Eyebrow>This cycle — since {prettyDate(s.settings.cycleStart)}</Eyebrow>
        <div style={{ display: 'flex', alignItems: 'flex-end', gap: 18, marginBottom: 16 }}>
          <div>
            <Figure value={m.cycleDonations} size={44} weight={600} />
            <div style={{ font: `400 10px ${SANS}`, color: C.mute, marginTop: 3 }}>donations</div>
          </div>
          <div style={{ paddingBottom: 4 }}>
            <Figure value={kr(m.cycleDonations * s.settings.perDonation)} size={17} tone={C.gain} />
            <div style={{ font: `400 10px ${SANS}`, color: C.mute, marginTop: 3 }}>already paid, per donation</div>
          </div>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <Btn variant="solid" onClick={api.addDonation} style={{ flex: 1, padding: '13px 14px', fontSize: 13 }}>
            + Log a donation ({s.settings.perDonation} kr)
          </Btn>
          <Btn onClick={api.removeNewestDonation} title="Remove the most recent donation">Undo</Btn>
        </div>
      </Card>

      <Card>
        <Eyebrow tone={C.proj}>Where the bonus lands</Eyebrow>
        <TierLadder tiers={s.tiers} projected={m.projApproved} ceiling={m.cycleDonations} />
        <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap',
                      font: `400 10px/1.6 ${SANS}`, color: C.mute, margin: '10px 0 14px' }}>
          <Key color={C.proj}  label={`Likely — ${m.projApproved} approved`} value={kr(m.projBonus)} />
          <Key color={C.faint} label={`All approved — ${m.cycleDonations}`} value={kr(m.ceilingBonus)} />
        </div>
        {m.next ? (
          <div style={{ borderTop: `1px solid ${C.line}`, paddingTop: 14 }}>
            <div style={{ font: `400 12px/1.6 ${SANS}`, color: C.ink }}>
              <strong>{m.needDonations} more donation{m.needDonations === 1 ? '' : 's'}</strong> should reach
              the {m.next.minApproved}-approved tier, worth <strong style={{ color: C.proj }}>{kr(m.gain)}</strong> more.
            </div>
            <div style={{ font: `400 11px/1.6 ${SANS}`, color: C.mute, marginTop: 8 }}>
              Your next donation is worth{' '}
              <strong style={{ color: m.nextWorth > s.settings.perDonation ? C.proj : C.ink }}>{kr(m.nextWorth)}</strong>
              {m.nextWorth > s.settings.perDonation ? ' — it crosses a tier line.' : ' on its own.'}
            </div>
          </div>
        ) : (
          <div style={{ borderTop: `1px solid ${C.line}`, paddingTop: 14, font: `400 12px/1.6 ${SANS}`, color: C.ink }}>
            Top tier reached. Every further donation is worth its flat {s.settings.perDonation} kr.
          </div>
        )}
      </Card>

      <Card>
        <Eyebrow>Log the blood test payout</Eyebrow>
        <div style={{ font: `400 11px/1.6 ${SANS}`, color: C.mute, marginBottom: 16 }}>
          Do this when the money is actually in your account. It closes this cycle, starts the next one,
          and teaches the app your real approval rate.
        </div>
        <div style={{ display: 'flex', gap: 14, marginBottom: 14 }}>
          <Field label="Date" type="date" value={date} onChange={setDate} />
          <Field label="Approved" value={approved} onChange={onApproved} placeholder="0" width="90px" />
        </div>
        <div style={{ display: 'flex', gap: 14, marginBottom: 18 }}>
          <Field label="Bonus received" value={bonus} onChange={setBonus} suffix="kr" />
          <Field label="Blood test" value={s.settings.perBloodTest} onChange={() => {}} suffix="kr" width="110px" />
        </div>
        <Btn variant="solid" onClick={log} style={{ width: '100%', padding: 12 }}>
          Record {kr(s.settings.perBloodTest + (Number(bonus) || 0))} and start a new cycle
        </Btn>
      </Card>

      {s.payouts.length > 0 && (
        <Card>
          <Eyebrow>Past payouts</Eyebrow>
          {[...s.payouts].reverse().map((p) => (
            <Row key={p.id} left={prettyDate(p.date)} sub={`${p.approved} of ${p.cycleDonations} approved`}
                 right={kr(p.base + p.bonus)} onRemove={() => api.removePayout(p.id)} />
          ))}
          {m.observed !== null && (
            <div style={{ font: `400 11px/1.6 ${SANS}`, color: C.mute, paddingTop: 12 }}>
              Your approval rate across these: <strong style={{ color: C.ink }}>{Math.round(m.observed * 100)}%</strong>.
              Projections now use this instead of a guess.
            </div>
          )}
        </Card>
      )}
    </>
  );
}

/* ── costs ─────────────────────────────────────────────────── */

function Costs({ s, m, api }) {
  const [draft, setDraft] = useState({});
  const [name, setName] = useState('');
  const [amt, setAmt] = useState('');
  const [due, setDue] = useState('1');
  const [sName, setSName] = useState('');
  const [sAmt, setSAmt] = useState('');

  const val = (f, k) => (draft[f.id]?.[k] ?? f[k]);
  const edit = (id, k, v) => setDraft((d) => ({ ...d, [id]: { ...d[id], [k]: v } }));
  const commitEdit = (f, k) => {
    const v = draft[f.id]?.[k];
    if (v === undefined || v === f[k]) return;
    api.saveFixed(f.id, { [k]: k === 'dueDay' ? Math.min(31, Math.max(1, Number(v) || 1)) : v });
  };

  const addFixed = () => {
    if (!name.trim()) return;
    api.addFixed({ name: name.trim(), amount: Number(amt) || 0,
                   dueDay: Math.min(31, Math.max(1, Number(due) || 1)) });
    setName(''); setAmt(''); setDue('1');
  };
  const addSpend = () => {
    const a = Number(sAmt);
    if (!a) return;
    api.addSpend({ amount: a, note: sName.trim() || 'Spending' });
    setSName(''); setSAmt('');
  };

  const monthSpend = s.spend.filter((e) => e.date.slice(0, 7) === m.now);
  const ordered = [...s.fixed].sort((a, b) => a.dueDay - b.dueDay);

  return (
    <>
      <Card>
        <Eyebrow>Fixed every month</Eyebrow>
        <div style={{ font: `400 11px/1.6 ${SANS}`, color: C.mute, marginBottom: 14 }}>
          The day is when it actually leaves your account. Anything dated after today still counts against you —
          it just hasn't gone yet.
        </div>
        {ordered.map((f) => (
          <div key={f.id} style={{ display: 'flex', gap: 10, alignItems: 'flex-end',
                                   padding: '7px 0', borderBottom: `1px solid ${C.line}` }}>
            <Field type="text" value={val(f, 'name')} onChange={(v) => edit(f.id, 'name', v)}
                   onBlur={() => commitEdit(f, 'name')} />
            <Field value={val(f, 'dueDay')} onChange={(v) => edit(f.id, 'dueDay', v)}
                   onBlur={() => commitEdit(f, 'dueDay')} width="52px" />
            <Field value={val(f, 'amount')} onChange={(v) => edit(f.id, 'amount', v)}
                   onBlur={() => commitEdit(f, 'amount')} suffix="kr" width="98px" />
            <Btn variant="ghost" onClick={() => api.removeFixed(f.id)}
                 style={{ fontSize: 15, lineHeight: 1, paddingBottom: 6 }}>x</Btn>
          </div>
        ))}
        <div style={{ display: 'flex', justifyContent: 'space-between', padding: '14px 0 6px' }}>
          <span style={{ font: `500 12px ${SANS}`, color: C.ink }}>Total each month</span>
          <Figure value={kr(m.fixedMonthly)} size={16} weight={600} />
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', paddingBottom: 18 }}>
          <span style={{ font: `400 11px ${SANS}`, color: C.mute }}>Still to go out this month</span>
          <Figure value={kr(m.stillDue)} size={13} tone={C.mute} />
        </div>
        <div style={{ display: 'flex', gap: 10, alignItems: 'flex-end' }}>
          <Field label="Add a cost" type="text" value={name} onChange={setName} placeholder="Gym, phone…" />
          <Field label="Day" value={due} onChange={setDue} width="52px" />
          <Field label="Amount" value={amt} onChange={setAmt} suffix="kr" width="92px" />
          <Btn onClick={addFixed} style={{ padding: '9px 12px' }}>Add</Btn>
        </div>
      </Card>

      <Card>
        <Eyebrow>Everything else — groceries, one-offs</Eyebrow>
        <div style={{ display: 'flex', gap: 12, alignItems: 'flex-end', marginBottom: 18 }}>
          <Field label="What" type="text" value={sName} onChange={setSName} placeholder="Groceries" />
          <Field label="Amount" value={sAmt} onChange={setSAmt} suffix="kr" width="100px" />
          <Btn variant="solid" onClick={addSpend} style={{ padding: '9px 12px' }}>Log</Btn>
        </div>
        {monthSpend.length === 0 ? (
          <div style={{ font: `400 11px/1.6 ${SANS}`, color: C.faint }}>
            Nothing logged this month yet. Every entry here comes straight off the number on the Overview tab.
          </div>
        ) : (
          [...monthSpend].reverse().map((e) => (
            <Row key={e.id} left={e.note} sub={prettyDate(e.date)} right={kr(e.amount)}
                 onRemove={() => api.removeSpend(e.id)} />
          ))
        )}
      </Card>
    </>
  );
}

/* ── setup ─────────────────────────────────────────────────── */

function Setup({ s, m, api }) {
  const [d, setD] = useState({});
  const v = (k) => (d[k] ?? s.settings[k]);
  const commitVal = (k, cast) => {
    if (d[k] === undefined) return;
    api.saveSettings({ [k]: cast ? cast(d[k]) : d[k] });
  };

  return (
    <>
      <Card>
        <Eyebrow>Anchor the numbers to reality</Eyebrow>
        <div style={{ font: `400 11px/1.6 ${SANS}`, color: C.mute, marginBottom: 16 }}>
          The app only knows what you log. Put whatever is in your account today into the starting balance
          so "free to spend" tracks your bank instead of starting from zero.
        </div>
        <div style={{ display: 'flex', gap: 14, marginBottom: 16 }}>
          <Field label="Starting balance" value={v('startBalance')}
                 onChange={(x) => setD({ ...d, startBalance: x })}
                 onBlur={() => commitVal('startBalance', (x) => Number(x) || 0)} suffix="kr" />
          <Field label="Tracking from" type="month" value={v('trackingStart')}
                 onChange={(x) => setD({ ...d, trackingStart: x })}
                 onBlur={() => commitVal('trackingStart')} />
        </div>
        <div style={{ display: 'flex', gap: 14 }}>
          <Field label="Cycle started" type="date" value={v('cycleStart')}
                 onChange={(x) => setD({ ...d, cycleStart: x })} onBlur={() => commitVal('cycleStart')} />
          <Field label="Approval guess" value={Math.round(v('approvalAssumption') * 100)}
                 onChange={(x) => setD({ ...d, approvalAssumption: (Number(x) || 0) / 100 })}
                 onBlur={() => commitVal('approvalAssumption', (x) => Math.min(1, Math.max(0, x)))}
                 suffix="%" width="110px" />
        </div>
        {m.observed !== null && (
          <div style={{ font: `400 10px/1.5 ${SANS}`, color: C.faint, marginTop: 10 }}>
            The guess is currently unused — projections run on your measured {Math.round(m.observed * 100)}% instead.
          </div>
        )}
      </Card>

      <Card>
        <Eyebrow>Money you can count on</Eyebrow>
        <div style={{ font: `400 11px/1.6 ${SANS}`, color: C.mute, marginBottom: 16 }}>
          Support arrives every month on its own, so the app counts it without you logging
          anything. The grocery figure is a rough envelope, not a bill — it reserves the money
          on the Plan tab so the fun fund isn't quietly spending it.
        </div>
        <div style={{ display: 'flex', gap: 14 }}>
          <Field label="Monthly support" value={v('monthlySupport')}
                 onChange={(x) => setD({ ...d, monthlySupport: x })}
                 onBlur={() => commitVal('monthlySupport', (x) => Number(x) || 0)} suffix="kr" />
          <Field label="Groceries, monthly" value={v('groceriesEstimate')}
                 onChange={(x) => setD({ ...d, groceriesEstimate: x })}
                 onBlur={() => commitVal('groceriesEstimate', (x) => Number(x) || 0)} suffix="kr" />
        </div>
      </Card>

      <Card>
        <Eyebrow>Rates in use</Eyebrow>
        <Row left="Per donation" right={kr(s.settings.perDonation)} />
        <Row left="Per blood test" right={kr(s.settings.perBloodTest)} />
        {[...s.tiers].sort((a, b) => a.minApproved - b.minApproved).map((t) => (
          <Row key={t.id} left={`${t.minApproved}+ approved`} right={kr(t.bonus)} />
        ))}
        <div style={{ font: `400 10px/1.6 ${SANS}`, color: C.faint, paddingTop: 12 }}>
          These live in the database now, so changing a rate is a data edit rather than a code change.
          Tell me if the clinic changes them.
        </div>
      </Card>
    </>
  );
}
