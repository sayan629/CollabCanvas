import { promises as fs, constants, type ReadStream } from 'node:fs'
import { randomUUID } from 'node:crypto'
import { resolve, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/
export interface ImageStorage {
  beginStage(): Promise<{ id: string; path: string }>
  finishStage(id: string): Promise<void>
  stagePath(id: string): string
  promote(stageId: string, storageId: string): Promise<void>
  remove(storageId: string): Promise<void>
  open(storageId: string): Promise<ReadStream>
  list(): Promise<{ id: string; modifiedAt: number }[]>
}
export class LocalImageStorage implements ImageStorage {
  private root: string
  private active = new Set<string>()
  constructor(directory?: string) {
    const serverRoot = fileURLToPath(new URL('../', import.meta.url))
    this.root = resolve(serverRoot, directory ?? 'uploads')
  }
  private path(folder: 'staging' | 'images', id: string) {
    if (!uuid.test(id)) throw new Error('Invalid storage identifier.')
    return join(this.root, folder, id)
  }
  private async ensure() {
    for (const dir of [this.root, join(this.root, 'staging'), join(this.root, 'images')]) {
      await fs.mkdir(dir, { recursive: true, mode: 0o700 })
      const stat = await fs.lstat(dir)
      if (!stat.isDirectory() || stat.isSymbolicLink()) throw new Error('Invalid storage directory.')
    }
  }
  async beginStage() {
    await this.ensure()
    const id = randomUUID()
    this.active.add(id)
    return { id, path: this.path('staging', id) }
  }
  stagePath(id: string) { return this.path('staging', id) }
  async finishStage(id: string) {
    try { await fs.unlink(this.path('staging', id)) }
    catch (error) { if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error }
    finally { this.active.delete(id) }
  }
  async promote(stageId: string, storageId: string) {
    await this.ensure()
    const source = this.path('staging', stageId), dest = this.path('images', storageId)
    if (!(await fs.lstat(source)).isFile()) throw new Error('Invalid staged file.')
    await fs.link(source, dest)
  }
  async remove(id: string) {
    const path = this.path('images', id)
    try {
      const stat = await fs.lstat(path)
      if (!stat.isFile() || stat.isSymbolicLink()) throw new Error('Invalid stored file.')
      await fs.unlink(path)
    } catch (error) { if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error }
  }
  async open(id: string) {
    const path = this.path('images', id)
    const stat = await fs.lstat(path)
    if (!stat.isFile() || stat.isSymbolicLink()) throw new Error('Invalid stored file.')
    const handle = await fs.open(path, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0))
    return handle.createReadStream({ autoClose: true })
  }
  async list() {
    await this.ensure()
    const entries = await fs.readdir(join(this.root, 'images'), { withFileTypes: true })
    const files: { id: string; modifiedAt: number }[] = []
    for (const entry of entries) {
      if (!entry.isFile() || !uuid.test(entry.name) || this.active.has(entry.name)) continue
      const stat = await fs.lstat(this.path('images', entry.name))
      if (stat.isFile() && !stat.isSymbolicLink()) files.push({ id: entry.name, modifiedAt: stat.mtimeMs })
    }
    return files
  }
}
