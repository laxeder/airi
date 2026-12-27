import type {
  Live2DExpressionControl,
  Live2DMotionControl,
} from '@proj-airi/stage-ui-live2d/controls/manifest'

import { getPromptText } from '@proj-airi/stage-shared/prompts'

type PromptResolver = (id: string, variables?: Record<string, string | number | boolean | null | undefined>) => string

/**
 * Builds the ACT instructions for the enabled controls of one Live2D model.
 *
 * The returned prompt contains only exact runtime identifiers. It is empty
 * when the current model does not expose an enabled expression or motion.
 * The text comes from the owner-editable prompt catalog (pt-BR defaults).
 */
export function formatLive2DActPrompt(
  expressions: readonly Live2DExpressionControl[],
  motions: readonly Live2DMotionControl[],
  resolve: PromptResolver = (id, variables) => getPromptText(id, variables),
): string {
  if (expressions.length === 0 && motions.length === 0)
    return ''

  const expressionSection = expressions.length > 0
    ? resolve('character.live2d-expression', {
        exampleExpression: JSON.stringify(expressions[0].name),
        expressions: expressions.map(expression => `- ${JSON.stringify(expression.name)}`).join('\n'),
      })
    : ''

  const motionSection = motions.length > 0
    ? resolve('character.live2d-motion', {
        exampleMotion: JSON.stringify(motions[0].fileName),
        motions: motions.map(motion => `- ${JSON.stringify(motion.fileName)}`).join('\n'),
      })
    : ''

  return resolve('character.live2d-act', {
    expressionsSection: expressionSection,
    motionsSection: motionSection,
  })
}
