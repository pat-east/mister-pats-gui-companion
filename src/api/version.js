// MiSTer Pat's GUI versions: X.Y.Z, where an even Z is a release and an odd Z a development version.

export const MINIMUM_GUI_VERSION = '0.10.15';

const parts = (version) => /^(\d+)\.(\d+)\.(\d+)/.exec(version ?? '')?.slice(1).map(Number);

export function isSupported(version) {
  const have = parts(version);
  if (!have) return false;
  const need = parts(MINIMUM_GUI_VERSION);
  const at = need.findIndex((number, index) => number !== have[index]);
  return at < 0 || have[at] > need[at];
}

export const isDevelopment = (version) => (parts(version)?.[2] ?? 0) % 2 === 1;
