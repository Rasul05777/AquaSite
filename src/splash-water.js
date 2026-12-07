const vertexSource = `
attribute vec2 position;
void main() { gl_Position = vec4(position, 0.0, 1.0); }
`;

const fragmentSource = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform vec2 resolution;
uniform float time;

vec2 seed(vec2 cell) {
  return fract(sin(vec2(dot(cell, vec2(27.1, 61.7)),
                       dot(cell, vec2(73.3, 19.3)))) * 437.57);
}

void main() {
  vec2 uv = gl_FragCoord.xy / resolution;
  float depth = 1.0 / (0.32 + (1.0 - uv.y) * 1.3);
  vec2 surface = vec2((uv.x - 0.5) * resolution.x / resolution.y * depth * 7.0,
                      depth * 6.0);
  vec2 swell = vec2(sin(surface.y * 1.8 + surface.x * 0.7 - time * 1.6),
                    cos(surface.x * 1.4 - surface.y - time * 1.2));
  vec2 crossWave = vec2(sin(surface.y * 2.8 - surface.x * 1.2 + time * 1.1),
                        sin(surface.x * 2.3 + surface.y * 2.0 - time * 1.5));
  vec2 warped = surface + swell * 0.32 + crossWave * 0.13;
  vec2 cell = floor(warped);
  vec2 local = fract(warped);

  // The narrow gaps between moving cells form the pool-floor light pattern.
  float first = 8.0;
  float second = 8.0;
  for (int y = -1; y <= 1; y++) {
    for (int x = -1; x <= 1; x++) {
      vec2 offset = vec2(float(x), float(y));
      vec2 random = seed(cell + offset);
      vec2 center = 0.28 + random * 0.44 + 0.13 * sin(random * 6.283 + time * vec2(1.2, 0.9));
      vec2 delta = offset + center - local;
      float distance = dot(delta, delta);
      second = min(second, max(first, distance));
      first = min(first, distance);
    }
  }

  float gap = second - first;
  float line = 1.0 - smoothstep(0.008, 0.046 + depth * 0.018, gap);
  float halo = 1.0 - smoothstep(0.04, 0.21, gap);
  float ripples = sin(surface.y * 5.2 + swell.x * 2.0 - time * 2.3);
  float sheen = pow(0.5 + 0.5 * ripples * sin(surface.x * 1.7 + swell.y), 4.0);
  float distanceFade = smoothstep(0.13, 0.92, uv.y);
  vec3 color = mix(vec3(0.017, 0.27, 0.43), vec3(0.08, 0.49, 0.59),
                   0.34 + 0.43 * distanceFade + 0.13 * swell.x);
  color += vec3(0.30, 0.55, 0.57) * sheen * (0.22 + 0.35 * distanceFade);
  float focus = 0.72 + 0.27 * crossWave.x * crossWave.y;
  color += vec3(0.52, 0.86, 0.88) * (line * 0.62 + halo * 0.22) * focus
         * (1.0 - distanceFade * 0.68);
  gl_FragColor = vec4(color, 1.0);
}
`;

export function mountSplashWater(container) {
  const canvas = document.createElement('canvas');
  const { width, height } = container.getBoundingClientRect();
  if (!width || !height) return null;
  const scale = Math.min(1, Math.sqrt(230000 / (width * height)));
  canvas.width = Math.max(1, Math.round(width * scale));
  canvas.height = Math.max(1, Math.round(height * scale));

  const gl = canvas.getContext('webgl', {
    alpha: false, antialias: false, depth: false, stencil: false,
    failIfMajorPerformanceCaveat: true
  });
  if (!gl) return null;

  const release = () => gl.getExtension('WEBGL_lose_context')?.loseContext();
  try {
    const program = gl.createProgram();
    for (const [type, source] of [[gl.VERTEX_SHADER, vertexSource], [gl.FRAGMENT_SHADER, fragmentSource]]) {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error('Water shader compilation failed');
      gl.attachShader(program, shader);
      gl.deleteShader(shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error('Water program unavailable');
    gl.useProgram(program);

    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const position = gl.getAttribLocation(program, 'position');
    gl.enableVertexAttribArray(position);
    gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.uniform2f(gl.getUniformLocation(program, 'resolution'), canvas.width, canvas.height);
    const time = gl.getUniformLocation(program, 'time');

    canvas.addEventListener('webglcontextlost', () => canvas.remove(), { once: true });
    container.append(canvas);
    return {
      draw(seconds) {
        if (gl.isContextLost()) return;
        gl.uniform1f(time, seconds);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      },
      destroy: release
    };
  } catch {
    release();
    return null;
  }
}
