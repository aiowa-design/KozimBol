// Разбор голосовых команд (казахский и русский). Чистая функция, покрыта тестами.
export type Category = 'pharmacy' | 'hospital' | 'stop' | 'shop' | 'cafe' | 'university' | 'public'
export type VisionMode = 'describe' | 'front' | 'left' | 'right' | 'text' | 'obstacles'
export type Page = 'home' | 'camera' | 'map' | 'assistant' | 'navigation' | 'profile'

export type Command =
  | { type: 'vision'; mode: VisionMode }
  | { type: 'find'; category: Category; route: boolean }
  | { type: 'go'; page: Page }
  | { type: 'lang'; lang: 'kk' | 'ru' }
  | { type: 'help' | 'repeat' | 'stop' | 'yes' | 'no' | 'unknown' }

const CATEGORIES: [Category, string[]][] = [
  ['pharmacy', ['дәріхана', 'аптек']],
  ['hospital', ['аурухана', 'емхана', 'больниц', 'поликлиник']],
  ['stop', ['аялдама', 'остановк']],
  ['shop', ['дүкен', 'магазин']],
  ['cafe', ['кафе', 'дәмхана', 'мейрамхана', 'асхана', 'ресторан', 'столов']],
  ['university', ['университет']],
  ['public', ['қоғамдық ғимарат', 'әкімдік', 'кітапхана', 'пошта', 'акимат', 'библиотек', 'почт', 'общественн']],
]

export function parseCommand(input: string): Command {
  const text = input.toLowerCase().replace(/ё/g, 'е').replace(/[^\p{L}\p{N}\s]/gu, ' ').replace(/\s+/g, ' ').trim()
  const words = text.split(' ')
  // Совпадение по началу слова: «оң» не должно находиться внутри «соң».
  const has = (...stems: string[]) => stems.some((s) => ` ${text}`.includes(` ${s}`))
  const is = (...exact: string[]) => words.length <= 3 && exact.some((w) => words.includes(w))

  if (has('тоқта', 'стоп', 'останови', 'хватит', 'жетеді', 'замолчи')) return { type: 'stop' }
  if (has('қайтала', 'повтори')) return { type: 'repeat' }
  if (has('орысша', 'на русском', 'по русски', 'русский язык', 'орыс тіл')) return { type: 'lang', lang: 'ru' }
  if (has('қазақша', 'қазақ тіл', 'на казахском', 'по казахски', 'казахский язык')) return { type: 'lang', lang: 'kk' }

  const category = CATEGORIES.find(([, stems]) => has(...stems))?.[0]
  // «Прочитай… аптека» — это чтение, а не поиск.
  if (has('оқы', 'прочитай', 'прочти', 'читай', 'жазуды', 'надпись', 'вывеск')) return { type: 'vision', mode: 'text' }
  if (category) {
    const route = has('жету', 'апар', 'бағыт', 'маршрут', 'проведи', 'добраться', 'дойти', 'отведи', 'как пройти')
    return { type: 'find', category, route }
  }

  if (has('кедергі', 'препятстви')) return { type: 'vision', mode: 'obstacles' }
  if (has('оң жақ', 'оң жағ', 'справа', 'правой стороны')) return { type: 'vision', mode: 'right' }
  if (has('сол жақ', 'сол жағ', 'слева', 'левой стороны')) return { type: 'vision', mode: 'left' }
  if (has('алдымда', 'алдыда', 'алда не', 'впереди', 'передо мной')) return { type: 'vision', mode: 'front' }
  if (has('айналам', 'айналаны', 'сипатта', 'опиши', 'описат', 'вокруг', 'что видишь', 'не көріп')) return { type: 'vision', mode: 'describe' }

  if (has('көмек', 'помощь', 'нұсқаулық', 'инструкц', 'что ты умеешь', 'не істей аласың') && !has('көмекші', 'помощник')) return { type: 'help' }
  if (has('басты', 'главн', 'домой')) return { type: 'go', page: 'home' }
  if (has('камера')) return { type: 'go', page: 'camera' }
  if (has('карта')) return { type: 'go', page: 'map' }
  if (has('көмекші', 'помощник')) return { type: 'go', page: 'assistant' }
  if (has('навигац', 'маршрут', 'бағыт')) return { type: 'go', page: 'navigation' }
  if (has('профиль', 'баптау', 'настройк')) return { type: 'go', page: 'profile' }

  if (is('иә', 'ия', 'да', 'қос', 'включи', 'болады', 'хорошо')) return { type: 'yes' }
  if (is('жоқ', 'нет', 'керек', 'отмена')) return { type: 'no' }
  return { type: 'unknown' }
}
