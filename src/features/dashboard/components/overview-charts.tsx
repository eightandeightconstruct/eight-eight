'use client';

import { useSyncExternalStore } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

const noopSubscribe = () => () => {};
const getClientSnapshot = () => true;
const getServerSnapshot = () => false;

export interface ChartDatum {
  label: string;
  count: number;
}

export function OverviewCharts({
  staffByRole,
  intakeBreakdown,
}: {
  staffByRole: ChartDatum[];
  intakeBreakdown: ChartDatum[];
}) {
  const isClient = useSyncExternalStore(
    noopSubscribe,
    getClientSnapshot,
    getServerSnapshot
  );

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <Card className="border-border">
        <CardHeader className="pb-2">
          <CardTitle className="text-base">Staff Accounts by Role</CardTitle>
          <p className="text-xs text-muted-foreground">
            Live counts from public.profiles (strict three-role structure).
          </p>
        </CardHeader>
        <CardContent>
          <div className="h-60 w-full">
            {isClient ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={staffByRole}
                  margin={{ top: 8, right: 16, left: -16, bottom: 0 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#e6e9ed" />
                  <XAxis dataKey="label" tick={{ fontSize: 12, fill: '#1e242b' }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: '#5a6573' }} />
                  <Tooltip
                    cursor={{ fill: 'rgba(11, 31, 58, 0.05)' }}
                    contentStyle={{
                      borderRadius: 8,
                      border: '1px solid #e6e9ed',
                      fontSize: 12,
                    }}
                  />
                  <Bar dataKey="count" name="Accounts" fill="#0b1f3a" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="flex h-full items-center justify-center rounded-md bg-secondary/40 text-xs text-muted-foreground">
                Loading chart...
              </div>
            )}
          </div>
        </CardContent>
      </Card>

      <Card className="border-border">
        <CardHeader className="pb-2">
          <CardTitle className="text-base">Public Website Intake Status</CardTitle>
          <p className="text-xs text-muted-foreground">
            Live totals from contact inquiries and quotation requests.
          </p>
        </CardHeader>
        <CardContent>
          <div className="h-60 w-full">
            {isClient ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={intakeBreakdown}
                  margin={{ top: 8, right: 16, left: -16, bottom: 0 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#e6e9ed" />
                  <XAxis dataKey="label" tick={{ fontSize: 12, fill: '#1e242b' }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: '#5a6573' }} />
                  <Tooltip
                    cursor={{ fill: 'rgba(197, 155, 39, 0.1)' }}
                    contentStyle={{
                      borderRadius: 8,
                      border: '1px solid #e6e9ed',
                      fontSize: 12,
                    }}
                  />
                  <Bar dataKey="count" name="Records" fill="#c59b27" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="flex h-full items-center justify-center rounded-md bg-secondary/40 text-xs text-muted-foreground">
                Loading chart...
              </div>
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}