import assert from 'node:assert/strict';

// Используем тот же статический сервер, что и для проверки геометрии.
export async function checkGeography(browser, url, objects) {
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, reducedMotion: 'reduce',
  });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('response', r => { if (r.status() >= 400) errors.push(r.url()); });
  const el = selector => page.locator(selector);
  const tap = selector => el(selector).tap();
  try {
    await page.goto(url + '/index.html');
    await tap('a[href="subject.html?s=geography"]');
    await tap('a[href="trainer.html?s=geography&p=africa"]');
    await el('#map').waitFor();
    assert.equal(await el('.choice').count(), 4);
    assert.equal(await el('#subject-select').inputValue(), 'geography');
    await tap('#theme-switch [data-mode="dark"]');
    assert.equal(await el('#trainer-module').getAttribute('data-theme'), 'dark');

    // Короткая тема из одного объекта позволяет проверить повтор без привязки к случайному порядку.
    await el('#cat').selectOption('isl');
    await tap('#hint');
    await el('.choice').filter({ hasText: 'Мадагаскар' }).tap();
    await tap('#next');
    await tap('#again');
    await el('.choice').filter({ hasNotText: 'Мадагаскар' }).first().tap();
    await page.reload();
    assert.match(await el('#content h2').innerText(), /Мадагаскар/);
    await tap('#next');
    await tap('#again');
    await el('.choice').filter({ hasText: 'Мадагаскар' }).tap();
    await tap('#next');
    assert.equal(await el('#again').count(), 0);

    await el('#cat').selectOption('all');
    await tap('[data-mode="learn"]');
    assert.equal(await el('#study option').count(), objects.length);
    await tap('#layers');
    assert.ok(await el('#politics').isVisible());
    await tap('[data-mode="find"]');
    const question = await el('#content h2').innerText();
    await tap('#outline');
    assert.equal(await el('#outline').getAttribute('aria-pressed'), 'true');
    assert.ok(await el('#outline-base path[fill="#fff"]').isVisible());
    assert.ok(await el('#outline-water').isVisible());
    assert.ok(await el('#outline-borders').isVisible());
    assert.equal(await el('#features').evaluate(e => getComputedStyle(e).display), 'none');
    assert.equal(await el('#labels text').count(), 0);
    assert.equal(await el('#overlay > *').count(), 0);
    assert.equal(await el('#content h2').innerText(), question);
    await page.reload();
    await el('#outline-water').waitFor();
    assert.equal(await el('#content h2').innerText(), question);
    await tap('#layers');
    assert.equal(await el('#outline-borders').evaluate(e => getComputedStyle(e).display), 'none');
    await tap('#plus');
    assert.ok(await el('#minus').isEnabled());
    await tap('#home');
    await tap('#settings');
    await el('#length').selectOption(String(objects.length));
    await tap('#go');
    const remaining = new Map(objects.map(o => [o.name, o.anchor]));
    assert.equal(remaining.size, 41);
    while (remaining.size) {
      const name = await el('#content h2').innerText();
      assert.ok(remaining.has(name), 'Неожиданный объект ' + name);
      const [x, y] = await el('#map').evaluate((svg, anchor) => {
        const p = new DOMPoint(...anchor).matrixTransform(svg.getScreenCTM());
        return [p.x, p.y];
      }, remaining.get(name));
      await page.touchscreen.tap(x, y);
      assert.ok(await el('.result.good').isVisible(), name);
      await tap('#next');
      remaining.delete(name);
    }
    assert.equal(await el('#reverse').count(), 1);
    await tap('#reverse');
    await tap('#outline');
    assert.notEqual(await el('#features').evaluate(e => getComputedStyle(e).display), 'none');
    assert.equal(await el('#outline-base').evaluate(e => getComputedStyle(e).display), 'none');
    for (const [width, height] of [[320, 568], [844, 390], [1366, 850]]) {
      await page.setViewportSize({width, height});
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    }
    await tap('#breadcrumbs a[href="subject.html?s=geography"]');
    await el('.topic-card').waitFor();
    assert.deepEqual(errors, []);
    console.log('География · 41 объект, касания, атлас, повтор, сохранение и навигация проверены.');
  } finally {
    await page.close();
  }
}
