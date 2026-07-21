import { C, MONO, SANS, fmt, LADDER_MAX, bonusFor, topBonus } from './lib';

export const Card = ({ children, style }) => (
  <div style={{ background: C.card, border: `1px solid ${C.line}`, borderRadius: 3,
                padding: '18px 18px 20px', marginBottom: 14, ...style }}>{children}</div>
);

export const Eyebrow = ({ children, tone }) => (
  <div style={{ font: `500 10px/1 ${SANS}`, letterSpacing: '.13em', textTransform: 'uppercase',
                color: tone || C.mute, marginBottom: 12 }}>{children}</div>
);

export const Figure = ({ value, size = 34, tone = C.ink, weight = 500 }) => (
  <span style={{ font: `${weight} ${size}px/1.05 ${MONO}`, color: tone,
                 fontVariantNumeric: 'tabular-nums', letterSpacing: '-.02em' }}>{value}</span>
);

export const Btn = ({ children, onClick, variant = 'quiet', style, title, disabled }) => {
  const skins = {
    solid: { background: C.ink, color: C.card, border: `1px solid ${C.ink}` },
    quiet: { background: 'transparent', color: C.ink, border: `1px solid ${C.line}` },
    ghost: { background: 'transparent', color: C.mute, border: '1px solid transparent', padding: '6px 8px' },
  };
  return (
    <button type="button" onClick={onClick} title={title} disabled={disabled}
      style={{ font: `500 12px/1 ${SANS}`, letterSpacing: '.02em', padding: '9px 14px', borderRadius: 2,
               cursor: disabled ? 'default' : 'pointer', opacity: disabled ? 0.45 : 1,
               transition: 'background .12s, color .12s', ...skins[variant], ...style }}>
      {children}
    </button>
  );
};

export const Field = ({ label, value, onChange, onBlur, type = 'number', suffix, width, placeholder }) => (
  <label style={{ display: 'block', flex: width ? `0 0 ${width}` : '1 1 0', minWidth: 0 }}>
    {label && (
      <div style={{ font: `500 9px/1 ${SANS}`, letterSpacing: '.12em', textTransform: 'uppercase',
                    color: C.faint, marginBottom: 6 }}>{label}</div>
    )}
    <div style={{ display: 'flex', alignItems: 'baseline', gap: 5,
                  borderBottom: `1px solid ${C.line}`, paddingBottom: 5 }}>
      <input type={type} inputMode={type === 'number' ? 'decimal' : undefined}
        value={value} placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)} onBlur={onBlur}
        style={{ font: `500 15px/1.2 ${MONO}`, color: C.ink, background: 'transparent', border: 'none',
                 outline: 'none', width: '100%', minWidth: 0, padding: 0, fontVariantNumeric: 'tabular-nums' }} />
      {suffix && <span style={{ font: `400 11px/1 ${SANS}`, color: C.faint, flexShrink: 0 }}>{suffix}</span>}
    </div>
  </label>
);

export const Row = ({ left, right, sub, tone, onRemove }) => (
  <div style={{ display: 'flex', alignItems: 'baseline', gap: 10, padding: '9px 0',
                borderBottom: `1px solid ${C.line}` }}>
    <div style={{ flex: 1, minWidth: 0 }}>
      <div style={{ font: `400 13px/1.3 ${SANS}`, color: C.ink, overflow: 'hidden',
                    textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{left}</div>
      {sub && <div style={{ font: `400 10px/1.3 ${SANS}`, color: C.faint, marginTop: 2 }}>{sub}</div>}
    </div>
    <div style={{ font: `500 13px/1 ${MONO}`, color: tone || C.ink,
                  fontVariantNumeric: 'tabular-nums', flexShrink: 0 }}>{right}</div>
    {onRemove && <Btn variant="ghost" onClick={onRemove} title="Remove"
                      style={{ flexShrink: 0, fontSize: 15, lineHeight: 1 }}>x</Btn>}
  </div>
);

export const Key = ({ color, label, value, outline, hatch }) => (
  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
    <span style={{ width: 9, height: 9, borderRadius: 1,
      background: hatch ? `repeating-linear-gradient(45deg, ${color} 0 2px, ${C.card} 2px 4px)`
                        : (outline ? C.card : color),
      border: outline || hatch ? `1px solid ${outline ? C.line : color}` : 'none' }} />
    {label} <span style={{ font: `500 10px ${MONO}`, color: C.ink }}>{value}</span>
  </span>
);

/* The tier ladder, drawn to scale so the size of each cliff is visible. */
export function TierLadder({ tiers, projected, ceiling }) {
  const W = 360, H = 132, padL = 6, padR = 6, padT = 14, padB = 22;
  const top = topBonus(tiers);
  const sorted = [...tiers].sort((a, b) => a.minApproved - b.minApproved);
  const x = (n) => padL + (Math.min(n, LADDER_MAX) / LADDER_MAX) * (W - padL - padR);
  const y = (v) => H - padB - (v / top) * (H - padB - padT);

  let d = `M ${x(0)} ${y(0)}`, prev = 0;
  for (const t of sorted) {
    d += ` L ${x(t.minApproved)} ${y(prev)} L ${x(t.minApproved)} ${y(t.bonus)}`;
    prev = t.bonus;
  }
  d += ` L ${x(LADDER_MAX)} ${y(prev)}`;

  return (
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{ display: 'block', overflow: 'visible' }}
         role="img" aria-label={`Bonus ladder, ${projected} approved donations projected`}>
      <line x1={padL} y1={H - padB} x2={W - padR} y2={H - padB} stroke={C.line} strokeWidth="1" />
      <path d={d} fill="none" stroke={C.ink} strokeWidth="1.75" strokeLinejoin="miter" />
      {ceiling > projected && (
        <line x1={x(ceiling)} y1={padT - 8} x2={x(ceiling)} y2={H - padB}
              stroke={C.faint} strokeWidth="1.5" strokeDasharray="3 3" />
      )}
      <line x1={x(projected)} y1={padT - 8} x2={x(projected)} y2={H - padB} stroke={C.proj} strokeWidth="1.5" />
      <circle cx={x(projected)} cy={y(bonusFor(tiers, projected))} r="4" fill={C.proj} />
      {sorted.map((t) => (
        <text key={t.id} x={x(t.minApproved)} y={H - padB + 12} textAnchor="middle"
              style={{ font: `500 8.5px ${MONO}`, fill: C.faint }}>{t.minApproved}</text>
      ))}
      {sorted.map((t) => (
        <text key={`b${t.id}`} x={x(t.minApproved) + 4} y={y(t.bonus) - 4}
              style={{ font: `500 8.5px ${MONO}`, fill: C.mute }}>{fmt(t.bonus)}</text>
      ))}
    </svg>
  );
}

/* When money actually leaves the account across the month. */
export function MonthStrip({ fixed, day, dim }) {
  const W = 360, H = 62, pad = 8, base = H - 18;
  const x = (d) => pad + ((d - 1) / Math.max(1, dim - 1)) * (W - pad * 2);
  const maxAmt = Math.max(...fixed.map((f) => Number(f.amount) || 0), 1);
  const h = (a) => Math.max(3, (a / maxAmt) * (base - 10));

  return (
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{ display: 'block', overflow: 'visible' }}
         role="img" aria-label="Fixed costs across the month">
      <line x1={pad} y1={base} x2={W - pad} y2={base} stroke={C.line} strokeWidth="1" />
      {fixed.filter((f) => Number(f.amount) > 0).map((f) => {
        const paid = f.dueDay <= day;
        return <rect key={f.id} x={x(f.dueDay) - 3.5} y={base - h(Number(f.amount))}
                     width="7" height={h(Number(f.amount))}
                     fill={paid ? C.ink : C.card} stroke={paid ? C.ink : C.mute} strokeWidth="1" />;
      })}
      <line x1={x(day)} y1={4} x2={x(day)} y2={base + 4} stroke={C.proj} strokeWidth="1.5" />
      <text x={x(day)} y={H - 4} textAnchor="middle" style={{ font: `500 8.5px ${MONO}`, fill: C.proj }}>today</text>
      <text x={pad} y={H - 4} style={{ font: `500 8.5px ${MONO}`, fill: C.faint }}>1</text>
      <text x={W - pad} y={H - 4} textAnchor="end" style={{ font: `500 8.5px ${MONO}`, fill: C.faint }}>{dim}</text>
    </svg>
  );
}
