import { useEffect, useRef, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import { Check, Copy, Link2 } from 'lucide-react';
import toast from 'react-hot-toast';
import { groupApi } from '../../api';
import { getErrorCode } from '../../lib/apiError';
import { Button, Field, Input, Modal, cx } from '../ui';
import Tree from '../forest/Tree';
import type { Group } from '../../types';

export function inviteLink(code: string) {
  return `${window.location.origin}/join/${code}`;
}

export function useCopy() {
  const [copied, setCopied] = useState<string | null>(null);
  const copy = async (text: string, label = 'Copied') => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(text);
      toast.success(label);
      setTimeout(() => setCopied(c => (c === text ? null : c)), 1800);
    } catch {
      toast.error('Couldn’t copy — select it and copy manually.');
    }
  };
  return { copied, copy };
}

// ── Create ────────────────────────────────────────────────────────────────────
export function CreateGroupModal({ open, onClose, onCreated }: { open: boolean; onClose: () => void; onCreated: (g: Group) => void }) {
  const qc = useQueryClient();
  const [name, setName] = useState('');
  const [created, setCreated] = useState<Group | null>(null);
  const { copied, copy } = useCopy();

  useEffect(() => {
    if (open) {
      setName('');
      setCreated(null);
    }
  }, [open]);

  const create = useMutation({
    mutationFn: () => groupApi.create(name.trim()),
    onSuccess: g => {
      setCreated(g);
      qc.invalidateQueries({ queryKey: ['groups'] });
      qc.invalidateQueries({ queryKey: ['leaderboard'] });
      onCreated(g);
    },
    onError: () => toast.error('Could not create the group. Try again.'),
  });

  return (
    <Modal open={open} onClose={onClose} width={480} eyebrow="New group" title={created ? 'Your group is ready' : 'Create a group'}>
      {!created ? (
        <form
          onSubmit={e => {
            e.preventDefault();
            if (name.trim()) create.mutate();
          }}
          className="space-y-5"
        >
          <Field label="Group name" htmlFor="gname" hint="Up to 5 people, including you.">
            <Input id="gname" data-autofocus maxLength={50} placeholder="e.g. The Pine Nuts" value={name} onChange={e => setName(e.target.value)} />
          </Field>
          <div className="flex justify-end gap-3">
            <Button type="button" variant="secondary" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" loading={create.isPending} disabled={!name.trim()}>
              Create group
            </Button>
          </div>
        </form>
      ) : (
        <div className="flex flex-col items-center text-center">
          <Tree stage={1} size={130} growKey="new" />
          <p className="text-[13px] text-ink/60 mt-1">Share this code or link. It stops working once 5 members have joined.</p>
          <InviteCode code={created.inviteCode} />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 w-full mt-5">
            <Button variant="secondary" icon={copied === inviteLink(created.inviteCode) ? <Check size={16} /> : <Link2 size={16} />} onClick={() => copy(inviteLink(created.inviteCode), 'Invite link copied')}>
              Copy link
            </Button>
            <Button onClick={onClose}>Done</Button>
          </div>
        </div>
      )}
    </Modal>
  );
}

/** The 6-character join code, big and tappable. */
export function InviteCode({ code, disabled }: { code: string; disabled?: boolean }) {
  const { copied, copy } = useCopy();
  return (
    <button
      onClick={() => !disabled && copy(code, 'Code copied')}
      disabled={disabled}
      className={cx('group mt-3 flex items-center gap-1.5', disabled && 'opacity-40 cursor-not-allowed')}
      aria-label={`Invite code ${code.split('').join(' ')}. Copy.`}
    >
      {code.split('').map((ch, i) => (
        <motion.span
          key={i}
          initial={{ y: 10, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          transition={{ delay: i * 0.05 }}
          className="w-9 h-11 sm:w-10 sm:h-12 border-[2.5px] border-ink rounded-lg bg-panel inline-flex items-center justify-center font-mono font-bold text-[20px] sm:text-[22px]"
          style={{ boxShadow: 'var(--shadow-neo-sm)' }}
        >
          {ch}
        </motion.span>
      ))}
      {!disabled && (
        <span className="ml-1 w-8 h-11 sm:h-12 inline-flex items-center justify-center text-ink/50 group-hover:text-ink">
          {copied === code ? <Check size={20} /> : <Copy size={20} />}
        </span>
      )}
    </button>
  );
}

// ── Join ─────────────────────────────────────────────────────────────────────
const JOIN_ERRORS: Record<string, string> = {
  INVALID_INVITE_CODE: 'No group uses that code. Check it with whoever invited you.',
  GROUP_FULL: 'That group already has 5 members.',
  ALREADY_MEMBER: 'You’re already in that group.',
};

export function JoinGroupModal({ open, onClose, onJoined }: { open: boolean; onClose: () => void; onJoined: (groupId: string) => void }) {
  const qc = useQueryClient();
  const [chars, setChars] = useState<string[]>(Array(6).fill(''));
  const [error, setError] = useState<string | null>(null);
  const refs = useRef<(HTMLInputElement | null)[]>([]);
  const code = chars.join('');

  useEffect(() => {
    if (open) {
      setChars(Array(6).fill(''));
      setError(null);
      setTimeout(() => refs.current[0]?.focus(), 80);
    }
  }, [open]);

  const join = useMutation({
    mutationFn: () => groupApi.join(code),
    onSuccess: g => {
      qc.invalidateQueries({ queryKey: ['groups'] });
      qc.invalidateQueries({ queryKey: ['leaderboard'] });
      toast.success(`Welcome to ${g.name}!`);
      onJoined(g.id);
      onClose();
    },
    onError: err => setError(JOIN_ERRORS[getErrorCode(err)] ?? 'Could not join. Try again.'),
  });

  const setAt = (i: number, v: string) => {
    const clean = v.toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (clean.length > 1) {
      // Pasted a whole code.
      const next = clean.slice(0, 6).split('');
      setChars(Array.from({ length: 6 }, (_, k) => next[k] ?? ''));
      refs.current[Math.min(5, next.length)]?.focus();
      return;
    }
    setChars(c => c.map((x, k) => (k === i ? clean : x)));
    setError(null);
    if (clean && i < 5) refs.current[i + 1]?.focus();
  };

  return (
    <Modal open={open} onClose={onClose} width={480} eyebrow="Join a group" title="Enter the invite code">
      <form
        onSubmit={e => {
          e.preventDefault();
          if (code.length === 6) join.mutate();
        }}
      >
        <div className="flex justify-between gap-1.5 sm:gap-2">
          {chars.map((ch, i) => (
            <input
              key={i}
              ref={el => (refs.current[i] = el)}
              value={ch}
              onChange={e => setAt(i, e.target.value)}
              onKeyDown={e => {
                if (e.key === 'Backspace' && !ch && i > 0) refs.current[i - 1]?.focus();
              }}
              inputMode="text"
              autoCapitalize="characters"
              maxLength={6}
              aria-label={`Character ${i + 1}`}
              className={cx(
                'w-full h-14 sm:h-16 text-center font-mono font-bold text-[24px] border-[2.5px] rounded-box bg-panel outline-none transition-shadow focus:shadow-[var(--shadow-neo)] focus:bg-teal-soft',
                error ? 'border-[var(--red)]' : 'border-ink'
              )}
            />
          ))}
        </div>
        {error && (
          <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1, x: [0, -6, 6, 0] }} className="text-[12px] font-semibold text-[#B23A20] mt-3" role="alert">
            {error}
          </motion.p>
        )}
        <div className="flex justify-end gap-3 mt-6">
          <Button type="button" variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" loading={join.isPending} disabled={code.length !== 6}>
            Join group
          </Button>
        </div>
      </form>
    </Modal>
  );
}

// ── Confirm ──────────────────────────────────────────────────────────────────
export function ConfirmModal({
  open, title, body, confirmLabel, danger, loading, onConfirm, onClose,
}: { open: boolean; title: string; body: React.ReactNode; confirmLabel: string; danger?: boolean; loading?: boolean; onConfirm: () => void; onClose: () => void }) {
  return (
    <Modal open={open} onClose={onClose} width={440} eyebrow="Please confirm" title={title}>
      <div className="text-[13px] text-ink/65">{body}</div>
      <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-3 mt-6">
        <Button variant="secondary" onClick={onClose} data-autofocus>
          Cancel
        </Button>
        <Button variant={danger ? 'danger' : 'primary'} loading={loading} onClick={onConfirm}>
          {confirmLabel}
        </Button>
      </div>
    </Modal>
  );
}
