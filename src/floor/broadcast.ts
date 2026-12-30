import { Matrix4, type PerspectiveCamera } from 'three';

export const stations = [
  ['markets', 'Bloomberg'], ['YahooFinance', 'Yahoo Finance'], ['SchwabNetwork', 'Schwab Network'],
  ['CNBC', 'CNBC'], ['NBCNews', 'NBC News NOW'], ['ABCNews', 'ABC News Live'],
  ['LiveNOWFOX', 'LiveNOW from FOX'], ['SkyNews', 'Sky News'], ['DWNews', 'DW News'],
  ['aljazeeraenglish', 'Al Jazeera English'],
  ['PatrickWieland', 'Patrick Wieland'], ['BDHTrading', 'BDH Trading'],
  ['NinjaTrader', 'NinjaTrader'], ['RipsTrades', 'Rips'],
] as const;

export const defaultChannel = (slot: number) => slot < 4 ? slot : 10 + slot - 4;
export const standbyChannel = (index: number) => [7, 8, 6, 5][index - 10];
export const traderWidth = 3.8;

export const volumeAt = (distance: number) => Math.round(100 * Math.min(1, Math.max(0, (25 - distance) / 18)));

// The iframe has a top-left origin. Convert its pixels to metres on the plane,
// then camera clip coordinates to CSS pixels, preserving perspective division.
const local = new Matrix4();
const screen = new Matrix4();
export function tvTransform(cam: PerspectiveCamera, plane: Matrix4, width: number, height: number, size = 7.2) {
  local.makeScale(size / 1280, -size / 1280, 1).setPosition(-size / 2, size * 9 / 32, 0);
  screen.makeScale(width / 2, -height / 2, 0).setPosition(width / 2, height / 2, 0)
    .multiply(cam.projectionMatrix).multiply(cam.matrixWorldInverse).multiply(plane).multiply(local);
  // CSS rejects singular matrices, even when the element is flat.
  screen.elements[10] = 1;
  return 'matrix3d(' + screen.elements.join(',') + ')';
}
