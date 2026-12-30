import type { Metadata } from 'next';
import { PageHeader } from '@/components/shared/page-header';
import { QuotationForm } from '@/components/website/quotation-form';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

export const metadata: Metadata = {
  title: 'Request a Quotation',
};

export default function RequestQuotationPage() {
  return (
    <div className="mx-auto max-w-5xl space-y-10 px-4 py-12 sm:px-6 lg:px-8">
      <PageHeader
        title="Request a Project Quotation"
        description="Provide your service category, site location, and scope details for Eight&Eight review."
      />

      <Card className="border-border">
        <CardHeader>
          <CardTitle>Project Scope &amp; Contact Information</CardTitle>
        </CardHeader>
        <CardContent>
          <QuotationForm />
        </CardContent>
      </Card>
    </div>
  );
}