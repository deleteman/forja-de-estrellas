// La niebla del gas en Pixi: la imagen de GasPixels (una casilla por celda, con los colores de la
// paleta) en una textura que solo se vuelve a subir cuando alguna celda cambia.
import { BufferImageSource, Texture } from 'pixi.js';
import type { GasGrid } from '../../../sim/gas';
import { GasPixels, gasStops } from '../../gasLayer';
import { PALETTE } from '../assets/Palette';

export class GasTexture {
  readonly texture: Texture;
  private readonly pixels: GasPixels;
  private readonly source: BufferImageSource;

  constructor(readonly gas: GasGrid) {
    this.pixels = new GasPixels(
      gas,
      gasStops(
        PALETTE.roleHex('gas.hydrogen'),
        PALETTE.roleHex('gas.rich'),
        PALETTE.roleHex('gas.metal'),
      ),
    );
    this.source = new BufferImageSource({
      resource: new Uint8Array(this.pixels.data.buffer),
      width: gas.cols,
      height: gas.rows,
      scaleMode: 'nearest',
      alphaMode: 'premultiply-alpha-on-upload',
    });
    this.texture = new Texture({ source: this.source });
  }

  /** Rehace lo que haya cambiado y lo sube. Devuelve las celdas rehechas. */
  update(): number {
    const dirty = this.pixels.update();
    if (dirty > 0) this.source.update();
    return dirty;
  }

  destroy(): void {
    this.texture.destroy(true);
  }
}
