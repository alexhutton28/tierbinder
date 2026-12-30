import { scriptJson, structuredData } from './site';

// Structured data for a page (site.ts), rendered on the server so crawlers read it without
// running the editor
export default function JsonLd({ page }: { page: Parameters<typeof structuredData>[0] }) {
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: scriptJson(structuredData(page)) }}
    />
  );
}
