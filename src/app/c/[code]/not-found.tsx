import Link from 'next/link';
import { Icon } from '@/components/ui/PixelIcon';

export default function ChallengeNotFound() {
  return (
    <div className="slab mx-auto mt-10 max-w-md p-6 text-center">
      <p className="poster mb-2 text-4xl">No-show</p>
      <p className="mb-5 text-cream-dim">
        That challenge link doesn&rsquo;t match a finished show. Check it was copied in full, or ask your mate to send it again.
      </p>
      <div className="flex flex-wrap justify-center gap-2">
        <Link href="/play" className="btn btn-primary">
          <Icon name="play" size={16} /> Play today&rsquo;s show
        </Link>
        <Link href="/tape-library" className="btn btn-ghost">
          <Icon name="tape" size={16} /> Tape Library
        </Link>
      </div>
    </div>
  );
}
