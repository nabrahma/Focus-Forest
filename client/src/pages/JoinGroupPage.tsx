import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { groupApi } from '../api';
import { getErrorCode } from '../lib/apiError';
import { Button, Spinner } from '../components/ui';
import PixelTree from '../components/pixel/PixelTree';

type State =
  | { kind: 'joining' }
  | { kind: 'joined'; id: string; name: string }
  | { kind: 'error'; code: string };

const MESSAGES: Record<string, { title: string; body: string }> = {
  INVALID_INVITE_CODE: { title: 'That invite doesn’t exist', body: 'The link may be mistyped, or the squad was deleted.' },
  GROUP_FULL: { title: 'This squad is full', body: 'Squads top out at 5 members, so the invite link is disabled.' },
  ALREADY_MEMBER: { title: 'You’re already in', body: 'You’re a member of this squad already.' },
};

/** Landing page for shared invite links: /join/:code */
export default function JoinGroupPage() {
  const { code = '' } = useParams();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [state, setState] = useState<State>({ kind: 'joining' });
  const fired = useRef(false);

  useEffect(() => {
    if (fired.current) return;
    fired.current = true;
    groupApi
      .join(code.toUpperCase())
      .then(g => {
        qc.invalidateQueries({ queryKey: ['groups'] });
        qc.invalidateQueries({ queryKey: ['leaderboard'] });
        setState({ kind: 'joined', id: g.id, name: g.name });
      })
      .catch(err => setState({ kind: 'error', code: getErrorCode(err) }));
  }, [code, qc]);

  const err = state.kind === 'error' ? MESSAGES[state.code] ?? { title: 'Couldn’t join', body: 'Something went wrong. Try the link again.' } : null;

  return (
    <div className="min-h-[100dvh] flex items-center justify-center p-5">
      <div className="ff-card w-full max-w-[420px] p-6 flex flex-col items-center text-center">
        <div className="ff-screen w-full flex items-end justify-center h-[150px]">
          {state.kind === 'joining' && <PixelTree stage={1} scale={2} />}
          {state.kind === 'joined' && <PixelTree stage={3} glow={2} scale={2} growKey="joined" />}
          {state.kind === 'error' && <PixelTree stage={0} scale={2} animated={false} />}
        </div>
        {state.kind === 'joining' && (
          <div className="flex items-center gap-2 font-pixel text-[18px] mt-6">
            <Spinner /> Joining with code {code.toUpperCase()}…
          </div>
        )}
        {state.kind === 'joined' && (
          <>
            <h1 className="ff-h2 text-[26px] mt-6">Welcome to {state.name}!</h1>
            <p className="text-[14px] text-fog-muted mt-2">You’re on the squad board now. Every tree you grow counts for the team.</p>
            <Button size="lg" className="mt-6" block onClick={() => navigate(`/ranks/squads/${state.id}`, { replace: true })}>
              See your squad
            </Button>
          </>
        )}
        {err && (
          <>
            <h1 className="ff-h2 text-[26px] mt-6">{err.title}</h1>
            <p className="text-[14px] text-fog-muted mt-2">{err.body}</p>
            <Link to="/ranks?tab=squads" className="ff-btn ff-btn-primary ff-btn-lg w-full mt-6">
              Go to squads
            </Link>
          </>
        )}
      </div>
    </div>
  );
}
