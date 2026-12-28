/** URL do painel web configurado fora do repositório; vazio desliga o painel. */
export const webPanelUrl = String(import.meta.env.VITE_AIRI_WEB_PANEL_URL || '').trim()

/** Rótulo opcional do botão na ilha; quando vazio usa o texto traduzido genérico. */
export const webPanelLabel = String(import.meta.env.VITE_AIRI_WEB_PANEL_LABEL || '').trim()

/** Abertura automática quando o serviço do painel informa uma sessão ativa. */
export const webPanelAutoOpen = String(import.meta.env.VITE_AIRI_WEB_PANEL_AUTO_OPEN ?? '1') !== '0'

export function hasWebPanel() {
  return /^https?:\/\//.test(webPanelUrl)
}
