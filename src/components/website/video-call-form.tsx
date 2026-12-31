'use client';

import { useEffect, useState } from 'react';
import { Calendar, CheckCircle2, Clock, Video } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';

const PLATFORMS = ['WhatsApp Video', 'Google Meet', 'Zoom'] as const;
const TOPICS = [
  'New Build',
  'Renovation',
  'Site Review',
  'Commercial',
] as const;
const SLOTS = ['09:00 AM', '11:00 AM', '01:00 PM', '03:00 PM', '05:00 PM'] as const;

export function VideoCallForm() {
  const [platform, setPlatform] = useState<(typeof PLATFORMS)[number]>('WhatsApp Video');
  const [topic, setTopic] = useState<(typeof TOPICS)[number]>('New Build');
  const [date, setDate] = useState('');
  const [slot, setSlot] = useState<(typeof SLOTS)[number]>('11:00 AM');
  const [minDate, setMinDate] = useState('');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [booked, setBooked] = useState<{
    fullName: string;
    platform: string;
    date: string;
    slot: string;
    topic: string;
  } | null>(null);

  useEffect(() => {
    const today = new Date();
    const tomorrow = new Date(today.getTime() + 86400000);
    const fmt = (d: Date) => d.toISOString().slice(0, 10);
    setMinDate(fmt(today));
    setDate(fmt(tomorrow));
  }, []);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);

    if (!fullName.trim() || !email.trim() || !phone.trim() || !date) {
      setErrorMsg('Please fill in your name, email, phone/WhatsApp, and preferred date.');
      return;
    }

    setSubmitting(true);
    try {
      const subject = `Video Call: ${topic} — ${platform} (${date} ${slot})`;
      const message = [
        'Video Call Appointment Request',
        `Platform: ${platform}`,
        `Topic: ${topic}`,
        `Preferred Date: ${date}`,
        `Preferred Time: ${slot} (WAT)`,
        `Phone / WhatsApp: ${phone.trim()}`,
        note.trim() ? `Note: ${note.trim()}` : 'Note: None',
      ].join('\n');

      const response = await fetch('/api/public/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fullName: fullName.trim(),
          email: email.trim(),
          phone: phone.trim(),
          subject,
          message,
        }),
      });
      const data = (await response.json().catch(() => ({}))) as { error?: string };

      if (!response.ok) {
        const msg = data.error ?? 'Could not schedule your video call right now.';
        setErrorMsg(msg);
        toast.error(msg);
        return;
      }

      setBooked({ fullName: fullName.trim(), platform, date, slot, topic });
      toast.success('Video call request sent!');
    } catch {
      const msg = 'Network error. Please try again.';
      setErrorMsg(msg);
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  }

  if (booked) {
    return (
      <div className="space-y-4">
        <div className="flex items-start gap-3">
          <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
            <CheckCircle2 className="size-6" aria-hidden="true" />
          </span>
          <div className="space-y-1">
            <h3 className="text-lg font-bold text-[#0E1318]">
              Slot requested, {booked.fullName}.
            </h3>
            <p className="text-sm text-slate-600">
              <strong className="text-[#0E1318]">{booked.platform}</strong> &middot;{' '}
              {booked.topic} &middot; {booked.date} at {booked.slot} (WAT)
            </p>
            <p className="pt-1 text-xs text-slate-500">
              We will send confirmation to your email or WhatsApp.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => {
            setBooked(null);
            setNote('');
          }}
          className="inline-flex h-10 items-center rounded-full border border-slate-300 bg-white px-5 text-xs font-semibold text-[#0E1318] hover:bg-slate-50"
        >
          Book another slot
        </button>
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} className="space-y-6" noValidate>
      <div className="space-y-2">
        <Label className="font-mono text-[10.5px] uppercase tracking-[0.16em] text-[#9A7210]">
          01 &middot; Platform
        </Label>
        <div className="grid grid-cols-3 gap-2">
          {PLATFORMS.map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => setPlatform(p)}
              className={`h-11 rounded-full border px-2 text-[11px] font-semibold transition-all sm:text-xs ${
                platform === p
                  ? 'border-[#0E1318] bg-[#0E1318] text-brand-gold shadow-sm'
                  : 'border-slate-200/90 bg-white/85 text-slate-700 hover:border-brand-gold/50'
              }`}
            >
              {p}
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-2">
        <Label className="font-mono text-[10.5px] uppercase tracking-[0.16em] text-[#9A7210]">
          02 &middot; Topic
        </Label>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {TOPICS.map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTopic(t)}
              className={`h-10 rounded-full border px-2.5 text-xs font-semibold transition-all ${
                topic === t
                  ? 'border-brand-gold bg-brand-gold text-[#0E1318]'
                  : 'border-slate-200/90 bg-white/85 text-slate-700 hover:border-slate-400'
              }`}
            >
              {t}
            </button>
          ))}
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="call-date" className="flex items-center gap-1.5 text-xs font-semibold text-[#0E1318]">
            <Calendar className="size-3.5 text-[#9A7210]" aria-hidden="true" />
            Preferred date *
          </Label>
          <Input
            id="call-date"
            type="date"
            min={minDate}
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className="h-11 rounded-full bg-white px-4 md:h-10"
          />
        </div>
        <div className="space-y-1.5">
          <Label className="flex items-center gap-1.5 text-xs font-semibold text-[#0E1318]">
            <Clock className="size-3.5 text-[#9A7210]" aria-hidden="true" />
            Time (WAT)
          </Label>
          <div className="flex flex-wrap gap-1.5">
            {SLOTS.map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setSlot(s)}
                className={`h-9 rounded-full border px-3 font-mono text-[10.5px] font-semibold transition-all ${
                  slot === s
                    ? 'border-[#0E1318] bg-[#0E1318] text-white'
                    : 'border-slate-200 bg-white/85 text-slate-600 hover:border-brand-gold/60'
                }`}
              >
                {s}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="grid gap-4 border-t border-slate-200/70 pt-5 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="call-name">Full name *</Label>
          <Input
            id="call-name"
            autoComplete="name"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            placeholder="Your name"
            className="h-11 rounded-full bg-white px-4 md:h-10"
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="call-phone">Phone / WhatsApp *</Label>
          <Input
            id="call-phone"
            type="tel"
            autoComplete="tel"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="Number for call link"
            className="h-11 rounded-full bg-white px-4 md:h-10"
          />
        </div>
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="call-email">Email address *</Label>
        <Input
          id="call-email"
          type="email"
          autoComplete="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="you@company.com"
          className="h-11 rounded-full bg-white px-4 md:h-10"
        />
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="call-note">Quick note (optional)</Label>
        <Textarea
          id="call-note"
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="Plot location or brief project idea."
          className="min-h-20 rounded-2xl bg-white p-3.5"
        />
      </div>

      {errorMsg ? (
        <div
          role="alert"
          className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-900"
        >
          {errorMsg}
        </div>
      ) : null}

      <Button
        type="submit"
        disabled={submitting}
        className="h-12 w-full gap-2 rounded-full bg-[#0E1318] text-sm font-bold text-brand-gold hover:bg-[#1a222b] sm:w-auto sm:px-8"
      >
        <Video className="size-4" aria-hidden="true" />
        {submitting ? 'Booking slot...' : 'Confirm Video Call'}
      </Button>
    </form>
  );
}