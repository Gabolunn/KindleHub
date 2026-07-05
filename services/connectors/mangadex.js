import { searchManga, getChapters, downloadChapter, getPages } from '../mangadex.js'

/**
 * Conector de MangaDex (fuente principal).
 * Catálogo enorme y buen soporte de español vía API oficial.
 */
export default {
  id: 'mangadex',
  name: 'MangaDex',
  primary: true,
  hasLanguages: true,

  async search(query) {
    const res = await searchManga(query)
    return res.map((r) => ({ ...r, source: 'mangadex' }))
  },

  async chapters(mangaId, { languages } = {}) {
    const res = await getChapters(mangaId, { languages })
    return res.map((c) => ({ ...c, source: 'mangadex' }))
  },

  async pages(payload) {
    return getPages(payload.chapterId, { dataSaver: payload.dataSaver })
  },

  async download(payload, { outDir, onProgress } = {}) {
    return downloadChapter(payload.chapterId, {
      outDir,
      fileBaseName: payload.fileBaseName,
      dataSaver: payload.dataSaver,
      onProgress
    })
  }
}
