'use strict';

const assert = require('assert').strict;
const sharp = require('sharp');
const image = require('../services/image-manipulation');

async function png(width, height) {
  return sharp({ create: { width, height, channels: 3, background: '#357abc' } })
    .png()
    .toBuffer();
}

async function verifyOutput(file, width, height) {
  const metadata = await sharp(file.buffer).metadata();
  assert.strictEqual(metadata.format, 'png');
  assert.deepStrictEqual([metadata.width, metadata.height], [width, height]);
  assert.deepStrictEqual([file.width, file.height], [width, height]);
  assert.strictEqual(file.size, Math.round(file.buffer.length / 10) / 100);
}

async function run() {
  const settings = { responsiveDimensions: false, sizeOptimization: false };
  global.strapi = {
    plugins: { upload: { services: { upload: { getSettings: async () => settings } } } },
  };

  const file = {
    name: 'fixture.png',
    mime: 'image/png',
    ext: '.png',
    hash: 'fixture',
    buffer: await png(1200, 600),
  };
  assert.deepStrictEqual(await image.getDimensions(file.buffer), { width: 1200, height: 600 });
  assert.strictEqual((await image.optimize(file.buffer)).buffer, file.buffer);
  assert.deepStrictEqual(await image.generateResponsiveFormats(file), []);
  assert.strictEqual(await image.generateThumbnail({ buffer: await png(90, 60) }), null);

  const portrait = await image.generateThumbnail({ ...file, buffer: await png(300, 600) });
  await verifyOutput(portrait, 78, 156);
  assert.strictEqual(portrait.hash, 'thumbnail_fixture');

  settings.responsiveDimensions = true;
  settings.sizeOptimization = true;
  const formats = await image.generateResponsiveFormats(file);
  assert.deepStrictEqual(formats.map(({ key }) => key), ['large', 'medium', 'small']);
  for (const [index, width] of [1000, 750, 500].entries()) {
    await verifyOutput(formats[index].file, width, width / 2);
    assert.strictEqual(formats[index].file.hash, formats[index].key + '_fixture');
  }

  const optimized = await image.optimize(file.buffer);
  await verifyOutput({ ...optimized.info, buffer: optimized.buffer }, 1200, 600);

  const invalid = Buffer.from('not an image');
  assert.deepStrictEqual(await image.getDimensions(invalid), { width: null, height: null });
  assert.strictEqual(await image.generateThumbnail({ buffer: invalid }), null);
  assert.deepStrictEqual(await image.generateResponsiveFormats({ buffer: invalid }), []);
  assert.strictEqual((await image.optimize(invalid)).buffer, invalid);
  console.log('Image service: dimensions, thumbnails, responsive formats, optimization and fallbacks passed.');
}

run().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
