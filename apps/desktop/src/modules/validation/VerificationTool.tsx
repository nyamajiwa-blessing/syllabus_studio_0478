import { useState } from 'react';

const PAPER = { Name: 'Joanna Okonkwo-Reyes', 'Date of birth': '17/09/2011', Phone: '07700 900318', Postcode: 'NE4 7QB' } as const;
type Key = keyof typeof PAPER;
const KEYS = Object.keys(PAPER) as Key[];

/** 7.5(b): verification checks that data has been entered or copied accurately. */
export function VerificationTool() {
  return (
    <div className="space-y-4">
      <p className="text-sm text-muted">
        Verification checks that data has been entered or copied accurately: that what is in the computer matches the original. It doesn’t check
        that the data is sensible; that is validation.
      </p>
      <div className="grid gap-4 lg:grid-cols-2">
        <DoubleEntry />
        <VisualCheck />
      </div>
    </div>
  );
}

function DoubleEntry() {
  const [first, setFirst] = useState('');
  const [second, setSecond] = useState('');
  const both = first !== '' && second !== '';
  const match = first === second;
  return (
    <section className="space-y-3 rounded-lg border border-line bg-surface p-4">
      <h3 className="font-semibold">Double entry check</h3>
      <p className="text-sm">The data is typed twice, and the computer compares the two copies. If they differ, one of them has a typing mistake.</p>
      <label className="flex flex-col gap-1 text-sm">
        New password
        <input value={first} onChange={(e) => setFirst(e.target.value)} autoComplete="off" spellCheck={false} className="rounded-md border border-line bg-bg px-3 py-1.5 font-code" />
      </label>
      <label className="flex flex-col gap-1 text-sm">
        Type the password again
        <input value={second} onChange={(e) => setSecond(e.target.value)} autoComplete="off" spellCheck={false} className="rounded-md border border-line bg-bg px-3 py-1.5 font-code" />
      </label>
      <p role="status" className={`text-sm font-semibold ${!both ? 'text-muted' : match ? 'text-good' : 'text-bad'}`}>
        {!both ? 'Type in both boxes.' : match ? '✓ The two entries match, so this one is accepted.' : '✗ The two entries are different: re-type them.'}
      </p>
      <p className="text-xs text-muted">If the same mistake is made both times, a double entry check won’t notice it.</p>
    </section>
  );
}

function VisualCheck() {
  const [entered, setEntered] = useState<Record<Key, string>>({ Name: '', 'Date of birth': '', Phone: '', Postcode: '' });
  const [stage, setStage] = useState<'type' | 'confirm' | 'done'>('type');
  const differences = KEYS.filter((k) => entered[k].trim() !== PAPER[k]);

  return (
    <section className="space-y-3 rounded-lg border border-line bg-surface p-4">
      <h3 className="font-semibold">Visual check</h3>
      <p className="text-sm">Copy the paper form into the computer. Then compare what you typed with the original before you submit.</p>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="rounded-md border border-dashed border-line bg-surface-2 p-3 text-sm" aria-label="Paper form">
          <p className="mb-1 text-xs font-bold text-muted uppercase">Paper form</p>
          {KEYS.map((k) => (
            <p key={k}>
              <span className="text-muted">{k}: </span>
              <span className="font-code">{PAPER[k]}</span>
            </p>
          ))}
        </div>
        {stage === 'type' ? (
          <div className="space-y-2">
            {KEYS.map((k) => (
              <label key={k} className="flex flex-col gap-0.5 text-sm">
                {k}
                <input
                  value={entered[k]}
                  onChange={(e) => setEntered((x) => ({ ...x, [k]: e.target.value }))}
                  autoComplete="off"
                  spellCheck={false}
                  className="rounded-md border border-line bg-bg px-2 py-1 font-code"
                />
              </label>
            ))}
          </div>
        ) : (
          <div className="rounded-md border border-line p-3 text-sm" aria-label="What you entered">
            <p className="mb-1 text-xs font-bold text-muted uppercase">On screen: check this matches the paper form</p>
            {KEYS.map((k) => (
              <p key={k} className={stage === 'done' && differences.includes(k) ? 'rounded bg-bad/15' : ''}>
                <span className="text-muted">{k}: </span>
                <span className="font-code">{entered[k] || '(blank)'}</span>
              </p>
            ))}
          </div>
        )}
      </div>
      {stage === 'type' && (
        <button type="button" onClick={() => setStage('confirm')} className="rounded-md bg-accent px-3 py-1.5 text-sm font-semibold text-accent-fg">
          Continue to the confirmation screen
        </button>
      )}
      {stage === 'confirm' && (
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => setStage('done')} className="rounded-md bg-accent px-3 py-1.5 text-sm font-semibold text-accent-fg">
            It all matches: submit
          </button>
          <button type="button" onClick={() => setStage('type')} className="rounded-md border border-line px-3 py-1.5 text-sm">
            Go back and correct it
          </button>
        </div>
      )}
      {stage === 'done' && (
        <div role="status" className="space-y-2 text-sm">
          <p className={`font-semibold ${differences.length ? 'text-bad' : 'text-good'}`}>
            {differences.length === 0
              ? '✓ Submitted, and everything matches the paper form.'
              : `✗ Submitted with ${differences.length} difference${differences.length > 1 ? 's' : ''}: ${differences.join(', ')}. A visual check only works if the person checks carefully.`}
          </p>
          <button
            type="button"
            onClick={() => {
              setStage('type');
              setEntered({ Name: '', 'Date of birth': '', Phone: '', Postcode: '' });
            }}
            className="rounded-md border border-line px-3 py-1.5"
          >
            Try again
          </button>
        </div>
      )}
    </section>
  );
}
