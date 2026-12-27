/** The locale that has every key. Every other locale falls back to it. */
const sourceLocale = 'pt-BR'

/**
 * Creates the vue-i18n options for the fallback to Brazilian Portuguese.
 *
 * A locale leaves out a key when its translation equals the pt-BR text, so its fallback to pt-BR is the design
 * and stays quiet. Only a key that pt-BR lacks goes to `report`, because then no locale has it. vue-i18n gives no
 * warning of its own while `missing` is set.
 */
export function createFallbackOptions(report: (message: string) => void) {
  // vue-i18n calls `missing` on each render, so one missing key can otherwise fill the console.
  const reported = new Set<string>()

  return {
    fallbackLocale: sourceLocale,
    fallbackWarn: false,
    missing: (locale: string, key: string): void => {
      if (locale !== sourceLocale || reported.has(key))
        return
      reported.add(key)
      report(`[i18n] pt-BR não tem mensagem para '${key}'. Adicione aos arquivos de locale pt-BR.`)
    },
  }
}
