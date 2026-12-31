'use client';

import { useState } from 'react';
import Image from 'next/image';

export function HeroBannerImage() {
  const [missing, setMissing] = useState(false);

  if (missing) {
    return (
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-[radial-gradient(circle_at_70%_28%,rgba(197,155,39,0.28),transparent_42%),linear-gradient(140deg,#0c1d33_0%,#142c49_52%,#1c3654_100%)]"
      />
    );
  }

  return (
    <Image
      src="/images/hero-construction.jpg"
      alt="Eight&Eight modern glass and concrete villa nearing completion"
      fill
      sizes="100vw"
      loading="eager"
      fetchPriority="high"
      onError={() => setMissing(true)}
      className="ee-kenburns object-cover object-center"
    />
  );
}