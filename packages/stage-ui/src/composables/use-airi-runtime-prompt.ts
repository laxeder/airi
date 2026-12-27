import { computed } from 'vue'

import { EMOTION_EmotionMotionName_value, EMOTION_VALUES } from '../constants/emotions'
import { usePromptOverridesStore } from '../stores/prompts'

/** Returns the localized emotion and emoji prompt for each model request from the editable prompt catalog. */
export function useAiriRuntimePrompt() {
  const prompts = usePromptOverridesStore()

  return computed(() => {
    const emotions = EMOTION_VALUES
      .map(emotion => `- ${emotion} (Emoção para sentimento ${EMOTION_EmotionMotionName_value[emotion]})`)
      .join('\n')
    return prompts.resolve('chat.emotion-emoji', { emotions })
  })
}
