import { Link } from 'react-router-dom';
import Tree from '../components/forest/Tree';
import { Button } from '../components/ui';
import { DesktopScreen, Landscape, Window } from '../components/retro';

export default function NotFoundPage() {
  return (
    <DesktopScreen>
      <Window title="Page not found" className="w-full max-w-[520px]" bodyClassName="rounded-b-[11px] overflow-hidden">
        <Landscape className="h-[230px] border-b-[2.5px] border-ink">
          <div className="absolute inset-x-0 bottom-1 flex justify-center">
            <Tree stage={0} bare size={190} animated={false} />
          </div>
          <div className="absolute left-4 top-3 ff-display font-bold text-[64px] leading-none text-cream" style={{ WebkitTextStroke: '2.5px #1E1E1C' }}>
            404
          </div>
        </Landscape>
        <div className="p-6 text-center">
          <h1 className="ff-display font-bold text-[22px]">Nothing grows here</h1>
          <p className="text-[13px] text-ink/60 mt-2">This patch of the forest doesn’t exist. Let’s get you back to your tree.</p>
          <Link to="/dashboard" className="inline-block mt-5">
            <Button size="lg">Back to my tree</Button>
          </Link>
        </div>
      </Window>
    </DesktopScreen>
  );
}
