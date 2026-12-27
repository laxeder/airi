interface StartupFallbackMessages {
  stage?: { startup?: { failed?: string, retry?: string, migrating?: string } }
  settings?: { dialogs?: { onboarding?: { retry?: string } } }
}

/** Serializes the labels of the inline splash that runs before Vue: the start error and the data update notice. */
export function serializeStartupFallbackLocales(locales: Record<string, StartupFallbackMessages>, localeRemap: Record<string, string>): string {
  const source = locales['pt-BR']?.stage?.startup
  if (!source?.failed || !source.retry || !source.migrating)
    throw new Error('Rótulos de inicialização em pt-BR são obrigatórios')

  const labels = Object.fromEntries(Object.entries(locales).map(([locale, messages]) => [locale, {
    failed: messages.stage?.startup?.failed ?? source.failed,
    retry: messages.stage?.startup?.retry ?? messages.settings?.dialogs?.onboarding?.retry ?? source.retry,
    migrating: messages.stage?.startup?.migrating ?? source.migrating,
  }]))

  return JSON.stringify({ labels, localeRemap }).replaceAll('<', '\\u003c')
}
