'use client';

import { Analytics } from '@vercel/analytics/next';
import { SpeedInsights } from '@vercel/speed-insights/next';

// A share link's board is in the fragment (#board=…), so it stays on the device that opened
// it
const withoutFragment = <E extends { url: string }>(event: E): E => ({
  ...event,
  url: event.url.split('#')[0],
});

export default function Measure() {
  return (
    <>
      <Analytics beforeSend={withoutFragment} />
      <SpeedInsights beforeSend={withoutFragment} />
    </>
  );
}
