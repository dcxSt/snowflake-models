// Grows many round crystals at once, a little of each in turn, for the chart on the front page.

const loading = fetch(new URL('../wasm/cylinder.wasm', import.meta.url))
  .then(file => file.arrayBuffer()).then(code => WebAssembly.instantiate(code));
let round = 0;

onmessage = async ({ data: { crystals, narrow, cells, dx, limit } }) => {
  const mine = ++round; // a newer request puts an end to this one
  const model = (await loading).instance.exports;
  let growing = crystals.map(({ id, cold, sigma }) => ({
    id, size: 0, at: model.create(cells, dx, sigma, model.side_barrier(cold, narrow), model.face_barrier(cold, narrow)),
  }));
  while (growing.length && mine === round) {
    for (const crystal of growing) {
      const { id, at } = crystal;
      const size = () => Math.max(model.radius(at), model.height(at));
      for (let i = 0; i < 3000 && size() <= crystal.size; i++) model.step(at);
      crystal.size = size();
      const froze = new Float32Array(model.memory.buffer, model.froze(at), cells * cells).slice();
      const done = crystal.size >= limit;
      postMessage({ id, narrow, froze, radius: model.radius(at), height: model.height(at), time: model.time(at), done }, [froze.buffer]);
    }
    growing = growing.filter(({ at, size }) => size < limit || model.discard(at));
    await new Promise(resolve => setTimeout(resolve)); // let a new request come in
  }
  for (const { at } of growing) model.discard(at);
};
