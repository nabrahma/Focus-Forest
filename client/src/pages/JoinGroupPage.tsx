import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { groupApi } from '../api';
import { getErrorCode } from '../lib/apiError';
import { Button, Spinner } from '../components/ui';
import Tree from '../components/forest/Tree';
import { LeafBurst } from '../components/forest/Ambient';
import { DesktopScreen, Landscape, Window } from '../components/retro';

type State =
  | { kind: 'joining' }
  | { kind: 'joined'; id: string; name: string }
  | { kind: 'error'; code: string };

const MESSAGES: Record<string, { title: string; body: string }> = {
  INVALID_INVITE_CODE: { title: 'That invite doesn’t exist', body: 'The link may be mistyped, or the group was deleted.' },
  GROUP_FULL: { title: 'This group is full', body: 'Groups top out at 5 members, so the invite link is disabled.' },
  ALREADY_MEMBER: { title: 'You’re already in', body: 'You’re a member of this group already.' },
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
        setState({ kind: 'joined', id: g.id, name: g.name });
      })
      .catch(err => setState({ kind: 'error', code: getErrorCode(err) }));
  }, [code, qc]);

  const err = state.kind === 'error' ? MESSAGES[state.code] ?? { title: 'Couldn’t join', body: 'Something went wrong. Try the link again.' } : null;

  return (
    <DesktopScreen>
      <Window title="Join group" className="w-full max-w-[460px]" bodyClassName="rounded-b-[11px] overflow-hidden">
        <Landscape golden={state.kind === 'joined'} className="h-[210px] border-b-[2.5px] border-ink">
          {state.kind === 'joined' && <LeafBurst />}
          <div className="absolute inset-x-0 bottom-1 flex justify-center">
            {state.kind === 'joining' && <Tree stage={1} size={150} />}
            {state.kind === 'joined' && <Tree stage={3} glow={2} size={170} growKey="joined" />}
            {state.kind === 'error' && <Tree stage={0} bare size={160} animated={false} />}
          </div>
        </Landscape>
        <div className="p-6 text-center flex flex-col items-center">
          {state.kind === 'joining' && (
            <div className="flex items-center gap-2 ff-display font-bold text-[15px]">
              <Spinner /> Joining with code {code.toUpperCase()}…
            </div>
          )}
          {state.kind === 'joined' && (
            <>
              <h1 className="ff-display font-bold text-[22px]">Welcome to {state.name}!</h1>
              <p className="text-[13px] text-ink/60 mt-2">Every session you complete now grows the group forest too.</p>
              <Button size="lg" className="mt-5" block onClick={() => navigate(`/groups?g=${state.id}`, { replace: true })}>
                See the group
              </Button>
            </>
          )}
          {err && (
            <>
              <h1 className="ff-display font-bold text-[22px]">{err.title}</h1>
              <p className="text-[13px] text-ink/60 mt-2">{err.body}</p>
              <Link to="/groups" className="w-full mt-5">
                <Button size="lg" block>
                  Go to groups
                </Button>
              </Link>
            </>
          )}
        </div>
      </Window>
    </DesktopScreen>
  );
}
