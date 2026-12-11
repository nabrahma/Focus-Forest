import { useEffect, useState } from 'react';
import { Minus, Plus } from 'lucide-react';
import { Button, Modal, Toggle, cx } from '../ui';
import { useSessionStore } from '../../stores/sessionStore';
import { growthPreview, POINTS_PER_TREE } from '../../lib/forest';

/**
 * Timer settings — the presets live on the Focus screen; this holds what they
 * don't cover: a custom length, and Deep Focus.
 */
interface Props {
  open: boolean;
  onClose: () => void;
}

export default function VariantPickerModal({ open, onClose }: Props) {
  const store = useSessionStore();
  const [useCustom, setUseCustom] = useState(store.variant === 'custom');
  const [focus, setFocus] = useState(store.customFocus);
  const [brk, setBrk] = useState(store.customBreak);
  const [strict, setStrict] = useState(store.strictMode);

  useEffect(() => {
    if (!open) return;
    setUseCustom(store.variant === 'custom');
    setFocus(store.customFocus);
    setBrk(store.customBreak);
    setStrict(store.strictMode);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const save = () => {
    store.set({
      customFocus: focus,
      customBreak: brk,
      strictMode: strict,
      ...(useCustom ? { variant: 'custom' as const, alwaysUseVariant: true } : store.variant === 'custom' ? { variant: 'classic' as const } : {}),
    });
    onClose();
  };

  const perSession = growthPreview(focus);
  const toTree = Math.ceil(POINTS_PER_TREE / perSession);

  return (
    <Modal open={open} onClose={onClose} width={500} eyebrow="Timer settings" title="Make it yours">
      <div
        className={cx('rounded-px border-2 p-4 transition-colors', useCustom ? 'border-mint bg-mint/5' : 'border-night-600 bg-night-900')}
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <div className="font-pixel font-semibold text-[18px]">Custom length</div>
            <p className="text-[13px] text-fog-muted mt-1">
              +{perSession} growth a session · {toTree} session{toTree === 1 ? '' : 's'} for a full tree
            </p>
          </div>
          <Toggle checked={useCustom} onChange={setUseCustom} label="Use custom length" />
        </div>
        <div className="flex gap-4 mt-4">
          <Stepper label="Focus" value={focus} min={5} max={180} step={5} onChange={v => { setFocus(v); setUseCustom(true); }} />
          <Stepper label="Break" value={brk} min={1} max={60} step={1} onChange={v => { setBrk(v); setUseCustom(true); }} />
        </div>
      </div>

      <div className="flex items-start justify-between gap-4 rounded-px border-2 border-night-600 bg-night-900 p-4 mt-3">
        <div>
          <div className="font-pixel font-semibold text-[18px]">Deep Focus</div>
          <p className="text-[13px] text-fog-muted mt-1">Leave this tab for more than 10 seconds and the session withers — like putting your phone down.</p>
        </div>
        <Toggle checked={strict} onChange={setStrict} label="Deep Focus" />
      </div>

      <div className="flex justify-end gap-3 mt-6">
        <Button variant="secondary" onClick={onClose}>
          Cancel
        </Button>
        <Button onClick={save} data-autofocus>
          Save
        </Button>
      </div>
    </Modal>
  );
}

function Stepper({ label, value, min, max, step, onChange }: { label: string; value: number; min: number; max: number; step: number; onChange: (v: number) => void }) {
  const clamp = (v: number) => Math.max(min, Math.min(max, v));
  return (
    <div className="flex-1">
      <div className="ff-label mb-2">{label}</div>
      <div className="flex items-center border-2 border-night-500 rounded-px bg-night-800 overflow-hidden">
        <button type="button" className="w-10 h-10 inline-flex items-center justify-center text-fog-muted hover:text-fog hover:bg-night-700 disabled:opacity-30" onClick={() => onChange(clamp(value - step))} disabled={value <= min} aria-label={`Less ${label.toLowerCase()} time`}>
          <Minus size={16} />
        </button>
        <span className="flex-1 text-center ff-num text-[15px]">{value}m</span>
        <button type="button" className="w-10 h-10 inline-flex items-center justify-center text-fog-muted hover:text-fog hover:bg-night-700 disabled:opacity-30" onClick={() => onChange(clamp(value + step))} disabled={value >= max} aria-label={`More ${label.toLowerCase()} time`}>
          <Plus size={16} />
        </button>
      </div>
    </div>
  );
}
