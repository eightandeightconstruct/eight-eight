'use client';

import { useState } from 'react';
import Image from 'next/image';

export function HeroBannerImage() {
  const [hidden, setHidden] = useState(false);

  if (hidden) return null;

  return (
    <Image
      src="/images/hero-construction.jpg"
      alt="Eight&Eight modern high-rise building under construction at twilight"
      fill
      sizes="100vw"
      loading="eager"
      fetchPriority="high"
      onError={() => setHidden(true)}
      className="object-cover object-[72%_center] transition-opacity duration-500"
    />
  );
}