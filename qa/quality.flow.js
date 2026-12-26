// Browser body for kit/tools/browser_check.mjs, with ?debug=1&renderer=webgl&quality=medium. Lowering the quality while
// playing must not rebuild the shaders of the city: in WebGL2 that froze the game for 3-18 s.
const checks = [];
const check = (name, pass, detail) => checks.push({ name, pass: !!pass, detail });
const until = async (predicate, ms = 100000) => {
  for (let elapsed = 0; elapsed < ms; elapsed += 100) { if (predicate()) return true; await wait(100); }
  return !!predicate();
};
const play = document.getElementById('play'), intro = document.getElementById('intro');
await until(() => intro.hidden || !!intro.dataset.openingState, 15000);
intro.querySelector('[data-action="skip"]')?.click(); await wait(100); intro.querySelector('[data-action="enter"]')?.click();
await until(() => !play.disabled);
play.click(); await wait(1500);
const { game } = window.__isgame, { sun } = game.sky, gl = WebGL2RenderingContext.prototype, link = gl.linkProgram;
let programs = 0, gap = 0, last = performance.now(), on = true;
gl.linkProgram = function (p) { programs++; return link.call(this, p); };
const tick = (now) => { gap = Math.max(gap, now - last); last = now; if (on) requestAnimationFrame(tick); };
requestAnimationFrame((now) => { last = now; requestAnimationFrame(tick); });
const pick = async (level) => {
  const select = document.getElementById('set-quality');
  programs = gap = 0; select.value = level; select.dispatchEvent(new Event('change', { bubbles: true })); await wait(2500);
};
check('WebGL2 on Medium', game.backend === 'WebGL2' && game.level === 'medium', `${game.backend} ${game.level}`);
await pick('low');
check('Low keeps the shaders of the city', game.level === 'low' && programs < 10, `${programs} programs`);
check('Low does not freeze the game', gap < 2000, `${Math.round(gap)} ms`);
check('Low draws no sun shadow', sun.shadow.intensity === 0 && !sun.shadow.autoUpdate);
await pick('medium');
check('back on Medium the shadow returns without rebuilding', sun.shadow.intensity === 1 && sun.shadow.autoUpdate && sun.shadow.mapSize.x === 1024 && programs < 10 && gap < 2000, `${programs} programs, ${Math.round(gap)} ms`);
on = false; gl.linkProgram = link;
return { ok: checks.every(c => c.pass), notes: checks };
