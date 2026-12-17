import { useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { zodResolver } from '@hookform/resolvers/zod';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowRight, Eye, EyeOff, Globe } from 'lucide-react';
import { useAuthStore } from '../stores/authStore';
import AuthLayout from '../components/layout/AuthLayout';
import { isGuest } from '../lib/guest';
import { Button, Field, Input, cx } from '../components/ui';

const schema = z.object({
  name: z.string().trim().min(2, 'At least 2 characters').max(50, 'Keep it under 50 characters'),
  email: z.string().trim().email('Enter a valid email address'),
  password: z.string().min(8, 'At least 8 characters'),
  over13: z.boolean().refine(v => v, 'You need to be 13 or older'),
});
type FormData = z.infer<typeof schema>;

function strength(pw: string) {
  let score = 0;
  if (pw.length >= 8) score++;
  if (pw.length >= 12) score++;
  if (/[A-Z]/.test(pw) && /[a-z]/.test(pw)) score++;
  if (/\d/.test(pw) || /[^A-Za-z0-9]/.test(pw)) score++;
  return score; // 0–4
}
const STRENGTH = ['Too short', 'Seedling', 'Sprouting', 'Sturdy', 'Mighty oak'];

function timezoneLabel() {
  const offset = -new Date().getTimezoneOffset();
  const sign = offset >= 0 ? '+' : '−';
  const h = Math.floor(Math.abs(offset) / 60);
  const m = Math.abs(offset) % 60;
  let zone = '';
  try {
    zone = Intl.DateTimeFormat().resolvedOptions().timeZone.replace(/_/g, ' ');
  } catch {
    /* older browsers */
  }
  return `${zone ? `${zone} · ` : ''}UTC${sign}${h}${m ? `:${String(m).padStart(2, '0')}` : ''}`;
}

export default function SignupPage() {
  const guest = isGuest();
  const navigate = useNavigate();
  const location = useLocation();
  const signup = useAuthStore(s => s.signup);
  const user = useAuthStore(s => s.user);
  const [serverError, setServerError] = useState<string | null>(null);
  const [showPw, setShowPw] = useState(false);
  const from = (location.state as { from?: string } | null)?.from ?? '/';
  const tz = useMemo(timezoneLabel, []);

  useEffect(() => {
    if (user) navigate(from, { replace: true });
  }, [user, navigate, from]);

  const {
    register,
    handleSubmit,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<FormData>({ resolver: zodResolver(schema), defaultValues: { over13: false } });
  const pw = watch('password') ?? '';
  const score = strength(pw);

  const onSubmit = async (data: FormData) => {
    setServerError(null);
    try {
      await signup(data.email, data.password, data.name);
    } catch (err: any) {
      const code = err?.response?.data?.error?.code;
      const status = err?.response?.status;
      setServerError(
        code === 'EMAIL_TAKEN' || status === 409
          ? 'That email already has a forest. Log in instead?'
          : status === 429
          ? 'Too many sign-ups from this network. Try again in a bit.'
          : !err?.response
          ? 'Can’t reach FocusForest. Check your connection.'
          : 'We couldn’t create your account. Check your connection and try again.'
      );
    }
  };

  return (
    <AuthLayout title="Sign up">
      <div className="ff-label mb-2 hidden sm:block">Create account</div>
      <h1 className="ff-title">{guest ? 'Save your island' : 'Plant your first seed'}</h1>
      <p className="text-[14px] text-ink-muted mt-2">
        {guest ? 'Keep your trees, story and builds, and open them on any device.' : 'Free, and your first session grows a sprout.'}
      </p>

      <AnimatePresence>
        {serverError && (
          <motion.div
            key={serverError}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1, x: [0, -8, 8, -5, 5, 0] }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.4 }}
            className="mt-5 border-[3px] border-ink bg-lime px-4 py-2.5 text-[15px] text-cobalt"
            role="alert"
          >
            {serverError}{' '}
            {serverError.includes('Log in') && (
              <Link to="/login" className="underline font-bold">
                Log in
              </Link>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      <form onSubmit={handleSubmit(onSubmit)} noValidate className="mt-4 space-y-3.5">
        <Field label="Your name" htmlFor="name" error={errors.name?.message}>
          <Input id="name" autoComplete="name" placeholder="How your group will see you" invalid={!!errors.name} {...register('name')} />
        </Field>

        <Field label="Email" htmlFor="email" error={errors.email?.message}>
          <Input id="email" type="email" autoComplete="email" placeholder="you@example.com" invalid={!!errors.email} {...register('email')} />
        </Field>

        <Field
          label="Password"
          htmlFor="password"
          error={errors.password?.message}
          right={pw ? <span className={cx('ff-label', score >= 3 ? '!text-cobalt' : '')}>{STRENGTH[score]}</span> : undefined}
        >
          <div className="relative">
            <Input
              id="password"
              type={showPw ? 'text' : 'password'}
              autoComplete="new-password"
              placeholder="At least 8 characters"
              className="pr-12"
              invalid={!!errors.password}
              {...register('password')}
            />
            <button
              type="button"
              onClick={() => setShowPw(v => !v)}
              className="absolute right-1.5 top-1.5 bottom-1.5 w-10 inline-flex items-center justify-center text-ink-muted hover:text-ink"
              aria-label={showPw ? 'Hide password' : 'Show password'}
            >
              {showPw ? <EyeOff size={18} /> : <Eye size={18} />}
            </button>
          </div>
          <div className="flex gap-1 pt-2.5" aria-hidden>
            {[0, 1, 2, 3].map(i => (
              <motion.span
                key={i}
                className="h-2 flex-1 rounded-[2px]"
                animate={{ backgroundColor: i < score ? (score >= 3 ? '#30E1B9' : '#F9C22B') : '#242D31' }}
              />
            ))}
          </div>
        </Field>

        <div className="flex items-start gap-2 text-[12px] text-ink-muted">
          <Globe size={14} className="mt-0.5 shrink-0" />
          <span>
            Your tree resets at midnight in <b className="text-ink">{tz}</b>.
          </span>
        </div>

        <label className="flex items-start gap-2.5 text-[14px] cursor-pointer">
          <input type="checkbox" className="mt-1 w-5 h-5 accent-[#2244F2]" {...register('over13')} />
          <span>
            I’m 13 or older. My island is private until I choose to show it on the boards.
            {errors.over13 && <span className="block text-cobalt text-[13px] mt-1">{errors.over13.message}</span>}
          </span>
        </label>

        <Button type="submit" size="lg" block loading={isSubmitting} className="!mt-5">
          {isSubmitting ? 'Planting…' : <>Create my forest <ArrowRight size={18} /></>}
        </Button>
      </form>

      <div className="mt-4 pt-3.5 border-t-[3px] border-ink flex items-center justify-between gap-3">
        <span className="text-[13px] text-ink-muted">Already growing?</span>
        <Link to="/login" state={location.state} className="ff-link">
          Log in
        </Link>
      </div>
    </AuthLayout>
  );
}
