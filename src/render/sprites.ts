/** The drawings in art/. They are shared source files: one SVG per sprite. */
const urls = import.meta.glob<string>('../../art/*.svg', { eager: true, query: '?url', import: 'default' });

/** The address of a drawing, for use outside the canvas. */
export function spriteUrl(name: string): string {
  return urls[`../../art/${name}.svg`];
}

const images = new Map<string, HTMLImageElement>();
for (const [path, url] of Object.entries(urls)) {
  const image = new Image();
  image.src = url;
  images.set(path.slice(path.lastIndexOf('/') + 1, -'.svg'.length), image);
}

/** Null until the drawing has loaded. */
export function sprite(name: string): HTMLImageElement | null {
  const image = images.get(name);
  return image?.complete && image.naturalWidth > 0 ? image : null;
}
