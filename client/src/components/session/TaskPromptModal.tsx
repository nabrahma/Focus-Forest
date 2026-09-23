import { useEffect, useRef, useState } from 'react';
import { CornerDownRight, Sparkles } from 'lucide-react';
import { Button, Modal } from '../ui';
import { useSessionStore } from '../../stores/sessionStore';
import { getDurations, growthPreview, variantLabel } from '../../lib/forest';

interface Props {
  open: boolean;
  onClose: () => void;
  onStart: (taskText: string | null) => void;
  starting?: boolean;
}

const MAX = 120;

/** PRD 3.3 — "What do you want to accomplish this session?" (optional). */
export default function TaskPromptModal({ open, onClose, onStart, starting }: Props) {
  const carry = useSessionStore(s => s.carryForwardTask);
  const variant = useSessionStore(s => s.variant);
  const customFocus = useSessionStore(s => s.customFocus);
  const customBreak = useSessionStore(s => s.customBreak);
  const [text, setText] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);
  const { focus } = getDurations({ variant, customFocus, customBreak });

  useEffect(() => {
    if (open) {
      setText(carry ?? '');
      setTimeout(() => inputRef.current?.select(), 80);
    }
  }, [open, carry]);

  const submit = (withTask: boolean) => onStart(withTask ? text.trim() || null : null);

  return (
    <Modal open={open} onClose={onClose} width={540} eyebrow={`Step 2 of 2 · ${variantLabel(variant)}, ${focus} min`} title="What do you want to accomplish?">
      <form
        onSubmit={e => {
          e.preventDefault();
          submit(true);
        }}
      >
        {carry && (
          <div className="inline-flex items-center gap-1.5 ff-chip bg-mustard-soft mb-3">
            <CornerDownRight size={13} /> Carried from last session
          </div>
        )}
        <div className="relative">
          <input
            ref={inputRef}
            data-autofocus
            className="ff-input !h-14 !text-[15px] pr-16"
            placeholder="e.g. Finish Chapter 4 notes"
            value={text}
            maxLength={MAX}
            onChange={e => setText(e.target.value)}
            aria-label="Task for this session"
          />
          <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[11px] text-ink/40 tabular-nums">
            {text.length}/{MAX}
          </span>
        </div>

        <div className="mt-5 flex items-start gap-2.5 bg-mustard-soft border-[2.5px] border-ink rounded-box px-3.5 py-3">
          <Sparkles size={17} className="shrink-0 mt-0.5" />
          <p className="text-[12px] leading-snug">
            Finish it and this session counts <b>1.5×</b> (+{growthPreview(focus, 'completed')} growth) and gives your tree a <b>golden glow</b>.
            Without a task it counts 1.0× (+{growthPreview(focus)}).
          </p>
        </div>

        <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-3 mt-6">
          <Button type="button" variant="secondary" onClick={() => submit(false)} disabled={starting}>
            Skip — just focus
          </Button>
          <Button type="submit" loading={starting} disabled={!text.trim()}>
            Start focusing
          </Button>
        </div>
      </form>
    </Modal>
  );
}
