'use client';

import { useEffect } from 'react';

export function PortalThemeMount() {
  useEffect(() => {
    document.documentElement.classList.add('ee-portal');
    document.body.classList.add('ee-portal');
    return () => {
      document.documentElement.classList.remove('ee-portal');
      document.body.classList.remove('ee-portal');
    };
  }, []);

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 -z-10 overflow-hidden"
    >
      <div className="ee-portal-orb absolute -top-24 -left-20 size-72 rounded-full bg-[#C59B27]/12 blur-3xl sm:size-96" />
      <div className="ee-portal-orb absolute top-1/3 -right-24 size-72 rounded-full bg-[#0B1F3A]/8 blur-3xl sm:size-96" />
      <div className="ee-portal-orb absolute -bottom-24 left-1/3 size-72 rounded-full bg-[#C59B27]/8 blur-3xl" />
    </div>
  );
}