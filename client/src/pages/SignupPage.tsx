import { useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { zodResolver } from '@hookform/resolvers/zod';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowRight, Eye, EyeOff, Globe } from 'lucide-react';
import { useAuthStore } from '../stores/authStore';
import AuthLayout from '../components/layout/AuthLayout';
import { Button, Field, Input, cx } from '../components/ui';

const schema = z.object({
  name: z.string().trim().min(2, 'At least 2 characters').max(50, 'Keep it under 50 characters'),
  email: z.string().trim().email('Enter a valid email address'),
  password: z.string().min(8, 'At least 8 characters'),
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
  const navigate = useNavigate();
  const location = useLocation();
  const signup = useAuthStore(s => s.signup);
  const user = useAuthStore(s => s.user);
  const [serverError, setServerError] = useState<string | null>(null);
  const [showPw, setShowPw] = useState(false);
  const from = (location.state as { from?: string } | null)?.from ?? '/dashboard';
  const tz = useMemo(timezoneLabel, []);

  useEffect(() => {
    if (user) navigate(from, { replace: true });
  }, [user, navigate, from]);

  const {
    register,
    handleSubmit,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<FormData>({ resolver: zodResolver(schema) });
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
          : 'Something went wrong. Please try again.'
      );
    }
  };

  return (
    <AuthLayout title="Sign up">
      <div className="ff-label mb-2 hidden sm:block">Create account</div>
      <h1 className="ff-display font-bold text-[21px] sm:text-[28px] leading-[1.1] tracking-[-0.02em]">Plant your first seed</h1>
      <p className="text-[12px] sm:text-[13px] text-ink/60 mt-1.5 sm:mt-2">Free for students. Your first session grows a sprout.</p>

      <AnimatePresence>
        {serverError && (
          <motion.div
            key={serverError}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1, x: [0, -8, 8, -5, 5, 0] }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.4 }}
            className="mt-5 rounded-box border-[2.5px] border-ink bg-orange-soft px-4 py-2.5 text-[13px] font-semibold"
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
          <Input id="email" type="email" autoComplete="email" placeholder="you@college.edu" invalid={!!errors.email} {...register('email')} />
        </Field>

        <Field
          label="Password"
          htmlFor="password"
          error={errors.password?.message}
          right={pw ? <span className={cx('ff-label', score >= 3 ? '!text-leaf' : '')}>{STRENGTH[score]}</span> : undefined}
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
              className="absolute right-1.5 top-1.5 bottom-1.5 w-10 inline-flex items-center justify-center rounded-md text-ink/60 hover:text-ink"
              aria-label={showPw ? 'Hide password' : 'Show password'}
            >
              {showPw ? <EyeOff size={18} /> : <Eye size={18} />}
            </button>
          </div>
          <div className="flex gap-1 pt-2.5" aria-hidden>
            {[0, 1, 2, 3].map(i => (
              <motion.span
                key={i}
                className="h-2 flex-1 rounded-full border-2 border-ink"
                animate={{ backgroundColor: i < score ? (score >= 3 ? '#9DB36E' : '#EAB43E') : '#FCF8F0' }}
              />
            ))}
          </div>
        </Field>

        <div className="flex items-start gap-2 text-[12px] text-ink/60">
          <Globe size={14} className="mt-0.5 shrink-0" />
          <span>
            Your tree resets at midnight in <b className="text-ink">{tz}</b>.
          </span>
        </div>

        <Button type="submit" size="lg" block loading={isSubmitting} className="!mt-5">
          {isSubmitting ? 'Planting…' : <>Create my forest <ArrowRight size={18} /></>}
        </Button>
      </form>

      <div className="mt-4 pt-3.5 border-t-[2.5px] border-dashed border-ink/25 flex items-center justify-between gap-3">
        <span className="text-[12px] sm:text-[13px] text-ink/60">Already growing?</span>
        <Link to="/login" state={location.state} className="ff-link">
          Log in
        </Link>
      </div>
    </AuthLayout>
  );
}
