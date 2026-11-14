// La niebla del gas en Pixi: una textura por tesela de GasTiles (una casilla por celda, con los
// colores de la paleta), que solo se vuelve a subir cuando alguna celda de su trozo cambia. Las de
// los trozos que desaparecen se destruyen.
import { BufferImageSource, Texture } from 'pixi.js';
import type { GasGrid } from '../../../sim/gas';
import { GasTiles, gasStops, type GasTile } from '../../gasLayer';
import { PALETTE } from '../assets/Palette';

interface TileTexture {
  texture: Texture;
  source: BufferImageSource;
  version: number;
}

export class GasTexture {
  readonly tiles: GasTiles;
  private readonly textures = new Map<GasTile, TileTexture>();

  constructor(readonly gas: GasGrid) {
    this.tiles = new GasTiles(
      gas,
      gasStops(
        PALETTE.roleHex('gas.hydrogen'),
        PALETTE.roleHex('gas.rich'),
        PALETTE.roleHex('gas.metal'),
      ),
    );
  }

  /** Libera las texturas de las teselas que ya no existen. */
  release(): void {
    for (const t of this.tiles.removed) {
      this.textures.get(t)?.texture.destroy(true);
      this.textures.delete(t);
    }
  }

  /** La textura de una tesela, subida si cambió. */
  textureOf(t: GasTile): Texture {
    let e = this.textures.get(t);
    if (!e) {
      const source = new BufferImageSource({
        resource: new Uint8Array(t.data.buffer),
        width: this.gas.size,
        height: this.gas.size,
        scaleMode: 'nearest',
        alphaMode: 'premultiply-alpha-on-upload',
      });
      e = { texture: new Texture({ source }), source, version: t.version };
      this.textures.set(t, e);
    } else if (e.version !== t.version) {
      e.source.update();
      e.version = t.version;
    }
    return e.texture;
  }

  destroy(): void {
    for (const e of this.textures.values()) e.texture.destroy(true);
    this.textures.clear();
  }
}
