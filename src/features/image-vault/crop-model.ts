export type Crop = { left: number; top: number; units: number };
export type CropInfo = { width: number; height: number; crop: Crop; version: string };
export const maxCropUnits = (width: number, height: number) => Math.floor(Math.min(width / 4, height / 5));
export function centerCrop(width: number, height: number): Crop {
 const units = maxCropUnits(width, height);
 return { left: Math.floor((width - 4 * units) / 2), top: Math.floor((height - 5 * units) / 2), units };
}
export function clampCrop(crop: Crop, width: number, height: number): Crop {
 const units = Math.max(1, Math.min(maxCropUnits(width, height), Math.round(crop.units)));
 return { units, left: Math.max(0, Math.min(width - 4 * units, Math.round(crop.left))), top: Math.max(0, Math.min(height - 5 * units, Math.round(crop.top))) };
}
export function validCrop(crop: Crop, width: number, height: number) {
 return Number.isSafeInteger(crop.left) && Number.isSafeInteger(crop.top) && Number.isSafeInteger(crop.units)
 && crop.left >= 0 && crop.top >= 0 && crop.units > 0
 && crop.left + 4 * crop.units <= width && crop.top + 5 * crop.units <= height;
}
