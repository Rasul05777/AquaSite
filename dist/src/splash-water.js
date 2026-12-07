const vertexSource = `
attribute vec2 position;
void main() { gl_Position = vec4(position, 0.0, 1.0); }
`;

const fragmentSource = `
precision mediump float;
uniform vec2 resolution;
uniform vec2 crop;
uniform sampler2D water;
uniform float time;

void main() {
  vec2 uv = gl_FragCoord.xy / resolution;
  vec2 p = (uv - 0.5) * crop + 0.5;
  float depth = mix(1.0, 0.35, smoothstep(0.0, 1.0, p.y));
  // Counter-traveling waves bend the photographed light, more strongly near the viewer.
  float a = sin(p.y * 24.0 + p.x * 11.0 - time * 2.3);
  float b = cos(p.x * 19.0 - p.y * 15.0 + time * 1.7);
  float c = sin(p.y * 53.0 + p.x * 12.0 - time * 2.8);
  vec2 bend = vec2(a * 0.027 + b * 0.014, b * 0.014 + c * 0.006) * depth;
  vec2 refracted = (p - 0.5) * 0.92 + 0.5 + bend;
  vec3 color = texture2D(water, vec2(refracted.x, 1.0 - refracted.y)).rgb;
  float sun = smoothstep(0.25, 1.0, p.y) * smoothstep(0.0, 1.0, p.x);
  color += vec3(0.035, 0.071, 0.072) * sun * (0.65 + 0.35 * c);
  gl_FragColor = vec4(color, 1.0);
}
`;

export function mountSplashWater(container, texture) {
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

    const frameAspect = width / height;
    const textureAspect = texture.naturalWidth / texture.naturalHeight;
    gl.uniform2f(gl.getUniformLocation(program, 'crop'),
      Math.min(1, frameAspect / textureAspect), Math.min(1, textureAspect / frameAspect));
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, texture);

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
