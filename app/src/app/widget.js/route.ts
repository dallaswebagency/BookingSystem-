import fs from 'node:fs/promises';
import path from 'node:path';

// Serves the booking form script that customers' websites load. Built from ../widget (npm run build there).
export async function GET() {
  const file = path.join(process.cwd(), '..', 'widget', 'dist', 'widget.js');
  const js = await fs.readFile(file, 'utf8');
  return new Response(js, { headers: { 'Content-Type': 'application/javascript; charset=utf-8', 'Cache-Control': 'public, max-age=300', 'Access-Control-Allow-Origin': '*' } });
}
