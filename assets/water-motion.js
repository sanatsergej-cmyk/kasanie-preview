window.createWaterSurface = (canvas, image, compact) => {
  const gl = canvas.getContext('webgl', { alpha: false, antialias: false, powerPreference: 'low-power' });
  if (!gl) throw new Error('WebGL unavailable');

  const vertexSource = `
    attribute vec2 position;
    varying vec2 uv;
    void main() {
      uv = vec2(position.x * .5 + .5, .5 - position.y * .5);
      gl_Position = vec4(position, 0., 1.);
    }
  `;
  const fragmentSource = `
    precision highp float;
    uniform sampler2D photo;
    uniform vec2 cropScale, cropOffset, pointer;
    uniform float phase, pointerAge, aspect;
    varying vec2 uv;

    float waterMask(vec2 p) {
      float foreground = smoothstep(.63, .79, p.y) * smoothstep(.10, .46, p.x);
      float stream = smoothstep(.91, .985, p.x) * smoothstep(.09, .29, p.y);
      float back = smoothstep(.55, .8, p.x) * (1. - smoothstep(.12, .20, p.y));
      vec2 gap = max(max(vec2(.455, .183) - p, p - vec2(.925, .704)), 0.);
      float awayFromPeople = smoothstep(.001, .035, length(gap));
      return max(max(foreground, stream), back * .65) * awayFromPeople;
    }

    void main() {
      vec2 p = uv * cropScale + cropOffset;
      float mask = waterMask(p);
      float wave1 = dot(p, vec2(17., 32.)) - phase;
      float wave2 = dot(p, vec2(-24., 19.)) - 2. * phase;
      float wave3 = dot(p, vec2(40., 74.)) - 3. * phase;
      vec2 distortion = vec2(
        .014 * sin(wave1) + .008 * cos(wave2) + .0025 * sin(wave3),
        .006 * cos(wave1) + .004 * sin(wave2) + .0015 * cos(wave3)
      );

      vec2 distanceVector = (uv - pointer) * vec2(aspect, 1.);
      float radius = length(distanceVector);
      float waveFront = radius - pointerAge * .48;
      float ripple = sin(waveFront * 65.) * exp(-abs(waveFront) * 12.)
        * exp(-pointerAge * 1.45) * step(0., pointerAge);
      distortion += ripple * normalize(distanceVector + .00001) * .016 * cropScale;

      vec3 color = texture2D(photo, clamp(p + distortion * mask, 0., 1.)).rgb;
      float broadLight = sin(wave1 + sin(wave2) * 1.15) * .5 + .5;
      float fineLight = sin(wave3 + cos(wave2) * 1.7) * .5 + .5;
      float caustic = pow(broadLight, 5.) * (.43 + fineLight * .57);
      float nearWater = smoothstep(.55, .87, p.y);
      color += vec3(.18, .24, .22) * caustic * mask * (.45 + .55 * nearWater);
      color += mask * (ripple * .075 - .012) * vec3(.60, .89, 1.);
      gl_FragColor = vec4(color, 1.);
    }
  `;

  function compile(type, source) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader));
    return shader;
  }

  const program = gl.createProgram();
  gl.attachShader(program, compile(gl.VERTEX_SHADER, vertexSource));
  gl.attachShader(program, compile(gl.FRAGMENT_SHADER, fragmentSource));
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
  gl.useProgram(program);

  const buffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const position = gl.getAttribLocation(program, 'position');
  gl.enableVertexAttribArray(position);
  gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);

  const texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);

  const uniforms = Object.fromEntries(
    ['phase', 'cropScale', 'cropOffset', 'pointer', 'pointerAge', 'aspect'].map(
      name => [name, gl.getUniformLocation(program, name)]
    )
  );

  canvas.addEventListener('webglcontextlost', event => {
    event.preventDefault();
    canvas.hidden = true;
  });

  return (time, touch) => {
    if (gl.isContextLost()) return;
    const { clientWidth, clientHeight } = canvas;
    if (!clientWidth || !clientHeight) return;
    const density = Math.min(devicePixelRatio, 1.5, 1700 / clientWidth);
    const width = Math.round(clientWidth * density);
    const height = Math.round(clientHeight * density);
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
      gl.viewport(0, 0, width, height);
    }

    const scale = Math.max(clientWidth / image.naturalWidth, clientHeight / image.naturalHeight);
    const cropX = clientWidth / (image.naturalWidth * scale);
    const cropY = clientHeight / (image.naturalHeight * scale);
    gl.uniform2f(uniforms.cropScale, cropX, cropY);
    gl.uniform2f(uniforms.cropOffset, (1 - cropX) * (compact.matches ? .88 : .5), (1 - cropY) * .5);
    gl.uniform1f(uniforms.phase, (time % 9) * Math.PI * 2 / 9);
    gl.uniform2f(uniforms.pointer, touch.x, touch.y);
    gl.uniform1f(uniforms.pointerAge, Math.min(time - touch.time, 10));
    gl.uniform1f(uniforms.aspect, clientWidth / clientHeight);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  };
};
