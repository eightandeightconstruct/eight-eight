import type { Metadata } from 'next';
import { Clock, Mail, MapPin, Phone } from 'lucide-react';
import { PageHeader } from '@/components/shared/page-header';
import { ContactForm } from '@/components/website/contact-form';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { COMPANY_CONTACT } from '@/config/company';

export const metadata: Metadata = {
  title: 'Contact',
};

export default function ContactPage() {
  return (
    <div className="mx-auto max-w-7xl space-y-10 px-4 py-12 sm:px-6 lg:px-8">
      <PageHeader
        title="Contact Eight&Eight"
        description="Reach out for project inquiries, engineering consultations, or general company correspondence."
      />

      <div className="grid gap-8 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <Card className="border-border">
            <CardHeader>
              <CardTitle>Send an Inquiry</CardTitle>
            </CardHeader>
            <CardContent>
              <ContactForm />
            </CardContent>
          </Card>
        </div>

        <div className="space-y-4 lg:col-span-5">
          <Card className="border-border">
            <CardHeader>
              <CardTitle>Official Contact Details</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4 text-sm">
              <div className="flex items-start gap-3">
                <MapPin className="mt-0.5 size-4 shrink-0 text-brand-gold" aria-hidden="true" />
                <div>
                  <p className="font-semibold text-brand-navy">Address</p>
                  <p className="text-muted-foreground">
                    {COMPANY_CONTACT.address || 'Pending official address update'}
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <Phone className="mt-0.5 size-4 shrink-0 text-brand-gold" aria-hidden="true" />
                <div>
                  <p className="font-semibold text-brand-navy">Phone</p>
                  <p className="text-muted-foreground">
                    {COMPANY_CONTACT.phone || 'Pending official phone update'}
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <Mail className="mt-0.5 size-4 shrink-0 text-brand-gold" aria-hidden="true" />
                <div>
                  <p className="font-semibold text-brand-navy">Email</p>
                  <p className="text-muted-foreground">
                    {COMPANY_CONTACT.email || 'Pending official email update'}
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <Clock className="mt-0.5 size-4 shrink-0 text-brand-gold" aria-hidden="true" />
                <div>
                  <p className="font-semibold text-brand-navy">Office Hours</p>
                  <p className="text-muted-foreground">
                    {COMPANY_CONTACT.officeHours || 'Pending official schedule update'}
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}