// Breaking changes come as a new API version, additions stay within the current one; what an older GUI does not have
// yet is hidden (api/features.js). Another API version only earns a warning, never a closed door: updating the GUI
// from the app has to stay possible.

export const API_VERSION = '1';

export const speaksOurApi = (info) => String(info?.apiVersion) === API_VERSION;

// MiSTer Pat's GUI versions are X.Y.Z: an even Z is a release, an odd Z a development version.
const parts = (version) => /^(\d+)\.(\d+)\.(\d+)/.exec(version ?? '')?.slice(1).map(Number);

export const isDevelopment = (version) => (parts(version)?.[2] ?? 0) % 2 === 1;
