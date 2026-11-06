// El filtro de paleta como filtro de Pixi, para el sprite de la textura interna (PixelStage).
import { Filter, GlProgram } from 'pixi.js';
import { PALETTE, PALETTE_SIZE } from '../assets/Palette';
import { PALETTE_FRAGMENT, PALETTE_VERTEX, paletteUniform } from './paletteShader';

export function createPaletteFilter(): Filter {
  return new Filter({
    glProgram: GlProgram.from({
      vertex: PALETTE_VERTEX,
      fragment: PALETTE_FRAGMENT,
      name: 'palette-filter',
    }),
    resources: {
      paletteUniforms: {
        uPalette: { value: paletteUniform(PALETTE.values), type: 'vec3<f32>', size: PALETTE_SIZE },
      },
    },
  });
}
