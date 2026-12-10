/**
 * Represents a drawable game object with position, dimensions, and image rendering.
 */
class DrawableObject {
  img;
  sprite = null;
  imageCache = {};
  currentImage = 0;
  x = 120;
  y = 250;
  height = 150;
  width = 100;

  /**
   * Resolves and assigns a cached image or sprite-sheet region for the given path.
   * @param {string} path - The file path to the image.
   */
  loadImage(path) {
    this.sprite = assetManager.getSprite(path);
    this.img = this.sprite.img;
  }

  /**
   * Draws the object's image or sprite-sheet region onto the canvas context.
   * @param {CanvasRenderingContext2D} ctx - The canvas rendering context.
   */
  draw(ctx) {
    const s = this.sprite;
    if (s && s.img && s.img.complete && s.img.naturalWidth > 0) {
      if (s.sw > 0 && s.sh > 0) {
        ctx.drawImage(s.img, s.sx, s.sy, s.sw, s.sh, this.x, this.y, this.width, this.height);
      } else {
        ctx.drawImage(s.img, this.x, this.y, this.width, this.height);
      }
    } else if (this.img && this.img.complete && this.img.naturalWidth > 0) {
      ctx.drawImage(this.img, this.x, this.y, this.width, this.height);
    }
  }

  /**
   * Draws a debug frame around certain object types (currently disabled).
   * @param {CanvasRenderingContext2D} ctx - The canvas rendering context.
   */
  drawFrame(ctx) {
    if (this instanceof Character || this instanceof Chicken || this instanceof Endboss) {
      // Debug frame (disabled)
    }
  }

  /**
   * Resolves and caches sprite descriptors for an array of image paths via AssetManager.
   * @param {string[]} arr - Array of image file paths to register.
   */
  loadImages(arr) {
    arr.forEach((path) => {
      this.imageCache[path] = assetManager.getSprite(path);
    });
  }
}