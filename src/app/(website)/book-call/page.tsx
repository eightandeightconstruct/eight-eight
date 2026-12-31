import type { Metadata } from 'next';
import { Calendar, ShieldCheck, Video } from 'lucide-react';
import { VideoCallForm } from '@/components/website/video-call-form';

export const metadata: Metadata = {
  title: 'Video Call Appointment',
  description:
    'Book a live video consultation with Eight&Eight over WhatsApp Video, Google Meet, or Zoom.',
};

export default function BookCallPage() {
  return (
    <div className="mx-auto max-w-5xl px-3 pt-8 pb-10 sm:px-6 sm:pt-12">
      <div className="grid gap-6 lg:grid-cols-12 lg:items-start">
        <div className="space-y-4 lg:col-span-4">
          <p className="inline-flex items-center gap-2 rounded-full border border-slate-200/80 bg-white/80 px-3.5 py-1 font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-[#0E1318]">
            <Video className="size-3.5 text-[#9A7210]" aria-hidden="true" />
            Live Call
          </p>
          <h1 className="text-3xl font-medium tracking-[-0.03em] text-[#0E1318] sm:text-4xl">
            Book a <span className="text-[#9A7210]">video call.</span>
          </h1>
          <p className="text-sm leading-relaxed text-slate-600">
            Discuss your site, plans, or timeline directly with our team.
          </p>

          <div className="space-y-2.5 pt-2">
            {[
              { icon: Video, text: 'WhatsApp Video, Meet, or Zoom' },
              { icon: Calendar, text: 'Flexible daytime WAT slots' },
              { icon: ShieldCheck, text: 'Free initial walkthrough' },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.text}
                  className="ee-glass flex items-center gap-3 rounded-full px-4 py-2.5 text-xs font-semibold text-[#0E1318]"
                >
                  <Icon className="size-4 shrink-0 text-[#9A7210]" aria-hidden="true" />
                  <span>{item.text}</span>
                </div>
              );
            })}
          </div>
        </div>

        <div className="ee-glass-strong rounded-[2rem] p-5 sm:p-8 lg:col-span-8">
          <VideoCallForm />
        </div>
      </div>
    </div>
  );
}