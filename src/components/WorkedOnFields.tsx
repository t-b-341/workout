'use client';

import { useState } from 'react';
import { setCustomTechnique, useCustomTechniques } from '@/lib/customTechniques';
import {
  builtInTechniques,
  cleanTechniqueName,
  GI_STYLES,
  TECHNIQUE_GROUPS,
  techniqueTypesFor,
  toggleTechnique,
  toggleTechniqueType,
  type ClassDetails,
  type DetailedArt,
} from '@/lib/martialArts';

const chip = (on: boolean) =>
  `min-h-11 rounded-xl border px-3 text-sm transition-colors ${
    on ? 'bg-amber-500/15 border-amber-500/60 text-amber-100' : 'bg-zinc-950 border-zinc-800 text-zinc-300'
  }`;

/** What a BJJ or Wrestling class covered: gi, positions with technique types, or techniques (task 035). */
export function WorkedOnFields({
  art,
  value,
  onChange,
}: {
  art: DetailedArt;
  value: ClassDetails;
  onChange: (patch: ClassDetails) => void;
}) {
  const custom = useCustomTechniques(art);
  const [draft, setDraft] = useState('');
  const [removing, setRemoving] = useState(false);
  const workedOn = value.workedOn ?? [];
  const picked = (name: string) => workedOn.some((t) => t.name === name);
  const builtIn = builtInTechniques(art);
  // A picked one that was since removed still needs a button to unpick it.
  const added = [...new Set([...custom, ...workedOn.map((t) => t.name)])].filter((name) => !builtIn.includes(name));
  const noun = art === 'bjj' ? 'position' : 'technique';

  const toggle = (name: string) => onChange({ workedOn: toggleTechnique(art, workedOn, name) });

  function add() {
    const name = cleanTechniqueName(draft, [...builtIn, ...added]);
    if (!name) return;
    if (!builtIn.includes(name) && !custom.includes(name)) void setCustomTechnique(art, name, true);
    if (!picked(name)) toggle(name);
    setDraft('');
  }

  function remove(name: string) {
    void setCustomTechnique(art, name, false);
    if (picked(name)) toggle(name);
    if (custom.every((x) => x === name)) setRemoving(false);
  }

  const chips = (names: readonly string[]) => (
    <div className="flex flex-wrap gap-2">
      {names.map((name) => (
        <button key={name} type="button" aria-pressed={picked(name)} onClick={() => toggle(name)} className={chip(picked(name))}>
          {name}
        </button>
      ))}
    </div>
  );

  return (
    <div className="space-y-3">
      {art === 'bjj' && (
        <div role="group" aria-label="Gi or No-Gi" className="grid grid-cols-2 gap-2">
          {GI_STYLES.map(({ id, label }) => (
            <button
              key={id}
              type="button"
              aria-pressed={value.giStyle === id}
              onClick={() => onChange({ giStyle: id })}
              className={chip(value.giStyle === id)}
            >
              {label}
            </button>
          ))}
        </div>
      )}

      <div className="text-xs text-zinc-500">Worked on (optional)</div>
      {TECHNIQUE_GROUPS[art].map((group) => (
        <div key={group.title} className="space-y-1.5">
          <div className="text-xs uppercase tracking-wider text-zinc-500">{group.title}</div>
          {chips(group.names)}
        </div>
      ))}
      {added.length > 0 && (
        <div className="space-y-1.5">
          <div className="text-xs uppercase tracking-wider text-zinc-500">Added by you</div>
          {removing ? (
            <div className="flex flex-wrap gap-2">
              {custom.map((name) => (
                <button
                  key={name}
                  type="button"
                  aria-label={`Remove ${name}`}
                  onClick={() => remove(name)}
                  className="min-h-11 rounded-xl border border-rose-800 bg-rose-950/40 px-3 text-sm text-rose-200"
                >
                  {name} ×
                </button>
              ))}
            </div>
          ) : (
            chips(added)
          )}
          {custom.length > 0 && (
            <button
              type="button"
              onClick={() => setRemoving((v) => !v)}
              className="min-h-11 text-zinc-500 underline underline-offset-2"
            >
              <span className="text-xs">{removing ? 'Done removing' : 'Remove added'}</span>
            </button>
          )}
        </div>
      )}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          add();
        }}
        className="flex gap-2"
      >
        <input
          aria-label={`Add a ${noun}`}
          placeholder={`Add your own ${noun}`}
          value={draft}
          maxLength={40}
          onChange={(e) => setDraft(e.target.value)}
          className="h-11 min-w-0 flex-1 rounded-xl border border-zinc-800 bg-zinc-950 px-3 text-zinc-200"
        />
        <button
          type="submit"
          disabled={!draft.trim()}
          className="h-11 shrink-0 rounded-xl border border-zinc-700 bg-zinc-800 px-4 text-sm text-zinc-100 disabled:opacity-50"
        >
          Add
        </button>
      </form>

      {art === 'bjj' &&
        workedOn.map((t) => (
          <div key={t.name} role="group" aria-label={`${t.name} techniques`} className="space-y-1.5 border-t border-zinc-800 pt-3">
            <div className="text-sm font-medium text-zinc-200">{t.name}</div>
            <div className="flex flex-wrap gap-2">
              {techniqueTypesFor(t.name).map((type) => (
                <button
                  key={type}
                  type="button"
                  aria-pressed={t.types.includes(type)}
                  onClick={() => onChange({ workedOn: toggleTechniqueType(workedOn, t.name, type) })}
                  className={chip(t.types.includes(type))}
                >
                  {type}
                </button>
              ))}
            </div>
          </div>
        ))}
    </div>
  );
}
