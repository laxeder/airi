import type { ChatSlicesCard, ToolContent } from '@proj-airi/core-agent'
import type { ExecutableTool, JSONSchema7 } from '@xsai/text'

import { getPromptText } from '@proj-airi/stage-shared/prompts'
import { tool } from '@xsai/text'
import { array, description, literal, nullable, object, parseJson, pipe, safeParse, strictObject, string, union } from 'valibot'
import { toJsonSchema } from 'xsschema'

import { problemsOfProgram } from '../libs/cards/program'
import { cardLanguagePrompt } from '../libs/cards/prompt'
import { ASK_QUESTIONS_TOOL_NAME } from './ask-questions'

export const DRAW_CARD_TOOL_NAME = 'builtIn_drawCard'

/**
 * What the tool returns. The chat renders it, and the model reads it as JSON.
 * - `rules`: the call had no program, so it returns how to write one.
 * - `problems`: the program does not draw. The model fixes it and calls again.
 * - `shown`: the card shows in the reply.
 */
export type DrawCardResult
  = | { status: 'rules', rules: string }
    | { status: 'problems', problems: string[] }
    | { status: 'shown' }

// A strict OpenAI-compatible provider rejects a tool whose properties are not all required, so `text` is nullable
// instead of optional.
const drawCardParameters = strictObject({
  program: pipe(string(), description('O programa openui-lang da carta, com todo valor escrito nele. Vazio na sua primeira carta da conversa, para obter as regras.')),
  text: nullable(pipe(string(), description('A carta como texto simples: a resposta e seus valores principais, em uma ou duas frases. Copiar, sincronização em nuvem e exportação mostram isso no lugar da carta. Null enquanto você só recebe as regras.'))),
})

const drawCardResultSchema = union([
  object({ status: literal('rules'), rules: string() }),
  object({ status: literal('problems'), problems: array(string()) }),
  object({ status: literal('shown') }),
])

// A finished call holds its arguments and its result as JSON text. The arguments also hold the summary that every call
// carries (see `stores/ai/chat-llm/tool-call-summary`), so the record reads only the fields of the card.
const recordedInputSchema = pipe(string(), parseJson(), object(drawCardParameters.entries))
const recordedResultSchema = pipe(string(), parseJson(), drawCardResultSchema)

/** The card of a finished call. A call that only got the rules, or whose program had problems, adds no card. */
function cardOf(args: string, result: unknown): ChatSlicesCard[] {
  const input = safeParse(recordedInputSchema, args)
  const outcome = safeParse(recordedResultSchema, result)
  if (!input.success || !outcome.success || outcome.output.status !== 'shown')
    return []
  return [{ type: 'card', program: input.output.program, text: input.output.text?.trim() ?? '' }]
}

/** Calls of the card tool add a card to the reply in place of the call. */
export const drawCardContent: ToolContent = { kind: 'card', contentOf: cardOf }

/** How readily the chat model draws a card in its reply. The owner picks one in Settings. */
export const REPLY_CARD_FREQUENCIES = ['low', 'medium', 'high'] as const

export type ReplyCardFrequency = (typeof REPLY_CARD_FREQUENCIES)[number]

/**
 * When to draw a card at each frequency. The system prompt and the tool description say the same. The frequencies
 * differ only in what can have a card. What stays text is the same at every frequency.
 */
function whenToDraw(frequency: ReplyCardFrequency) {
  return [
    getPromptText(`tools.draw-card.frequency.${frequency}`),
    getPromptText('tools.draw-card.stays-text'),
  ].filter(part => part.trim().length > 0).join(' ')
}

/**
 * The part of the system prompt that says when to draw a card. A tool in the tool list alone almost never gets
 * called for this, so the model would answer structured data in text.
 *
 * - A model that failed with tools gets no tools, so the part applies only while the tool is in the list.
 * - Speech, copy, quotes, and cloud sync read only the text of a reply, so the text still says the answer.
 * - `askQuestions` says whether the question tool is in the list. Without it, questions go in the text.
 */
export function composeDrawCardPrompt(frequency: ReplyCardFrequency, options: { askQuestions: boolean }) {
  const askQuestionsRule = options.askQuestions
    ? getPromptText('tools.draw-card.ask-questions-rule', { askQuestionsTool: ASK_QUESTIONS_TOOL_NAME })
    : getPromptText('tools.draw-card.text-questions-rule')
  return getPromptText('tools.draw-card.prompt', {
    toolName: DRAW_CARD_TOOL_NAME,
    whenToDraw: whenToDraw(frequency),
    askQuestionsTool: ASK_QUESTIONS_TOOL_NAME,
    askQuestionsRule,
  })
}

/** How to write the program of a reply card. The tool returns it on the first call, so a turn without a card does not carry it. */
function replyCardRules() {
  return [
    'These are the rules for the `program` argument of the card tool. The program is openui-lang, a declarative UI language. Write it only in that argument, never in your reply text.',
    '',
    cardLanguagePrompt('reply'),
    '',
    '## Reply cards',
    '',
    '- Write every value into the program. A reply card has no Query and no tools.',
    '- Keep each card on one subject: the answer first, then the facts that support it. Put more into Pages, Tabs, or a Fold instead of a long card.',
  ].join('\n')
}

/**
 * Creates the tool that shows a card inside a reply.
 *
 * The card is part of one answer. A call that draws becomes a card of the reply, with its text for places that cannot
 * draw it. A call without a program returns the rules, so the rules reach the model only when it draws a card.
 */
export async function createDrawCardTool(frequency: ReplyCardFrequency): Promise<ExecutableTool[]> {
  const parameters = await toJsonSchema(drawCardParameters) as JSONSchema7

  return [
    tool({
      name: DRAW_CARD_TOOL_NAME,
      description: [
        `Mostra uma carta dentro da sua resposta. ${whenToDraw(frequency)} Uma resposta pode conter várias cartas, uma para cada assunto. Ainda diga a resposta em si no texto da resposta.`,
        'Na sua primeira carta nesta conversa, chame-a com um programa vazio: ela retorna como escrever um. Depois chame-a de novo com o programa e o texto.',
        'O dono só vê uma carta que desenha. Quando o resultado listar problemas, corrija-os e chame de novo.',
      ].join('\n'),
      inputSchema: parameters,
      strict: true,
      execute: async (rawInput) => {
        const parsed = safeParse(drawCardParameters, rawInput)
        const program = parsed.success ? parsed.output.program.trim() : ''
        if (!program)
          return JSON.stringify({ status: 'rules', rules: replyCardRules() } satisfies DrawCardResult)
        const problems = await problemsOfProgram(program)
        if (!parsed.success || !parsed.output.text?.trim())
          problems.push('Escreva o `text` da carta: a resposta e seus valores principais em texto simples.')
        const result: DrawCardResult = problems.length > 0 ? { status: 'problems', problems } : { status: 'shown' }
        return JSON.stringify(result)
      },
    }),
  ]
}
