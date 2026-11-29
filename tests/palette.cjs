/* Conferir cores realmente pintadas, não apenas a presença dos tokens no CSS. */
const assert = require('node:assert/strict');

function rgb(css) {
  const match = /^rgb\((\d+), (\d+), (\d+)\)$/.exec(css);
  assert.ok(match, `Era esperada uma cor opaca, mas veio ${css}`);
  return match.slice(1).map(Number);
}
function luminance(css) {
  const [r, g, b] = rgb(css).map((v) => {
    const n = v / 255;
    return n <= 0.04045 ? n / 12.92 : ((n + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function contrast(fg, bg) {
  const [lo, hi] = [luminance(fg), luminance(bg)].sort((a, b) => a - b);
  assert.ok((hi + 0.05) / (lo + 0.05) >= 4.5, `Contraste de texto insuficiente: ${fg} / ${bg}`);
}
const blue = ([r, g, b]) => b > 190 && b > g + 25 && g > r + 15;
const lime = ([r, g, b]) => g > 210 && r > 140 && r < g && b < 110;

async function overview(page) {
  const c = await page.evaluate(() => {
    const style = (s) => getComputedStyle(document.querySelector(s));
    const action = style('.fiscal-cta');
    return {
      scheme: style('html').colorScheme,
      base: style('html').backgroundColor,
      panel: style('.comparison-panel').backgroundColor,
      heading: style('h1').color,
      icon: style('.metric:not(.balance) .icon').stroke,
      description: style('.comparison-panel .panel-desc').color,
      action: action.backgroundColor,
      label: action.color,
      arcs: [...document.querySelectorAll('.donut circle')].map((n) => getComputedStyle(n).stroke),
      keys: [...document.querySelectorAll('.category-key .key')].map(
        (n) => getComputedStyle(n).backgroundColor,
      ),
    };
  });
  assert.equal(c.scheme, 'dark');
  assert.ok(luminance(c.base) < 0.05 && luminance(c.panel) < 0.08);
  assert.ok(blue(rgb(c.heading)) && blue(rgb(c.icon)));
  assert.ok(lime(rgb(c.action)));
  contrast(c.heading, c.base);
  contrast(c.description, c.panel);
  contrast(c.label, c.action);
  assert.deepEqual(c.arcs, c.keys, 'As fatias e suas legendas devem usar a mesma escala.');
  assert.equal(new Set(c.arcs).size, c.arcs.length);
}
async function form(page) {
  const { sheet, input, value, button, label } = await page.evaluate(() => {
    const style = (s) => getComputedStyle(document.querySelector(s));
    const field = style('#tx-form [name="title"]'),
      action = style('#tx-form [type="submit"]');
    return {
      sheet: style('.sheet').backgroundColor,
      input: field.backgroundColor,
      value: field.color,
      button: action.backgroundColor,
      label: action.color,
    };
  });
  assert.ok(luminance(sheet) < 0.08 && luminance(input) < 0.08);
  assert.ok(lime(rgb(button)));
  contrast(value, input);
  contrast(label, button);
}
module.exports = { overview, form };
