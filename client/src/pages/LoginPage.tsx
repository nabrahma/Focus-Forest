import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { zodResolver } from '@hookform/resolvers/zod';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowRight, Eye, EyeOff } from 'lucide-react';
import { useAuthStore } from '../stores/authStore';
import AuthLayout from '../components/layout/AuthLayout';
import DevModeEntry from '../components/layout/DevModeEntry';
import { Button, Field, Input } from '../components/ui';

const schema = z.object({
  email: z.string().trim().email('Enter a valid email address'),
  password: z.string().min(1, 'Enter your password'),
});
type FormData = z.infer<typeof schema>;

export default function LoginPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const login = useAuthStore(s => s.login);
  const user = useAuthStore(s => s.user);
  const [serverError, setServerError] = useState<string | null>(null);
  const [showPw, setShowPw] = useState(false);

  // Return to the page that bounced us here (e.g. an invite link).
  const from = (location.state as { from?: string } | null)?.from ?? '/';

  useEffect(() => {
    if (user) navigate(from, { replace: true });
  }, [user, navigate, from]);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<FormData>({ resolver: zodResolver(schema) });

  const onSubmit = async (data: FormData) => {
    setServerError(null);
    try {
      await login(data.email, data.password);
    } catch (err: any) {
      const status = err?.response?.status;
      setServerError(
        status === 401
          ? 'That email and password don’t match. Try again.'
          : status === 429
          ? 'Too many attempts. Wait a few minutes and try again.'
          : !err?.response
          ? 'Can’t reach FocusForest. Check your connection.'
          : 'We couldn’t sign you in. Check your connection and try again.'
      );
    }
  };

  return (
    <AuthLayout title="Log in">
      <div className="ff-label mb-2 hidden sm:block">Welcome back</div>
      <h1 className="ff-title">Log in to your forest</h1>
      <p className="text-[14px] text-ink-muted mt-2">Your tree for today is waiting to grow.</p>

      <AnimatePresence>
        {serverError && (
          <motion.div
            key={serverError}
            initial={{ opacity: 0, x: 0 }}
            animate={{ opacity: 1, x: [0, -8, 8, -5, 5, 0] }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.4 }}
            className="mt-5 border-[3px] border-ink bg-lime px-4 py-2.5 text-[15px] text-cobalt"
            role="alert"
          >
            {serverError}
          </motion.div>
        )}
      </AnimatePresence>

      <form onSubmit={handleSubmit(onSubmit)} noValidate className="mt-5 space-y-4">
        <Field label="Email" htmlFor="email" error={errors.email?.message}>
          <Input id="email" type="email" autoComplete="email" placeholder="you@example.com" invalid={!!errors.email} {...register('email')} />
        </Field>

        <Field label="Password" htmlFor="password" error={errors.password?.message}>
          <div className="relative">
            <Input
              id="password"
              type={showPw ? 'text' : 'password'}
              autoComplete="current-password"
              placeholder="Your password"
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
        </Field>

        <Button type="submit" size="lg" block loading={isSubmitting} className="!mt-6">
          {isSubmitting ? 'Entering the forest…' : <>Log in <ArrowRight size={18} /></>}
        </Button>
      </form>

      <div className="mt-5 pt-4 border-t-[3px] border-ink">
        <div className="flex items-center justify-between gap-3">
          <span className="text-[13px] text-ink-muted">New to FocusForest?</span>
          <Link to="/signup" state={location.state} className="ff-link">
            Create an account
          </Link>
        </div>
        <Button
          variant="secondary"
          block
          className="mt-3"
          onClick={async () => {
            await useAuthStore.getState().enterGuest();
            navigate('/', { replace: true });
          }}
        >
          Just start focusing, no account needed
        </Button>
      </div>
      <DevModeEntry />
    </AuthLayout>
  );
}
