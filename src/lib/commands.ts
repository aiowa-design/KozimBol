// Разбор голосовых команд (казахский и русский). Чистая функция, покрыта тестами.
export type Category = 'pharmacy' | 'hospital' | 'stop' | 'shop' | 'cafe' | 'university' | 'public'
export type VisionMode = 'describe' | 'front' | 'left' | 'right' | 'text' | 'obstacles' | 'money' | 'color' | 'light' | 'bus'
export type PlaceKind = 'home' | 'work' | 'clinic' | 'custom'
export type ThemeName = 'light' | 'dark' | 'yellow' | 'onyellow' | 'blue' | 'max'
export type Page = 'home' | 'camera' | 'map' | 'assistant' | 'navigation' | 'profile'

export type Command =
  | { type: 'vision'; mode: VisionMode }
  | { type: 'find'; category: Category; route: boolean }
  | { type: 'go'; page: Page }
  | { type: 'lang'; lang: 'kk' | 'ru' }
  | { type: 'goPlace'; kind?: PlaceKind; name?: string }
  | { type: 'savePlace'; kind: PlaceKind; name?: string }
  | { type: 'mode'; mode: 'voice' | 'screen' }
  | { type: 'theme'; theme: ThemeName }
  | { type: 'rate'; dir: 'faster' | 'slower' }
  | { type: 'help' | 'repeat' | 'stop' | 'yes' | 'no' | 'unknown' | 'detail' | 'mark' | 'tutorial' | 'ok' }

const PLACE_WORDS: [PlaceKind, string[]][] = [
  ['home', ['үй', 'дом']],
  ['work', ['жұмыс', 'оқу', 'университетім', 'работ', 'учеб', 'учёб']],
  ['clinic', ['емханам', 'дәрігер', 'поликлиник', 'больниц', 'врач']],
]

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
  if (has('мен жақсымын', 'жақсымын', 'я в порядке', 'со мной все хорошо', 'все хорошо', 'всё хорошо', 'я в норме')) return { type: 'ok' }
  if (has('қайтала', 'повтори')) return { type: 'repeat' }
  if (has('толығырақ', 'толық айт', 'подробнее', 'подробней')) return { type: 'detail' }
  if (has('үйрет', 'оқыту', 'обучени', 'научи')) return { type: 'tutorial' }

  // Режимы и настройки голосом.
  if (has('дауыстық режим', 'голосовой режим', 'голосовом режиме')) return { type: 'mode', mode: 'voice' }
  if (has('экран режим', 'экранный режим', 'экранном режиме')) return { type: 'mode', mode: 'screen' }
  if (has('жылдамырақ', 'тезірек', 'быстрее')) return { type: 'rate', dir: 'faster' }
  if (has('баяуырақ', 'ақырынырақ', 'медленнее')) return { type: 'rate', dir: 'slower' }
  if (has('тақырып', 'тема', 'тему', 'түс схема', 'цветов')) {
    if (has('қараңғы', 'тёмн', 'темн')) return { type: 'theme', theme: 'dark' }
    if (has('сары фонда', 'черный на желтом', 'чёрный на жёлтом')) return { type: 'theme', theme: 'onyellow' }
    if (has('сары', 'желт', 'жёлт')) return { type: 'theme', theme: 'yellow' }
    if (has('көк', 'син')) return { type: 'theme', theme: 'blue' }
    if (has('контраст')) return { type: 'theme', theme: 'max' }
    if (has('ашық', 'светл')) return { type: 'theme', theme: 'light' }
  }

  // Мои места: «Осы жерді үй деп сақта», «Сохрани это место как работа», «Үйге апар», «Отведи домой».
  const placeKind = PLACE_WORDS.find(([, stems]) => has(...stems))?.[0]
  if (has('сақта', 'сохрани', 'запомни')) {
    const custom = /жерді (.+?) деп/.exec(text)?.[1] ?? /место как (.+)$/.exec(text)?.[1]
    const kind = placeKind ?? 'custom'
    if (kind !== 'custom' || custom) return { type: 'savePlace', kind, ...(kind === 'custom' ? { name: custom } : {}) }
  }
  if (placeKind && (has('домой') || has('апар', 'барам', 'барайын', 'бару', 'жету', 'отведи', 'проведи', 'веди', 'маршрут', 'как дойти', 'бағыт'))) {
    if (placeKind !== 'clinic' || has('емханам', 'моя поликлиник', 'мою поликлиник', 'моему врач', 'дәрігеріме')) return { type: 'goPlace', kind: placeKind }
  }
  if (has('кедергі бар', 'осы жерде кедергі', 'здесь препятствие', 'отметь препятствие', 'тут препятствие')) return { type: 'mark' }

  // Новые режимы камеры.
  if (has('ақша', 'теңге', 'тенге', 'купюр', 'банкнот', 'сколько денег', 'деньги')) return { type: 'vision', mode: 'money' }
  if (has('қандай түс', 'түсі қандай', 'какого цвета', 'какой цвет', 'цвет')) return { type: 'vision', mode: 'color' }
  if (has('жарық', 'свет')) return { type: 'vision', mode: 'light' }
  if (has('автобус', 'маршрутк', 'троллейбус')) return { type: 'vision', mode: 'bus' }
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
  if (has('басты', 'главн')) return { type: 'go', page: 'home' }
  if (has('камера')) return { type: 'go', page: 'camera' }
  if (has('карта')) return { type: 'go', page: 'map' }
  if (has('көмекші', 'помощник')) return { type: 'go', page: 'assistant' }
  if (has('навигац', 'маршрут', 'бағыт')) return { type: 'go', page: 'navigation' }
  if (has('профиль', 'баптау', 'настройк')) return { type: 'go', page: 'profile' }

  if (is('иә', 'ия', 'да', 'қос', 'включи', 'болады', 'хорошо')) return { type: 'yes' }
  if (is('жоқ', 'нет', 'керек', 'отмена')) return { type: 'no' }
  return { type: 'unknown' }
}

/** Ответ на вопрос первого запуска: голосовой помощник или экран. */
export function parseModeAnswer(input: string): 'voice' | 'screen' | null {
  const text = ` ${input.toLowerCase().replace(/ё/g, 'е').replace(/[^\p{L}\s]/gu, ' ').replace(/\s+/g, ' ').trim()}`
  const has = (...stems: string[]) => stems.some((s) => text.includes(` ${s}`))
  if (has('экран', 'өзім', 'жоқ', 'керек емес', 'сам', 'нет', 'не нужен', 'не надо')) return 'screen'
  if (has('керек', 'иә', 'ия', 'дауыс', 'көмекші', 'нужен', 'да', 'голос', 'помощник', 'надо')) return 'voice'
  return null
}
