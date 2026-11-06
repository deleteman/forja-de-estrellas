// Todo se dibuja en una RenderTexture de la resolución interna (256 de alto, ancho según pantalla) y
// esa textura se pone en el lienzo con un sprite. El lienzo mide lo mismo que la textura y el CSS lo
// escala con `image-rendering: pixelated` (como el de la interfaz), así que el escalado a pantalla
// lo hace el navegador sin suavizado y sin coste. Los filtros finales (paleta) se aplicarán al
// sprite de la textura, nunca a la pantalla.
import { Container, Rectangle, RenderTexture, Sprite, type Filter, type Renderer } from 'pixi.js';

export class PixelStage {
  /** Lo que se dibuja: las vistas añaden aquí sus capas. */
  readonly scene = new Container();
  /** El sprite con la textura interna (aquí irán los filtros finales). */
  readonly output: Sprite;
  private texture: RenderTexture;
  private readonly root = new Container();

  constructor(w: number, h: number) {
    this.texture = RenderTexture.create({ width: w, height: h, scaleMode: 'nearest' });
    this.output = new Sprite(this.texture);
    this.output.roundPixels = true;
    this.root.addChild(this.output);
  }

  get width(): number {
    return this.texture.width;
  }

  get height(): number {
    return this.texture.height;
  }

  /** Cambia la resolución interna (al girar o redimensionar). */
  resize(w: number, h: number): void {
    if (w === this.texture.width && h === this.texture.height) return;
    // Una textura nueva en vez de `resize`: el sprite se quedaría con el tamaño viejo y la imagen
    // saldría estirada y recortada.
    const old = this.texture;
    this.texture = RenderTexture.create({ width: w, height: h, scaleMode: 'nearest' });
    this.output.texture = this.texture;
    this.output.setSize(w, h);
    if (this.output.filters) this.output.filterArea = new Rectangle(0, 0, w, h);
    old.destroy(true);
  }

  /** Filtros finales sobre toda la imagen (el de paleta); null o [] para ninguno. */
  setFilters(filters: Filter[] | null): void {
    this.output.filters = filters && filters.length > 0 ? filters : null;
    this.output.filterArea = new Rectangle(0, 0, this.width, this.height);
  }

  /** Dibuja la escena en la textura y la textura en el lienzo. */
  render(renderer: Renderer, clearColor: number): void {
    renderer.render({
      container: this.scene,
      target: this.texture,
      clear: true,
      clearColor,
    });
    renderer.render({ container: this.root, clear: true, clearColor });
  }

  /** Memoria de la textura interna, en bytes. */
  get bytes(): number {
    return this.texture.width * this.texture.height * 4;
  }

  destroy(): void {
    this.root.destroy({ children: true });
    this.scene.destroy({ children: true });
    this.texture.destroy(true);
  }
}
