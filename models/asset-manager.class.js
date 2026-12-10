/**
 * Centralized asset manager with global image caching, sprite-sheet lookup,
 * and asynchronous preloading/decoding for smooth mobile performance.
 */
class AssetManager {
  imageCache = new Map();
  spriteCache = new Map();
  preloadPromise = null;
  isLoaded = false;

  /**
   * Returns a cached HTMLImageElement for the given URL, creating it once if needed.
   * @param {string} url - The image URL.
   * @returns {HTMLImageElement}
   */
  getImage(url) {
    let img = this.imageCache.get(url);
    if (!img) {
      img = new Image();
      img.decoding = "async";
      img.src = url;
      this.imageCache.set(url, img);
    }
    return img;
  }

  /**
   * Resolves an original asset path to a sprite descriptor referencing a sprite sheet
   * or a standalone cached image.
   * @param {string} path - Original image path.
   * @returns {{ img: HTMLImageElement, sx: number, sy: number, sw: number, sh: number }}
   */
  getSprite(path) {
    let cached = this.spriteCache.get(path);
    if (cached) return cached;

    let frame =
      typeof SPRITE_MANIFEST !== "undefined" &&
      SPRITE_MANIFEST.frames &&
      SPRITE_MANIFEST.frames[path];

    let sprite;
    if (frame) {
      sprite = {
        img: this.getImage(frame.sheet),
        sx: frame.sx,
        sy: frame.sy,
        sw: frame.sw,
        sh: frame.sh,
      };
    } else {
      sprite = {
        img: this.getImage(path),
        sx: 0,
        sy: 0,
        sw: 0,
        sh: 0,
      };
    }

    this.spriteCache.set(path, sprite);
    return sprite;
  }

  /**
   * Preloads and decodes all unique sprite sheets and optimized backgrounds
   * listed in SPRITE_MANIFEST so zero decoding stutters happen during gameplay.
   * @returns {Promise<void>}
   */
  preloadAll() {
    if (this.preloadPromise) return this.preloadPromise;

    const urls = new Set();
    if (typeof SPRITE_MANIFEST !== "undefined" && SPRITE_MANIFEST.frames) {
      Object.values(SPRITE_MANIFEST.frames).forEach((frame) => {
        if (frame && frame.sheet) urls.add(frame.sheet);
      });
    }

    const tasks = Array.from(urls).map((url) => {
      const img = this.getImage(url);
      if (img.complete && img.naturalWidth > 0) {
        return typeof img.decode === "function"
          ? img.decode().catch(() => {})
          : Promise.resolve();
      }
      return new Promise((resolve) => {
        const done = () => {
          if (typeof img.decode === "function") {
            img.decode().catch(() => {}).finally(resolve);
          } else {
            resolve();
          }
        };
        img.addEventListener("load", done, { once: true });
        img.addEventListener("error", resolve, { once: true });
      });
    });

    this.preloadPromise = Promise.all(tasks).then(() => {
      this.isLoaded = true;
    });
    return this.preloadPromise;
  }
}

const assetManager = new AssetManager();
