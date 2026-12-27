/**
 * Pure-vanilla WebGL full-bleed cinema photography renderer.
 * Performance-engineered:
 *  - Reading Mode: uses lightweight 480w preview at 0.5x canvas scale + auto-pauses RAF once settled (0% idle GPU)
 *  - Gallery Mode: switches immediately to native Retina (up to 2x DPR) + full 2560px textures with zero compression loss
 *  - Smooth 24-tap golden-angle optical bokeh, procedural fBM liquid refraction + chromatic dispersion, Fit/Fill mode
 */

const VERTEX_SHADER = `
  attribute vec2 aPosition;
  varying vec2 vUv;
  void main() {
    vUv = aPosition * 0.5 + 0.5;
    gl_Position = vec4(aPosition, 0.0, 1.0);
  }
`;

const FRAGMENT_SHADER = `
  precision highp float;

  varying vec2 vUv;

  uniform sampler2D uTexA;
  uniform sampler2D uTexB;
  uniform vec2 uResolution;
  uniform vec2 uImgSizeA;
  uniform vec2 uImgSizeB;

  uniform float uTime;
  uniform float uProgress;      // 0..1 transition from A -> B
  uniform float uDirection;     // +1 or -1 swipe/nav direction
  uniform float uBlur;          // 0 = razor sharp cinema, 1 = soft reading bokeh
  uniform float uGalleryMode;   // 0 = reading mode, 1 = clean cinema gallery
  uniform float uFitMode;       // 0 = cover full-bleed, 1 = contain uncropped
  uniform vec2  uMouse;         // damped -1..1 pointer coords
  uniform float uDrag;          // -1..1 live drag offset
  uniform vec3  uVeilColor;     // theme-matched veil color (light paper / dark obsidian)
  uniform float uVeilAlpha;     // veil opacity in reading mode (fades to 0 in gallery)
  uniform vec3  uBgColor;       // letterbox color when in contain fit mode

  float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    float a = hash21(i);
    float b = hash21(i + vec2(1.0, 0.0));
    float c = hash21(i + vec2(0.0, 1.0));
    float d = hash21(i + vec2(1.0, 1.0));
    return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
  }

  float fbm(vec2 p) {
    float v = 0.0;
    float amp = 0.52;
    mat2 rot = mat2(0.8, -0.6, 0.6, 0.8);
    for (int i = 0; i < 3; i++) {
      v += amp * noise(p);
      p = rot * p * 2.04 + vec2(1.7, 9.2);
      amp *= 0.5;
    }
    return v;
  }

  vec2 coverUv(vec2 uv, vec2 res, vec2 imgSize, float extraScale, vec2 pan) {
    float screenAspect = res.x / max(res.y, 1.0);
    float imgAspect = imgSize.x / max(imgSize.y, 1.0);
    vec2 scale = vec2(1.0);
    if (screenAspect > imgAspect) {
      scale.y = imgAspect / screenAspect;
    } else {
      scale.x = screenAspect / imgAspect;
    }
    vec2 centered = (uv - 0.5) * scale / extraScale + 0.5 + pan;
    return clamp(centered, 0.002, 0.998);
  }

  vec2 containUv(vec2 uv, vec2 res, vec2 imgSize, out float insideMask) {
    float screenAspect = res.x / max(res.y, 1.0);
    float imgAspect = imgSize.x / max(imgSize.y, 1.0);
    vec2 scale = vec2(1.0);
    if (screenAspect > imgAspect) {
      scale.x = screenAspect / imgAspect;
    } else {
      scale.y = imgAspect / screenAspect;
    }
    vec2 centered = (uv - 0.5) * scale * 1.14 + 0.5;
    vec2 inBounds = step(vec2(0.0), centered) * step(centered, vec2(1.0));
    insideMask = inBounds.x * inBounds.y;
    return clamp(centered, 0.001, 0.999);
  }

  // 24-tap golden-angle optical bokeh blur (skipped completely when uBlur ~ 0)
  vec3 sampleOptical(sampler2D tex, vec2 uv, float blurAmount) {
    if (blurAmount <= 0.004) {
      return texture2D(tex, uv).rgb;
    }
    vec2 aspect = vec2(min(uResolution.x, uResolution.y)) / max(uResolution, vec2(1.0));
    float radius = blurAmount * 0.062;
    vec3 acc = texture2D(tex, uv).rgb;
    float weightSum = 1.0;

    const float GOLDEN_ANGLE = 2.39996323;
    for (int i = 1; i <= 24; i++) {
      float fi = float(i);
      float r = sqrt(fi / 24.0) * radius;
      float theta = fi * GOLDEN_ANGLE;
      vec2 offset = vec2(cos(theta), sin(theta)) * r * aspect;
      float w = 1.0 - (fi / 30.0) * 0.35;
      acc += texture2D(tex, clamp(uv + offset, 0.002, 0.998)).rgb * w;
      weightSum += w;
    }
    return acc / weightSum;
  }

  void main() {
    vec2 uv = vec2(vUv.x, 1.0 - vUv.y);

    // Still & calm in Reading Mode; gentle breathing + parallax only in Gallery Mode.
    float breath = 1.014 + 0.01 * sin(uTime * 0.14) * uGalleryMode + uBlur * 0.05;
    float parallaxStrength = 0.011 * uGalleryMode * (1.0 - uFitMode);
    vec2 pan = vec2(
      sin(uTime * 0.09) * 0.007 * uGalleryMode + uMouse.x * parallaxStrength - uDrag * 0.045,
      cos(uTime * 0.08) * 0.005 * uGalleryMode + uMouse.y * parallaxStrength * 0.75
    );

    float dragStrength = abs(uDrag);
    if (dragStrength > 0.001 && uFitMode < 0.5) {
      float curve = (uv.y - 0.5) * (uv.y - 0.5);
      uv.x += uDrag * 0.032 * (0.45 - curve);
    }

    float p = clamp(uProgress, 0.0, 1.0);
    float waveEnvelope = sin(p * 3.14159265);
    vec2 flowCoord = uv * vec2(2.6, 1.9) + vec2(uTime * 0.08, p * 1.15 * uDirection);
    float n1 = fbm(flowCoord) - 0.5;
    float n2 = fbm(flowCoord + vec2(3.1, -1.8)) - 0.5;
    vec2 disp = vec2(n1, n2) * 0.068 * waveEnvelope;

    vec2 pushA = vec2(-uDirection * p * 0.055, 0.0) + disp * (0.65 + 0.5 * p);
    vec2 pushB = vec2(uDirection * (1.0 - p) * 0.055, 0.0) - disp * (1.15 - 0.5 * p);

    float chroma = 0.0055 * waveEnvelope * (1.0 - uBlur * 0.65);

    vec3 colA;
    vec3 colB;
    float maskA = 1.0;
    float maskB = 1.0;

    if (uFitMode > 0.5) {
      vec2 uvFitA = containUv(uv + pushA * 0.5, uResolution, uImgSizeA, maskA);
      vec2 uvFitB = containUv(uv + pushB * 0.5, uResolution, uImgSizeB, maskB);
      colA = mix(uBgColor, sampleOptical(uTexA, uvFitA, uBlur), maskA);
      colB = mix(uBgColor, sampleOptical(uTexB, uvFitB, uBlur), maskB);
    } else {
      vec2 uvA = coverUv(uv + pushA, uResolution, uImgSizeA, breath, pan);
      vec2 uvB = coverUv(uv + pushB, uResolution, uImgSizeB, breath, pan);

      if (chroma > 0.0004) {
        vec2 cOff = vec2(chroma * uDirection, chroma * 0.25);
        colA = vec3(
          sampleOptical(uTexA, clamp(uvA + cOff, 0.002, 0.998), uBlur).r,
          sampleOptical(uTexA, uvA, uBlur).g,
          sampleOptical(uTexA, clamp(uvA - cOff, 0.002, 0.998), uBlur).b
        );
        colB = vec3(
          sampleOptical(uTexB, clamp(uvB + cOff, 0.002, 0.998), uBlur).r,
          sampleOptical(uTexB, uvB, uBlur).g,
          sampleOptical(uTexB, clamp(uvB - cOff, 0.002, 0.998), uBlur).b
        );
      } else {
        colA = sampleOptical(uTexA, uvA, uBlur);
        colB = sampleOptical(uTexB, uvB, uBlur);
      }
    }

    float dissolveMask = smoothstep(0.0, 1.0, clamp(p * 1.28 - 0.14 + n1 * 0.28 * waveEnvelope, 0.0, 1.0));
    vec3 color = mix(colA, colB, dissolveMask);

    float luma = dot(color, vec3(0.299, 0.587, 0.114));
    color = mix(vec3(luma), color, 1.0 + uBlur * 0.2);

    float dist = length((vUv - 0.5) * vec2(1.18, 1.0));
    float vignette = smoothstep(0.32, 1.05, dist);
    color *= mix(1.0, 1.0 - vignette * 0.26, uGalleryMode * (1.0 - uFitMode * 0.5));

    float activeVeil = uVeilAlpha * (1.0 - uGalleryMode);
    float radialVeil = clamp(activeVeil + vignette * 0.08 * (1.0 - uGalleryMode), 0.0, 0.92);
    color = mix(color, uVeilColor, radialVeil);

    float grain = (hash21(gl_FragCoord.xy + fract(uTime) * 100.0) - 0.5) * 0.016;
    color += grain * (0.45 + 0.55 * uGalleryMode);

    gl_FragColor = vec4(clamp(color, 0.0, 1.0), 1.0);
  }
`;

function compileShader(gl, type, source) {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    console.warn("Gallery shader compile error:", gl.getShaderInfoLog(shader));
    gl.deleteShader(shader);
    return null;
  }
  return shader;
}

function createProgram(gl, vsSource, fsSource) {
  const vs = compileShader(gl, gl.VERTEX_SHADER, vsSource);
  const fs = compileShader(gl, gl.FRAGMENT_SHADER, fsSource);
  if (!vs || !fs) return null;
  const program = gl.createProgram();
  if (!program) return null;
  gl.attachShader(program, vs);
  gl.attachShader(program, fs);
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    console.warn("Gallery program link error:", gl.getProgramInfoLog(program));
    gl.deleteProgram(program);
    return null;
  }
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  return program;
}

function createTexture(gl) {
  const tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texImage2D(
    gl.TEXTURE_2D,
    0,
    gl.RGBA,
    1,
    1,
    0,
    gl.RGBA,
    gl.UNSIGNED_BYTE,
    new Uint8Array([26, 34, 44, 255]),
  );
  return tex;
}

function uploadImage(gl, tex, img) {
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
}

function loadImage(url) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.decoding = "async";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Failed to load ${url}`));
    img.src = url;
  });
}

export function createCinemaRenderer(canvas, { reducedMotion = false } = {}) {
  const gl =
    canvas.getContext("webgl", {
      alpha: false,
      antialias: false,
      depth: false,
      stencil: false,
      powerPreference: "high-performance",
      preserveDrawingBuffer: false,
    }) || canvas.getContext("experimental-webgl");

  if (!gl) return null;

  const program = createProgram(gl, VERTEX_SHADER, FRAGMENT_SHADER);
  if (!program) return null;

  const buffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(
    gl.ARRAY_BUFFER,
    new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
    gl.STATIC_DRAW,
  );

  const posLoc = gl.getAttribLocation(program, "aPosition");
  gl.useProgram(program);
  gl.enableVertexAttribArray(posLoc);
  gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0);

  const uniforms = {
    uTexA: gl.getUniformLocation(program, "uTexA"),
    uTexB: gl.getUniformLocation(program, "uTexB"),
    uResolution: gl.getUniformLocation(program, "uResolution"),
    uImgSizeA: gl.getUniformLocation(program, "uImgSizeA"),
    uImgSizeB: gl.getUniformLocation(program, "uImgSizeB"),
    uTime: gl.getUniformLocation(program, "uTime"),
    uProgress: gl.getUniformLocation(program, "uProgress"),
    uDirection: gl.getUniformLocation(program, "uDirection"),
    uBlur: gl.getUniformLocation(program, "uBlur"),
    uGalleryMode: gl.getUniformLocation(program, "uGalleryMode"),
    uFitMode: gl.getUniformLocation(program, "uFitMode"),
    uMouse: gl.getUniformLocation(program, "uMouse"),
    uDrag: gl.getUniformLocation(program, "uDrag"),
    uVeilColor: gl.getUniformLocation(program, "uVeilColor"),
    uVeilAlpha: gl.getUniformLocation(program, "uVeilAlpha"),
    uBgColor: gl.getUniformLocation(program, "uBgColor"),
  };

  const texA = createTexture(gl);
  const texB = createTexture(gl);

  const imageCache = new Map();
  let photos = [];
  let currentIndex = 0;
  let pendingIndex = -1;
  let imgSizeA = [1600, 1067];
  let imgSizeB = [1600, 1067];

  const state = {
    time: 0,
    progress: 1,
    direction: 1,
    transitionStart: 0,
    transitionDuration: reducedMotion ? 180 : 900,
    isTransitioning: false,

    blur: 1,
    targetBlur: 1,
    galleryMode: 0,
    targetGalleryMode: 0,
    fitMode: 0,
    targetFitMode: 0,

    mouseX: 0,
    mouseY: 0,
    targetMouseX: 0,
    targetMouseY: 0,
    drag: 0,
    targetDrag: 0,

    veilColor: [0.972, 0.972, 0.96],
    targetVeilColor: [0.972, 0.972, 0.96],
    veilAlpha: 0.76,
    targetVeilAlpha: 0.76,
    bgColor: [0.06, 0.075, 0.1],
    targetBgColor: [0.06, 0.075, 0.1],
  };

  let rafId = 0;
  let lastFrame = performance.now();
  let isDark = false;
  let hasFirstTexture = false;
  let dirty = true;

  function desiredScale() {
    // Half-res while heavily bokeh-blurred in Reading Mode (16x fewer pixels on Retina, identical visual softness);
    // full native Retina (up to 2x DPR) in Gallery Mode for razor-sharp 2.5K photography.
    if (state.targetGalleryMode > 0.5 || state.blur < 0.65) {
      return Math.min(window.devicePixelRatio || 1, 2);
    }
    return 0.5;
  }

  function resize() {
    const scale = desiredScale();
    const width = Math.max(1, Math.floor(window.innerWidth * scale));
    const height = Math.max(1, Math.floor(window.innerHeight * scale));
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
      gl.viewport(0, 0, width, height);
      dirty = true;
    }
  }

  function wake() {
    dirty = true;
    if (!rafId) {
      lastFrame = performance.now();
      rafId = requestAnimationFrame(render);
    }
  }

  function applyTheme(dark) {
    isDark = Boolean(dark);
    if (isDark) {
      state.targetVeilColor = [0.055, 0.071, 0.098];
      state.targetVeilAlpha = 0.7;
      state.targetBgColor = [0.05, 0.062, 0.085];
    } else {
      state.targetVeilColor = [0.972, 0.972, 0.96];
      state.targetVeilAlpha = 0.76;
      state.targetBgColor = [0.07, 0.082, 0.102];
    }
    wake();
  }

  function getAmbientUrl(photo) {
    // 480w (~25KB) is indistinguishable behind a 24-tap optical bokeh lens and makes first paint instant.
    return photo.thumbnail || photo.src;
  }

  function getPreviewUrl(photo) {
    const v960 = photo.variants?.find((v) => v.width >= 900);
    return v960 ? v960.src : photo.src;
  }

  function fetchCached(url) {
    if (imageCache.has(url)) return imageCache.get(url);
    const promise = loadImage(url).catch((err) => {
      imageCache.delete(url);
      throw err;
    });
    imageCache.set(url, promise);
    return promise;
  }

  function promoteFullRes(index) {
    const photo = photos[index];
    if (!photo) return;
    fetchCached(photo.src)
      .then((img) => {
        if (currentIndex !== index) return;
        uploadImage(gl, texB, img);
        imgSizeB = [
          img.naturalWidth || photo.width,
          img.naturalHeight || photo.height,
        ];
        if (!state.isTransitioning && state.progress >= 0.999) {
          uploadImage(gl, texA, img);
          imgSizeA = [...imgSizeB];
        }
        wake();
      })
      .catch(() => {});
  }

  function preloadNeighbors(index, highRes = false) {
    if (!photos.length || !highRes) return;
    const nextIdx = (index + 1) % photos.length;
    const prevIdx = (index - 1 + photos.length) % photos.length;
    fetchCached(photos[nextIdx].src).catch(() => {});
    fetchCached(photos[prevIdx].src).catch(() => {});
  }

  async function setPhotos(photoList, startIndex = 0) {
    photos = photoList;
    if (!photos.length) return;
    currentIndex = Math.max(0, Math.min(startIndex, photos.length - 1));
    const first = photos[currentIndex];
    const inCinema = state.targetGalleryMode > 0.5;
    try {
      const img = await fetchCached(
        inCinema ? first.src : getAmbientUrl(first),
      );
      uploadImage(gl, texA, img);
      uploadImage(gl, texB, img);
      imgSizeA = [
        img.naturalWidth || first.width,
        img.naturalHeight || first.height,
      ];
      imgSizeB = [...imgSizeA];
      state.progress = 1;
      hasFirstTexture = true;
      canvas.classList.add("is-ready");
      wake();
      if (inCinema) {
        preloadNeighbors(currentIndex, true);
      }
    } catch (err) {
      console.warn(err);
    }
  }

  async function goTo(index, { direction = 1, immediate = false } = {}) {
    if (!photos.length) return;
    const normalized = ((index % photos.length) + photos.length) % photos.length;
    const inCinema = state.targetGalleryMode > 0.5;
    if (normalized === currentIndex && hasFirstTexture && !state.isTransitioning) {
      if (inCinema) promoteFullRes(normalized);
      return;
    }

    pendingIndex = normalized;
    const targetPhoto = photos[normalized];
    const preferredUrl = inCinema
      ? targetPhoto.src
      : getAmbientUrl(targetPhoto);

    let nextImg;
    try {
      nextImg = await fetchCached(preferredUrl);
    } catch {
      try {
        nextImg = await fetchCached(getPreviewUrl(targetPhoto));
      } catch {
        return;
      }
    }
    if (pendingIndex !== normalized) return;

    if (hasFirstTexture) {
      const prevPhoto = photos[currentIndex];
      const prevUrl = imageCache.has(prevPhoto.src)
        ? prevPhoto.src
        : imageCache.has(getPreviewUrl(prevPhoto))
          ? getPreviewUrl(prevPhoto)
          : getAmbientUrl(prevPhoto);
      try {
        const prevImg = await fetchCached(prevUrl);
        uploadImage(gl, texA, prevImg);
        imgSizeA = [
          prevImg.naturalWidth || prevPhoto.width,
          prevImg.naturalHeight || prevPhoto.height,
        ];
      } catch {
        // Keep existing texA if reload fails
      }
    }

    uploadImage(gl, texB, nextImg);
    imgSizeB = [
      nextImg.naturalWidth || targetPhoto.width,
      nextImg.naturalHeight || targetPhoto.height,
    ];
    currentIndex = normalized;
    hasFirstTexture = true;
    canvas.classList.add("is-ready");

    if (immediate || reducedMotion) {
      uploadImage(gl, texA, nextImg);
      imgSizeA = [...imgSizeB];
      state.progress = 1;
      state.isTransitioning = false;
    } else {
      state.direction = direction >= 0 ? 1 : -1;
      state.progress = 0;
      state.transitionStart = performance.now();
      state.isTransitioning = true;
    }

    wake();
    preloadNeighbors(currentIndex, inCinema);
    if (inCinema && preferredUrl !== targetPhoto.src) {
      promoteFullRes(currentIndex);
    }
  }

  function setGalleryMode(active) {
    state.targetGalleryMode = active ? 1 : 0;
    state.targetBlur = active ? 0 : 1;
    if (!active) {
      state.targetFitMode = 0;
    } else if (photos[currentIndex]) {
      promoteFullRes(currentIndex);
      preloadNeighbors(currentIndex, true);
    }
    wake();
  }

  function setFitMode(contain) {
    state.targetFitMode = contain ? 1 : 0;
    wake();
  }

  function setPointer(nx, ny) {
    if (state.targetGalleryMode < 0.5) return;
    state.targetMouseX = Math.max(-1, Math.min(1, nx));
    state.targetMouseY = Math.max(-1, Math.min(1, ny));
    wake();
  }

  function setDrag(amount) {
    state.targetDrag = Math.max(-1, Math.min(1, amount));
    wake();
  }

  function easeOutQuart(t) {
    return 1 - Math.pow(1 - t, 4);
  }

  function isSettledInReadingMode() {
    if (state.targetGalleryMode > 0.5 || state.isTransitioning) return false;
    const eps = 0.0025;
    if (Math.abs(state.blur - state.targetBlur) > eps) return false;
    if (Math.abs(state.galleryMode - state.targetGalleryMode) > eps) return false;
    if (Math.abs(state.veilAlpha - state.targetVeilAlpha) > eps) return false;
    if (Math.abs(state.drag - state.targetDrag) > eps) return false;
    for (let i = 0; i < 3; i++) {
      if (Math.abs(state.veilColor[i] - state.targetVeilColor[i]) > eps) {
        return false;
      }
    }
    return true;
  }

  function render(now) {
    rafId = 0;
    if (document.hidden) {
      lastFrame = now;
      return;
    }

    const dt = Math.min(0.05, Math.max(0.001, (now - lastFrame) / 1000));
    lastFrame = now;

    if (!reducedMotion && state.targetGalleryMode > 0.5) {
      state.time += dt;
    }

    const lerpRate = reducedMotion ? 1 : 1 - Math.exp(-dt * 7.5);
    const fastLerp = reducedMotion ? 1 : 1 - Math.exp(-dt * 12);

    state.blur += (state.targetBlur - state.blur) * lerpRate;
    if (state.targetBlur === 0 && state.blur < 0.008) state.blur = 0;
    if (state.targetBlur === 1 && state.blur > 0.996) state.blur = 1;

    state.galleryMode += (state.targetGalleryMode - state.galleryMode) * lerpRate;
    state.fitMode += (state.targetFitMode - state.fitMode) * fastLerp;
    state.mouseX += (state.targetMouseX - state.mouseX) * (lerpRate * 0.65);
    state.mouseY += (state.targetMouseY - state.mouseY) * (lerpRate * 0.65);
    state.drag += (state.targetDrag - state.drag) * fastLerp;
    state.veilAlpha += (state.targetVeilAlpha - state.veilAlpha) * lerpRate;
    for (let i = 0; i < 3; i++) {
      state.veilColor[i] +=
        (state.targetVeilColor[i] - state.veilColor[i]) * lerpRate;
      state.bgColor[i] +=
        (state.targetBgColor[i] - state.bgColor[i]) * lerpRate;
    }

    if (state.isTransitioning) {
      const elapsed = now - state.transitionStart;
      const raw = Math.min(1, elapsed / state.transitionDuration);
      state.progress = easeOutQuart(raw);
      if (raw >= 1) {
        state.progress = 1;
        state.isTransitioning = false;
      }
    }

    resize();

    gl.useProgram(program);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, texA);
    gl.uniform1i(uniforms.uTexA, 0);

    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, texB);
    gl.uniform1i(uniforms.uTexB, 1);

    gl.uniform2f(uniforms.uResolution, canvas.width, canvas.height);
    gl.uniform2f(uniforms.uImgSizeA, imgSizeA[0], imgSizeA[1]);
    gl.uniform2f(uniforms.uImgSizeB, imgSizeB[0], imgSizeB[1]);
    gl.uniform1f(uniforms.uTime, state.time);
    gl.uniform1f(uniforms.uProgress, state.progress);
    gl.uniform1f(uniforms.uDirection, state.direction);
    gl.uniform1f(uniforms.uBlur, state.blur);
    gl.uniform1f(uniforms.uGalleryMode, state.galleryMode);
    gl.uniform1f(uniforms.uFitMode, state.fitMode);
    gl.uniform2f(uniforms.uMouse, state.mouseX, state.mouseY);
    gl.uniform1f(uniforms.uDrag, state.drag);
    gl.uniform3fv(uniforms.uVeilColor, state.veilColor);
    gl.uniform1f(uniforms.uVeilAlpha, state.veilAlpha);
    gl.uniform3fv(uniforms.uBgColor, state.bgColor);

    gl.drawArrays(gl.TRIANGLES, 0, 6);
    dirty = false;

    if (!isSettledInReadingMode()) {
      rafId = requestAnimationFrame(render);
    }
  }

  const onResize = () => wake();
  const onVisibility = () => {
    if (!document.hidden && (state.targetGalleryMode > 0.5 || dirty)) {
      wake();
    }
  };

  applyTheme(document.documentElement.dataset.theme === "dark");
  state.veilColor = [...state.targetVeilColor];
  state.veilAlpha = state.targetVeilAlpha;
  state.bgColor = [...state.targetBgColor];
  resize();
  wake();

  window.addEventListener("resize", onResize, { passive: true });
  document.addEventListener("visibilitychange", onVisibility);

  return {
    setPhotos,
    goTo,
    setGalleryMode,
    setFitMode,
    setPointer,
    setDrag,
    applyTheme,
    getIndex: () => currentIndex,
    destroy() {
      if (rafId) cancelAnimationFrame(rafId);
      window.removeEventListener("resize", onResize);
      document.removeEventListener("visibilitychange", onVisibility);
    },
  };
}
