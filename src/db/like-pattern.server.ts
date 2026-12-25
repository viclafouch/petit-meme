const LIKE_SPECIAL_CHARACTERS = /[\\%_]/gu

export const toLikeText = (text: string) => {
  return text.replaceAll(LIKE_SPECIAL_CHARACTERS, String.raw`\$&`)
}

export const toContainsPattern = (text: string) => {
  return `%${toLikeText(text)}%`
}
