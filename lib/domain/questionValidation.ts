export function validateQuestionDraft(draft: {
  text: string
  choices: string[]
  correctChoiceIndex: number | null
}): string | null {
  // Check 1: empty or whitespace-only text
  if (draft.text.trim() === '') {
    return 'Question text is required.'
  }

  // Check 2: fewer than 2 choices
  if (draft.choices.length < 2) {
    return 'At least 2 choices are required.'
  }

  // Check 3: any empty choice
  if (draft.choices.some((choice) => choice.trim() === '')) {
    return 'Choices cannot be empty.'
  }

  // Check 4: missing or out-of-range correct choice index
  if (
    draft.correctChoiceIndex === null ||
    draft.correctChoiceIndex < 0 ||
    draft.correctChoiceIndex >= draft.choices.length
  ) {
    return 'Select which choice is correct.'
  }

  // All checks passed
  return null
}
