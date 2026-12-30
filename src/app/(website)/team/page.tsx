import type { Metadata } from 'next';
import { Users } from 'lucide-react';
import { EmptyState } from '@/components/shared/empty-state';
import { PageHeader } from '@/components/shared/page-header';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { TEAM_MEMBERS } from '@/config/company';

export const metadata: Metadata = {
  title: 'Team',
};

export default function TeamPage() {
  return (
    <div className="mx-auto max-w-7xl space-y-10 px-4 py-12 sm:px-6 lg:px-8">
      <PageHeader
        title="Leadership & Engineering Team"
        description="Official Eight&Eight leadership and operations directory."
      />

      {TEAM_MEMBERS.length > 0 ? (
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {TEAM_MEMBERS.map((member) => (
            <Card key={member.id} className="border-border">
              <CardHeader>
                <p className="text-xs font-semibold uppercase tracking-wider text-brand-gold">
                  {member.department}
                </p>
                <CardTitle>{member.name}</CardTitle>
                <p className="text-sm text-muted-foreground">{member.title}</p>
              </CardHeader>
              <CardContent>
                <p className="text-sm leading-relaxed text-muted-foreground">
                  {member.bio}
                </p>
              </CardContent>
            </Card>
          ))}
        </div>
      ) : (
        <EmptyState
          icon={<Users className="size-5" aria-hidden="true" />}
          title="Team profiles awaiting verified staff details"
          description="Only approved public leadership and engineering profiles will appear here once supplied."
        />
      )}
    </div>
  );
}