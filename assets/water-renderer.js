/* Kasanie water renderer.
 * Deterministic, dependency-free 2D counterpart to the registry's travelling
 * sinusoidal UV displacement. A static semantic mask keeps all people still.
 * Same draw(t) is used by the browser loop and HyperFrames timeline.
 */
(function () {
  'use strict';
  const TAU = Math.PI * 2;
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const smooth = (a, b, x) => {
    const v = clamp((x - a) / (b - a), 0, 1);
    return v * v * (3 - 2 * v);
  };
  const surface = (width, height) => {
    const c = document.createElement('canvas');
    c.width = width; c.height = height;
    return c;
  };

  function create(canvas, image, options) {
    const opts = Object.assign({duration: 8, pixelRatio: 1, strength: 2.4, caustics: .075, positionX: .5, positionY: .5}, options || {});
    const ctx = canvas.getContext('2d', {alpha: false});
    let width = 0, height = 0, lastTime = 0, destroyed = false, loaded = false;
    let base, wave, mask, highlights, glow, padding = 20;
    let imageScale = 1, imageX = 0, imageY = 0, lastKey = '';
    let resolveReady, rejectReady;
    const ready = new Promise((resolve, reject) => { resolveReady = resolve; rejectReady = reject; });
    const duration = Math.max(.1, Number(opts.duration) || 8);

    // Semantic mask in source-image coordinates. Bounds deliberately contain
    // the complete instructor, baby, supporting arms/hands and waterline.
    // Feathering happens OUTSIDE the protected rectangle, never across skin.
    function waterAlpha(x, y) {
      const X = x / image.naturalWidth, Y = y / image.naturalHeight;
      const foreground = smooth(.645, .765, Y) * smooth(.06, .25, X);
      const upperPool = (1 - smooth(.135, .19, Y)) * smooth(.52, .72, X);
      const rightStream = smooth(.915, .97, X) * smooth(.12, .22, Y);
      let a = Math.max(foreground, upperPool, rightStream);
      const outsideX = Math.max(.465 - X, 0, X - .92) * image.naturalWidth;
      const outsideY = Math.max(.18 - Y, 0, Y - .70) * image.naturalHeight;
      const distance = Math.hypot(outsideX, outsideY);
      a *= smooth(0, 34, distance);
      // Ivory reading region and header are deliberately static as well.
      a *= Math.max(smooth(.34, .46, X), smooth(.69, .78, Y)) * smooth(.105, .14, Y);
      return clamp(a, 0, 1);
    }

    function resize() {
      if (destroyed || !loaded || !ctx) return false;
      const w = Math.max(1, Math.round((canvas.clientWidth || canvas.width || 1920) * opts.pixelRatio));
      const h = Math.max(1, Math.round((canvas.clientHeight || canvas.height || 1080) * opts.pixelRatio));
      const responsiveX = typeof opts.positionX === 'function' ? opts.positionX() : opts.positionX;
      const key = `${w}x${h}:${responsiveX}:${opts.positionY}`;
      if (lastKey === key) return false;
      lastKey = key; width = w; height = h;
      canvas.width = width; canvas.height = height;
      padding = Math.max(20, Math.ceil(width / 1920 * 48));
      base = surface(width + padding * 2, height + padding * 2);
      wave = surface(width, height); mask = surface(width, height);
      highlights = surface(base.width, base.height); glow = surface(width, height);
      const b = base.getContext('2d');
      imageScale = Math.max(width / image.naturalWidth, height / image.naturalHeight);
      imageX = (width - image.naturalWidth * imageScale) * responsiveX;
      imageY = (height - image.naturalHeight * imageScale) * opts.positionY;
      b.drawImage(image, padding + imageX, padding + imageY, image.naturalWidth * imageScale, image.naturalHeight * imageScale);
      // Clamp the extra source border instead of allowing transparent edges
      // when the moving source rows sample beyond the visible crop.
      b.drawImage(base, padding, padding, 1, height, 0, padding, padding, height);
      b.drawImage(base, padding + width - 1, padding, 1, height, padding + width, padding, padding, height);
      b.drawImage(base, 0, padding, base.width, 1, 0, 0, base.width, padding);
      b.drawImage(base, 0, padding + height - 1, base.width, 1, 0, padding + height, base.width, padding);

      const m = mask.getContext('2d'), pixels = m.createImageData(width, height);
      for (let y = 0; y < height; y++) {
        const sy = (y - imageY) / imageScale;
        for (let x = 0; x < width; x++) {
          const sx = (x - imageX) / imageScale;
          const at = (y * width + x) * 4;
          pixels.data[at] = pixels.data[at + 1] = pixels.data[at + 2] = 255;
          pixels.data[at + 3] = Math.round(waterAlpha(sx, sy) * 255);
        }
      }
      m.putImageData(pixels, 0, 0);
      // Freeze a very faint caustic highlight texture from the actual image.
      // This introduces no new geometry, particles or synthetic light bands.
      if (opts.caustics > 0) {
        const hctx = highlights.getContext('2d');
        const pix = b.getImageData(0, 0, base.width, base.height);
        for (let i = 0; i < pix.data.length; i += 4) {
          const luma = (.2126 * pix.data[i] + .7152 * pix.data[i + 1] + .0722 * pix.data[i + 2]) / 255;
          pix.data[i] = pix.data[i + 1] = pix.data[i + 2] = 235;
          pix.data[i + 3] = Math.round(smooth(.60, .91, luma) * 255);
        }
        hctx.putImageData(pix, 0, 0);
      }
      return true;
    }

    function draw(t) {
      lastTime = Number.isFinite(t) ? t : 0;
      if (destroyed || !loaded || !ctx) return;
      resize();
      // Explicitly normalize exact endpoint; draw(0) and draw(duration)
      // perform exactly the same arithmetic, not sin(2pi) approximations.
      const phase = (((lastTime % duration) + duration) % duration) / duration * TAU;
      const scale = width / 1920 * opts.strength;
      const wctx = wave.getContext('2d'), gctx = glow.getContext('2d');
      wctx.globalCompositeOperation = 'source-over';
      wctx.clearRect(0, 0, width, height);
      gctx.globalCompositeOperation = 'source-over';
      gctx.clearRect(0, 0, width, height);
      const band = Math.max(2, Math.round(height / 420));
      // Fine image rows act as refraction strips. The travelling spatial
      // waves have integer time harmonics, so both position and velocity
      // close at the seam. There is no whole-image camera transform.
      for (let y = 0; y < height; y += band) {
        const count = Math.min(band, height - y);
        const Y = y / height;
        const a = TAU * 1.7 * Y - phase;
        const b = TAU * 3.8 * Y - 2 * phase;
        const dx = scale * (3.2 * Math.sin(a) + 1.3 * Math.sin(b));
        const dy = scale * (1.2 * Math.cos(a) + .65 * Math.cos(b));
        const sy = clamp(padding + y + dy, 0, base.height - count);
        wctx.drawImage(base, padding + dx, sy, width, count, 0, y, width, count);
        if (opts.caustics > 0) {
          const gx = scale * (10 * Math.sin(a + .7) + 3 * Math.sin(b));
          const gy = scale * 2.2 * Math.cos(a + .7);
          gctx.drawImage(highlights, padding + gx, clamp(padding + y + gy, 0, base.height - count), width, count, 0, y, width, count);
        }
      }
      wctx.globalCompositeOperation = 'destination-in'; wctx.drawImage(mask, 0, 0);
      ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
      ctx.drawImage(base, padding, padding, width, height, 0, 0, width, height);
      ctx.drawImage(wave, 0, 0);
      if (opts.caustics > 0) {
        gctx.globalCompositeOperation = 'destination-in'; gctx.drawImage(mask, 0, 0);
        ctx.globalCompositeOperation = 'screen'; ctx.globalAlpha = opts.caustics;
        ctx.drawImage(glow, 0, 0);
        ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
      }
    }

    function onLoad() {
      if (destroyed) return;
      if (!image.naturalWidth || !image.naturalHeight) {
        rejectReady(new Error('Kasanie water image is empty')); return;
      }
      loaded = true;
      try { resize(); draw(lastTime); resolveReady({width, height}); }
      catch (error) { rejectReady(error); }
    }
    function onError() { rejectReady(new Error('Kasanie water image failed to load')); }
    image.addEventListener('load', onLoad, {once: true});
    image.addEventListener('error', onError, {once: true});
    if (image.complete && image.naturalWidth) onLoad();
    let resizeObserver;
    if (typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver(() => { if (resize()) draw(lastTime); });
      resizeObserver.observe(canvas);
    }
    function destroy() {
      destroyed = true;
      image.removeEventListener('load', onLoad); image.removeEventListener('error', onError);
      if (resizeObserver) resizeObserver.disconnect();
      base = wave = mask = highlights = glow = null;
    }
    return {draw, resize, destroy, ready};
  }
  window.KasanieWater = {create};
})();
