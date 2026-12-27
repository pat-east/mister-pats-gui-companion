// Avatars, game pictures and badges from RetroAchievements. The API gives their public addresses; nothing of the
// MiSTer's (and above all not its token) goes there. Only this one server is ever asked.
const HOST = 'media.retroachievements.org';
const LIMIT = 2e6;

export function pictureAddress(text) {
  try {
    const url = new URL(text);
    return url.protocol === 'https:' && url.host === HOST && !url.username && !url.password ? url.href : null;
  } catch {
    return null;
  }
}

// Resolves to { type, body }; rejects with `status` 404 when there is no picture.
export async function fetchPicture(address, ask = fetch) {
  const missing = () => Object.assign(new Error('No picture.'), { status: 404 });
  const response = await ask(address, { redirect: 'error', credentials: 'omit', signal: AbortSignal.timeout(15000) });
  if (response.status === 404) throw missing();
  if (!response.ok) throw new Error(`Picture server answered ${response.status}.`);
  const type = response.headers.get('content-type') ?? '';
  if (!/^image\/(png|jpeg|gif|webp)\b/.test(type)) throw missing();
  const body = Buffer.from(await response.arrayBuffer());
  if (body.length > LIMIT) throw missing();
  return { type, body };
}
