// The surfaces that things on a map in 3D are made of, without their pictures.

/** In the order of the pictures, with the size of one square in the scene. */
const SURFACES = {
  plain: 0.08, plaster: 0.12, masonry: 0.07, rubble: 0.07, brick: 0.07, tiles: 0.058, slate: 0.058, planks: 0.05,
  bark: 0.05, thatch: 0.07, rock: 0.13, cloth: 0.07, metal: 0.08, cobble: 0.11, dirt: 0.16, grass: 0.2,
  sand: 0.2, ripples: 0.5, glass: 0.1, crops: 0.07, fir: 1, leaves: 1, frond: 1,
};
export type Surface = keyof typeof SURFACES;
export const NAMES = Object.keys(SURFACES) as Surface[];
export const layerOf = (surface: Surface) => NAMES.indexOf(surface);
export const sizeOf = (surface: Surface) => SURFACES[surface];
export const FIRST_LEAF = layerOf("fir");
