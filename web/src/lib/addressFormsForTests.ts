// The words that betray the other form of address. Each language speaks to the
// reader in one form: French, Indonesian, Malay, Hindi, Russian and Ukrainian
// politely, the rest as a friend would. Words that also mean something else
// (Italian "lei", Finnish "te") are left out.
const otherForm: Record<string, string> = {
  bg: 'вас ваш ваша ваше ваши вашия вашата вашето вашите можете искате изберете въведете влезте',
  ca: 'vostè vostre vostra vostres podeu voleu trieu introduïu torneu inicieu escriviu',
  cs: 'vás vám váš vaše vaši vašeho vašem vašich můžete chcete vyberte zadejte',
  el: 'σας εσάς εσείς μπορείτε θέλετε επιλέξτε διαλέξτε',
  es: 'usted ustedes seleccione introduzca pulse',
  et: 'teie teid teile teil saate valige sisestage',
  fa: 'شما کنید می‌کنید می‌توانید می‌خواهید دارید بزنید',
  fi: 'teidän teitä teille voitte valitkaa',
  fr: 'tu ton tes toi choisis veux peux',
  gl: 'vostede vostedes introduza prema',
  he: 'לכם שלכם אתכם אתם בחרו לחצו משלכם',
  hi: 'तुम तुम्हारा तुम्हारी तुम्हारे तुम्हें चुनो करो खोलो',
  hr: 'vas vam vaš vaša vaše vaši vašem možete želite odaberite unesite',
  hu: 'ön önt önnek önök válasszon kattintson próbálja jelszavát',
  id: 'kamu kau ponselmu',
  it: 'vostro vostra vostri vostre scelga inserisca',
  lt: 'jūs jūsų jums galite norite pasirinkite įveskite',
  lv: 'jūs jūsu jums varat vēlaties izvēlieties ievadiet',
  ms: 'kamu awak telefonmu',
  nl: 'uw uzelf',
  pl: 'państwo państwa możecie wybierzcie',
  pt: 'você vocês selecione introduza arraste compare recarregue',
  ro: 'dumneavoastră dvs puteți doriți alegeți introduceți',
  ru: 'ты тебя тебе твой твоя твоё твои твоего твоей твоих можешь хочешь выбери введи',
  sk: 'vás vám váš vaša vaše vaši vašej vášho môžete chcete vyberte zadajte',
  sl: 'vas vam vaš vaša vaše želite izberite vnesite',
  sr: 'вас вам ваш ваша ваше ваши можете желите изаберите унесите',
  tr: 'sizin sizi istiyorsanız isterseniz seçin',
  uk: 'ти тебе тобі твій твоя твоє твої твого твоєї твоїх можеш хочеш вибери введи',
}

/** The words of the other form in a text, in the order they appear. */
export function otherAddress(lang: string, text: string): string[] {
  const words = otherForm[lang]?.split(' ')
  if (!words) return []
  const inWord = '[\\p{L}\\p{M}\\u200c]'
  return text.replace(/\{\w+\}/g, '').match(new RegExp(`(?<!${inWord})(?:${words.join('|')})(?!${inWord})`, 'giu')) ?? []
}
