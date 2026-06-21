import fs from 'fs'
import path from 'path'

/**
 * Almacén JSON simple y robusto en disco.
 * Evita dependencias nativas (SQLite) y funciona igual en Windows y Mac.
 */
export class JsonStore {
  constructor(filePath, defaults = {}) {
    this.filePath = filePath
    this.defaults = defaults
    this.data = this._load()
  }

  _load() {
    try {
      if (fs.existsSync(this.filePath)) {
        const raw = fs.readFileSync(this.filePath, 'utf-8')
        const parsed = JSON.parse(raw)
        return { ...structuredClone(this.defaults), ...parsed }
      }
    } catch (err) {
      console.error('[store] No se pudo leer', this.filePath, err)
    }
    return structuredClone(this.defaults)
  }

  save() {
    try {
      fs.mkdirSync(path.dirname(this.filePath), { recursive: true })
      fs.writeFileSync(this.filePath, JSON.stringify(this.data, null, 2), 'utf-8')
    } catch (err) {
      console.error('[store] No se pudo guardar', this.filePath, err)
      throw err
    }
  }

  get(key) {
    return key === undefined ? this.data : this.data[key]
  }

  set(patch) {
    this.data = { ...this.data, ...patch }
    this.save()
    return this.data
  }

  all() {
    return this.data
  }
}
