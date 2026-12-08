'use client';
import { useEffect, useState } from 'react';
import { Icon } from '@/components/ui/PixelIcon';
import { setSound, soundOn, sfx } from '@/lib/sound';

export function SoundToggle() {
  const [on, setOn] = useState(false);
  useEffect(() => {
    const sync = () => setOn(soundOn());
    sync();
    window.addEventListener('jobber-sound', sync);
    return () => window.removeEventListener('jobber-sound', sync);
  }, []);
  return (
    <button
      type="button"
      className="grid size-11 place-items-center text-cream-dim hover:text-cream"
      aria-pressed={on}
      aria-label={on ? 'Sound on. Turn sound off' : 'Sound off. Turn sound on'}
      onClick={() => {
        setSound(!on);
        if (!on) sfx.bell();
      }}
    >
      <Icon name={on ? 'soundOn' : 'soundOff'} size={20} />
    </button>
  );
}
