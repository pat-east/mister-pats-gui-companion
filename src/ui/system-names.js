// Since GUI 0.11.0 a system is named after the first region of the MiSTer's region order ("Genesis", "Super Famicom").
// Pictures and RetroAchievements matching look a system up by the name of the GUI's catalog, which the GUI also
// draws its pictures by (mister-gui/src/app/SystemNames.cpp). Both sides are written as upper case letters and digits.
const REGIONAL = {
  GENESIS: 'MEGADRIVE',
  SEGACD: 'MEGACD',
  MEGADRIVE32X: 'GENESIS32X', SUPER32X: 'GENESIS32X', '32X': 'GENESIS32X',
  PCENGINE: 'TURBOGRAFX16',
  PCENGINECD: 'TURBOGRAFX16CD', TURBOGRAFXCD: 'TURBOGRAFX16CD',
  FAMICOM: 'NES',
  SUPERFAMICOM: 'SNES',
  VIDEOPACG7000: 'MAGNAVOXODYSSEY2', ODYSSEY2: 'MAGNAVOXODYSSEY2',
};

export const systemKey = (name) => {
  const key = name.toUpperCase().replace(/[^A-Z0-9]/g, '');
  return REGIONAL[key] ?? key;
};
