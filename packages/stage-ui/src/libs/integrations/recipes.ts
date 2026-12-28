import type { IntegrationRecipeId } from './types'

export interface IntegrationRecipe {
  id: IntegrationRecipeId
  title: string
  description: string
  systemPrompt: string
}

/**
 * Ready-made scripts that shape what the model should extract from an incoming message.
 * The integration owner can add general and per-chat instructions on top of the selected script.
 */
export const INTEGRATION_RECIPES: IntegrationRecipe[] = [
  {
    id: 'mention-watcher',
    title: 'Avisar menções e pedidos',
    description: 'Foca no que foi dito para o dono ou pede uma ação dele. Bom para grupos.',
    systemPrompt: 'Analise a mensagem procurando menções ao dono, perguntas diretas, pedidos de ação ou algo que exija uma resposta dele. Explique o que a pessoa quer e sugira o que o dono deve responder ou fazer. Se a mensagem não for direcionada ao dono e não precisar de atenção dele, responda apenas IGNORAR.',
  },
  {
    id: 'reply-helper',
    title: 'Sugerir resposta',
    description: 'Diz o que o dono deveria responder à mensagem, em tom natural.',
    systemPrompt: 'Prepare o que o dono deveria responder a esta mensagem. Deixe claro o que deve ser dito, em português do Brasil e em tom natural. Se não fizer sentido responder, responda apenas IGNORAR.',
  },
  {
    id: 'summarize',
    title: 'Resumir mensagem ou conversa',
    description: 'Resume o conteúdo recebido e destaca os pontos importantes.',
    systemPrompt: 'Resuma o conteúdo recebido em poucos pontos objetivos, destacando decisões, prazos e informações importantes para o dono. Se não houver nada útil, responda apenas IGNORAR.',
  },
  {
    id: 'extract-tasks',
    title: 'Extrair tarefas e lembretes',
    description: 'Lista tarefas, compromissos e prazos que aparecem na mensagem.',
    systemPrompt: 'Extraia da mensagem as tarefas, compromissos, prazos ou lembretes que o dono precisa acompanhar. Diga o que precisa ser feito e quando. Se não houver nenhum, responda apenas IGNORAR.',
  },
  {
    id: 'custom',
    title: 'Personalizado',
    description: 'Usa apenas as instruções gerais da integração e as instruções deste chat.',
    systemPrompt: '',
  },
]

export function getIntegrationRecipe(id: IntegrationRecipeId | string | undefined): IntegrationRecipe {
  return INTEGRATION_RECIPES.find(recipe => recipe.id === id) ?? INTEGRATION_RECIPES[0]
}

export const DEFAULT_INTEGRATION_GENERAL_PROMPT = 'Sempre que chegar uma mensagem, leia com atenção e me diga o que está acontecendo e o que eu deveria responder ou fazer. Foque em menções a mim, pedidos diretos e informações que eu não posso perder.'
