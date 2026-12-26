type CategoryFamily = 'MOOD' | 'REPLY' | 'THEME' | 'SOURCE'

export const CATEGORIES = [
  {
    slug: 'tv',
    title: 'Vu à la télé',
    englishTitle: 'Seen on TV',
    family: 'SOURCE',
    emoji: 'television',
    productionMemeCount: 108
  },
  {
    slug: 'theater',
    title: 'Cinéma',
    englishTitle: 'Cinema',
    family: 'SOURCE',
    emoji: 'clapper-board',
    productionMemeCount: 81
  },
  {
    slug: 'angry',
    title: 'Énervé',
    englishTitle: 'Angry',
    family: 'MOOD',
    emoji: 'pouting-face',
    productionMemeCount: 42
  },
  {
    slug: 'youtube',
    title: 'YouTube',
    englishTitle: 'YouTube',
    family: 'SOURCE',
    emoji: 'play-button',
    productionMemeCount: 41
  },
  {
    slug: 'food',
    title: 'Nourriture',
    englishTitle: 'Food',
    family: 'THEME',
    emoji: 'hamburger',
    productionMemeCount: 37
  },
  {
    slug: 'insult',
    title: 'Insulte',
    englishTitle: 'Insult',
    family: 'REPLY',
    emoji: 'face-with-symbols-on-mouth',
    productionMemeCount: 36
  },
  {
    slug: 'work',
    title: 'Travail',
    englishTitle: 'Work',
    family: 'THEME',
    emoji: 'briefcase',
    productionMemeCount: 36
  },
  {
    slug: 'politics-in-france',
    title: 'Politique en France',
    englishTitle: 'Politics in France',
    family: 'THEME',
    emoji: 'classical-building',
    productionMemeCount: 30
  },
  {
    slug: 'happy',
    title: 'Heureux',
    englishTitle: 'Happy',
    family: 'MOOD',
    emoji: 'beaming-face-with-smiling-eyes',
    productionMemeCount: 24
  },
  {
    slug: 'fight',
    title: 'Bagarre',
    englishTitle: 'Fight',
    family: 'THEME',
    emoji: 'boxing-glove',
    productionMemeCount: 24
  },
  {
    slug: 'twitch',
    title: 'Twitch',
    englishTitle: 'Twitch',
    family: 'SOURCE',
    emoji: 'studio-microphone',
    productionMemeCount: 22
  },
  {
    slug: 'question',
    title: 'Question',
    englishTitle: 'Question',
    family: 'REPLY',
    emoji: 'thinking-face',
    productionMemeCount: 20
  },
  {
    slug: 'video-games',
    title: 'Jeux vidéo',
    englishTitle: 'Video Games',
    family: 'SOURCE',
    emoji: 'joystick',
    productionMemeCount: 20
  },
  {
    slug: 'celebrate',
    title: 'Célébrer',
    englishTitle: 'Celebrate',
    family: 'MOOD',
    emoji: 'partying-face',
    productionMemeCount: 19
  },
  {
    slug: 'beauf',
    title: 'Beauf',
    englishTitle: 'Trashy',
    family: 'THEME',
    emoji: 'billed-cap',
    productionMemeCount: 19
  },
  {
    slug: 'sad',
    title: 'Triste',
    englishTitle: 'Sad',
    family: 'MOOD',
    emoji: 'crying-face',
    productionMemeCount: 18
  },
  {
    slug: 'flirt',
    title: 'Drague',
    englishTitle: 'Flirt',
    family: 'REPLY',
    emoji: 'smirking-face',
    productionMemeCount: 17
  },
  {
    slug: 'sport',
    title: 'Sport',
    englishTitle: 'Sport',
    family: 'THEME',
    emoji: 'soccer-ball',
    productionMemeCount: 17
  },
  {
    slug: 'music',
    title: 'Son',
    englishTitle: 'Sound',
    family: 'SOURCE',
    emoji: 'musical-note',
    productionMemeCount: 15
  },
  {
    slug: 'cringe',
    title: 'Gênant',
    englishTitle: 'Cringe',
    family: 'MOOD',
    emoji: 'grimacing-face',
    productionMemeCount: 15
  },
  {
    slug: 'laught',
    title: 'Rire',
    englishTitle: 'Laugh',
    family: 'MOOD',
    emoji: 'face-with-tears-of-joy',
    productionMemeCount: 10
  },
  {
    slug: 'alcool',
    title: 'Alcool',
    englishTitle: 'Alcool',
    family: 'THEME',
    emoji: 'clinking-beer-mugs',
    productionMemeCount: 8
  },
  {
    slug: 'no',
    title: 'Non',
    englishTitle: 'No',
    family: 'REPLY',
    emoji: 'cross-mark',
    productionMemeCount: 6
  },
  {
    slug: 'thanks',
    title: 'Merci',
    englishTitle: 'Thanks',
    family: 'REPLY',
    emoji: 'folded-hands',
    productionMemeCount: 3
  }
] as const satisfies readonly {
  slug: string
  title: string
  englishTitle: string
  family: CategoryFamily
  emoji: string
  productionMemeCount: number
}[]
