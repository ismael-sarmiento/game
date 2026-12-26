// The warm-up before «Jugar»: compiled once, side by side, for the pass that draws the city; and never leaves the
// renderer patched. three.js is replaced by a small double: this checks our code, not the GPU.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { registerHooks } from 'node:module';
import test from 'node:test';

const text = path => readFile(new URL('../' + path, import.meta.url), 'utf8');
const velocity = { matrix: null, setProjectionMatrix(m) { this.matrix = m; } };
globalThis.__velocity = velocity;
const names = ['pass', 'mrt', 'output', 'normalView', 'packNormalToRGB', 'unpackRGBToNormal', 'sample', 'metalness', 'roughness', 'vec2', 'vec3', 'vec4', 'screenUV', 'float', 'luminance', 'mix', 'smoothstep', 'uniform', 'renderOutput', 'bloom', 'ssr', 'ao', 'traa', 'fxaa', 'film', 'motionBlur', 'NIGHT', 'DUSK'];
const double = 'data:text/javascript,' + encodeURIComponent(names.map(n => `export const ${n} = () => ({});`).join('') + 'export const velocity = globalThis.__velocity;');
registerHooks({ resolve: (id, context, next) => (/^three\/|timeofday\.js$/.test(id) ? { url: double, shortCircuit: true } : next(id, context)) });
const { Pipeline, gpuIdle } = await import('../js/core/renderer.js');

class Backend { asked = []; createRenderPipeline(object, promises) { promises?.push(new Promise(done => this.asked.push(done))); } }
const setup = (scenePass) => {
  const pipeline = Object.create(Pipeline.prototype), backend = new Backend();
  Object.assign(pipeline, { pipeline: { renderer: { backend } }, scenePass, traaNode: { _originalProjectionMatrix: 'unjittered' } });
  return { pipeline, backend };
};
const tick = () => new Promise(r => setTimeout(r, 5));

test('warm-up: pipelines are requested side by side and all of them are awaited', async () => {
  const { pipeline, backend } = setup({
    async compileAsync(renderer) {   // like three.js: one object at a time, waiting for its promises
      assert.equal(velocity.matrix, 'unjittered');
      for (let k = 0; k < 3; k++) { const promises = []; renderer.backend.createRenderPipeline({}, promises); await Promise.all(promises); }
    },
  });
  let finished = false;
  const compiled = pipeline.compile().then(() => { finished = true; });
  await tick();
  assert.equal(backend.asked.length, 3);
  assert.equal(finished, false);
  backend.asked.forEach(done => done());
  await compiled;
  assert.equal(velocity.matrix, null);
  assert.equal(backend.createRenderPipeline, Backend.prototype.createRenderPipeline);
});

test('warm-up: a failed compilation still restores the renderer', async () => {
  const { pipeline, backend } = setup({ async compileAsync() { throw new Error('lost'); } });
  await assert.rejects(pipeline.compile(), /lost/);
  assert.equal(velocity.matrix, null);
  assert.equal(Object.hasOwn(backend, 'createRenderPipeline'), false);
});

test('gpuIdle: waits for the GPU, but neither for ever nor without WebGPU', async () => {
  let done; const renderer = { backend: { device: { queue: { onSubmittedWorkDone: () => new Promise(r => { done = r; }) } } } };
  let idle = false; const wait = gpuIdle(renderer).then(() => { idle = true; });
  await tick(); assert.equal(idle, false); done(); await wait;
  await gpuIdle(renderer, 5);
  await gpuIdle({ backend: {} });
});

test('boot: «Jugar» after the sky exists, the city is compiled and the GPU is idle', async () => {
  const main = await text('js/main.js');
  const order = ['sky.update(0.016', 'await pipeline.compile()', 'await gpuIdle(renderer)', "progress(100, 'boot.ready')", 'playBtn.disabled = false'].map(s => main.indexOf(s));
  assert.ok(order.every((at, k) => at > (order[k - 1] ?? 0)), String(order));
  assert.doesNotMatch(main, /renderer\.compileAsync/);
});

test('three.js still has the private details the warm-up relies on', async () => {
  const [three, traa] = await Promise.all([text('vendor/three/three.webgpu.js'), text('vendor/three/addons/tsl/display/TRAANode.js')]);
  assert.match(three, /this\.backend\.createRenderPipeline\( renderObject, promises \)/);
  assert.match(traa, /setProjectionMatrix\( this\._originalProjectionMatrix \)/);
});
