import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { inflateSync } from "node:zlib";
import test from "node:test";

async function projectFile(relativePath) {
  return readFile(new URL(`../${relativePath}`, import.meta.url));
}

function pngMetadata(image) {
  assert.deepEqual([...image.subarray(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10]);
  return {
    width: image.readUInt32BE(16),
    height: image.readUInt32BE(20),
    bitDepth: image[24],
    colorType: image[25],
    interlace: image[28]
  };
}

function paeth(left, above, upperLeft) {
  const estimate = left + above - upperLeft;
  const leftDistance = Math.abs(estimate - left);
  const aboveDistance = Math.abs(estimate - above);
  const upperLeftDistance = Math.abs(estimate - upperLeft);
  if (leftDistance <= aboveDistance && leftDistance <= upperLeftDistance) {
    return left;
  }
  return aboveDistance <= upperLeftDistance ? above : upperLeft;
}

function alphaBounds(image) {
  const metadata = pngMetadata(image);
  assert.equal(metadata.bitDepth, 8);
  assert.equal(metadata.colorType, 6, "asset should use 8-bit RGBA pixels");
  assert.equal(metadata.interlace, 0, "asset should be non-interlaced");

  const chunks = [];
  for (let offset = 8; offset < image.length;) {
    const length = image.readUInt32BE(offset);
    const type = image.toString("ascii", offset + 4, offset + 8);
    if (type === "IDAT") {
      chunks.push(image.subarray(offset + 8, offset + 8 + length));
    }
    offset += 12 + length;
  }

  const bytesPerPixel = 4;
  const rowLength = metadata.width * bytesPerPixel;
  const encoded = inflateSync(Buffer.concat(chunks));
  const pixels = Buffer.alloc(rowLength * metadata.height);
  let encodedOffset = 0;
  let previous = Buffer.alloc(rowLength);

  for (let y = 0; y < metadata.height; y += 1) {
    const filter = encoded[encodedOffset++];
    const row = Buffer.alloc(rowLength);
    for (let x = 0; x < rowLength; x += 1) {
      const raw = encoded[encodedOffset++];
      const left = x >= bytesPerPixel ? row[x - bytesPerPixel] : 0;
      const above = previous[x];
      const upperLeft = x >= bytesPerPixel ? previous[x - bytesPerPixel] : 0;
      switch (filter) {
        case 0: row[x] = raw; break;
        case 1: row[x] = (raw + left) & 0xff; break;
        case 2: row[x] = (raw + above) & 0xff; break;
        case 3: row[x] = (raw + Math.floor((left + above) / 2)) & 0xff; break;
        case 4: row[x] = (raw + paeth(left, above, upperLeft)) & 0xff; break;
        default: throw new Error(`Unsupported PNG filter ${filter}`);
      }
    }
    row.copy(pixels, y * rowLength);
    previous = row;
  }

  let minX = metadata.width;
  let minY = metadata.height;
  let maxX = -1;
  let maxY = -1;
  for (let y = 0; y < metadata.height; y += 1) {
    for (let x = 0; x < metadata.width; x += 1) {
      const alpha = pixels[(y * rowLength) + (x * bytesPerPixel) + 3];
      if (alpha > 0) {
        minX = Math.min(minX, x);
        minY = Math.min(minY, y);
        maxX = Math.max(maxX, x);
        maxY = Math.max(maxY, y);
      }
    }
  }
  return { minX, minY, maxX, maxY };
}

test("required Chrome and Edge store graphics have exact production dimensions", async () => {
  const assets = new Map([
    ["store-assets/chrome/store-icon-128.png", [128, 128]],
    ["store-assets/edge/edge-logo-300.png", [300, 300]],
    ["store-assets/common/promo-440x280.png", [440, 280]],
    ["store-assets/screenshots/01-duplicate-warning-1280x800.png", [1280, 800]]
  ]);

  for (const [path, [width, height]] of assets) {
    const metadata = pngMetadata(await projectFile(path));
    assert.equal(metadata.width, width, `${path} width`);
    assert.equal(metadata.height, height, `${path} height`);
  }
});

test("Chrome store icon uses the required 96-pixel artwork area", async () => {
  const bounds = alphaBounds(await projectFile("store-assets/chrome/store-icon-128.png"));
  assert.deepEqual(bounds, { minX: 16, minY: 16, maxX: 111, maxY: 111 });
});

test("store listings contain complete, consistent submission metadata", async () => {
  const chrome = (await projectFile("store-listing/chrome.md")).toString("utf8");
  const edge = (await projectFile("store-listing/edge.md")).toString("utf8");
  const chromeDescription = chrome.match(/## Detailed description\s+([\s\S]*?)\s+## Single purpose/)?.[1];
  const edgeDescription = edge.match(/## Description\s+([\s\S]*?)\s+## Search terms/)?.[1];

  assert.ok(chromeDescription && chromeDescription.length >= 250);
  assert.ok(edgeDescription && edgeDescription.length >= 250 && edgeDescription.length <= 10_000);
  assert.match(chrome, /docs\/PRIVACY-CHROME\.md/);
  assert.match(edge, /docs\/PRIVACY-EDGE\.md/);
  assert.match(chrome, /niletronics@live\.com/);
  assert.match(edge, /niletronics@live\.com/);
  assert.doesNotMatch(edgeDescription, /Google Chrome|Chrome Web Store/);
});
