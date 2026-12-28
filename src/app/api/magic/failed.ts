import { Busy } from './scryfall';

export function failed(route: string, message: string, e: unknown) {
  console.error(`API ${route} error:`, e);
  return e instanceof Busy
    ? Response.json({ error: 'Too Many Searches Right Now; Try Again Soon' }, { status: 503 })
    : Response.json({ error: message }, { status: 502 });
}
