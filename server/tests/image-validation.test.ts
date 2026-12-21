import { test } from 'node:test'
import assert from 'node:assert/strict'
import { promises as fs } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve, sep } from 'node:path'
import sharp from 'sharp'
import { LocalImageStorage } from '../src/imageStorage.js'
import { imageName, inspectImage, MAX_IMAGE_BYTES } from '../src/imageService.js'

test('image validation decodes supported formats and rejects spoofed files', async () => {
  const root = await fs.mkdtemp(join(tmpdir(), 'cc-images-'))
  try {
    const storage = new LocalImageStorage(root)
    for (const [format, mime, extension] of [['png', 'image/png', 'png'], ['jpeg', 'image/jpeg', 'jpg'], ['webp', 'image/webp', 'webp']] as const) {
      const buffer = await sharp({ create: { width: 8, height: 6, channels: 3, background: '#25C77A' } }).toFormat(format).toBuffer()
      const stage = await storage.beginStage()
      await fs.writeFile(stage.path, buffer)
      const result = await inspectImage(stage.path, 'sample.' + extension, mime, buffer.length)
      assert.equal(result.width, 8)
      assert.equal(result.height, 6)
      await assert.rejects(inspectImage(stage.path, 'sample.png', 'image/png', MAX_IMAGE_BYTES + 1))
      if (format !== 'png') await assert.rejects(inspectImage(stage.path, 'sample.png', 'image/png', buffer.length))
      await storage.finishStage(stage.id)
    }
    const stage = await storage.beginStage()
    await fs.writeFile(stage.path, Buffer.from([137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 0]))
    await assert.rejects(inspectImage(stage.path, 'broken.png', 'image/png', 12))
    await storage.finishStage(stage.id)
    for (const name of ['../bad.png', '..\\bad.png', 'bad.exe', 'bad\n.png'])
      assert.throws(() => imageName(name, 'image/png'))
    assert.throws(() => imageName('x.png', 'constructor'))
    assert.throws(() => storage.stagePath('../outside'))
  } finally {
    assert.ok(resolve(root).startsWith(resolve(tmpdir(), 'cc-images-') + sep) || resolve(root).startsWith(resolve(tmpdir()) + sep + 'cc-images-'))
    await fs.rm(root, { recursive: true, force: true })
  }
})
