export const egoAlphabetUrl = 'https://isaretdili.ego.gov.tr/turk-isaret-dili-alfabesi/';

export const alphabet = [
  {
    letter: 'A',
    slug: 'a',
    reference: [
      'Bir elin işaret ve orta parmağını V şeklinde aç.',
      'Diğer elin işaret parmağını yatay olarak V’nin arasına getir.',
    ],
  },
  {
    letter: 'B',
    slug: 'b',
    reference: [
      'İki elinde de başparmak ve işaret parmağını birleştirip birer halka yap.',
      'İki halkayı birbirine değecek şekilde birleştir.',
    ],
  },
  { letter: 'C', slug: 'c', reference: ['Bir elinin işaret ve başparmağıyla C şekli yap.'] },
  {
    letter: 'Ç',
    slug: 'ç',
    reference: ['Bir elinle C yap.', 'Diğer elinle C’nin altında parmak şıklat.'],
  },
  {
    letter: 'D',
    slug: 'd',
    reference: ['Bir elinle C yap ve diğer elinin uzattığın işaret parmağının yanına koy.'],
  },
  { letter: 'E', slug: 'e', reference: ['İşaret, orta ve yüzük parmaklarını kaldır.'] },
  {
    letter: 'F',
    slug: 'f',
    reference: [
      'Bir elinin işaret ve başparmağını aç.',
      'Diğer elinin işaret parmağını aradaki boşluğa koy.',
    ],
  },
  { letter: 'G', slug: 'g', reference: ['İki elinle de C yap ve C şekillerini iç içe koy.'] },
  { letter: 'Ğ', slug: 'ğ', reference: ['G şeklini yap ve üstteki işaret parmağını oynat.'] },
  {
    letter: 'H',
    slug: 'h',
    reference: [
      'Bir elinde işaret ve serçe parmaklarını açıp aşağı doğru tut.',
      'Diğer elinin işaret parmağını bu iki parmağın arasına getir.',
    ],
  },
  { letter: 'I', slug: 'i-noktasiz', name: 'Noktasız I', reference: ['İşaret parmağını kaldır.'] },
  {
    letter: 'İ',
    slug: 'i-noktali',
    name: 'Noktalı İ',
    reference: [
      'I şeklini yap ve kaldırdığın işaret parmağının üstünde diğer elinle parmak şıklat.',
    ],
  },
  {
    letter: 'J',
    slug: 'j',
    reference: [
      'İşaret ve başparmağını aç. Başparmağını hafif bük.',
      'Diğer elini bu iki parmağın üzerinden geçir.',
    ],
  },
  {
    letter: 'K',
    slug: 'k',
    reference: [
      'Bir elinin bitişik işaret ve orta parmaklarını, diğer elinin işaret ve orta parmaklarının yanına 45 derece açıyla koy.',
    ],
  },
  { letter: 'L', slug: 'l', reference: ['J’nin başlangıçtaki el şeklini yap ve sabit tut.'] },
  { letter: 'M', slug: 'm', reference: ['İşaret ve orta parmaklarını kaldırıp yan yana koy.'] },
  { letter: 'N', slug: 'n', reference: ['M şeklindeki parmaklardan birini kapat.'] },
  { letter: 'O', slug: 'o', reference: ['B’deki halkalardan birini tek elle yap.'] },
  { letter: 'Ö', slug: 'ö', reference: ['O halkasının üstünde diğer elinle parmak şıklat.'] },
  {
    letter: 'P',
    slug: 'p',
    reference: ['Bir elinde yüzük parmağını aç ve işaret parmağını kıvır.'],
  },
  {
    letter: 'R',
    slug: 'r',
    reference: [
      'Bir elinde P şeklini yap. Yüzük parmağını aç ve işaret parmağını kıvır.',
      'Diğer elinin uzatılmış işaret parmağını bu el şekline yaklaştır.',
    ],
  },
  {
    letter: 'S',
    slug: 's',
    reference: [
      'İki elinle C yap.',
      'Parmak uçlarını, iki şekil birlikte S oluşturacak biçimde uç uca getir.',
    ],
  },
  { letter: 'Ş', slug: 'ş', reference: ['S şeklini yap ve alttaki parmağı oynat.'] },
  {
    letter: 'T',
    slug: 't',
    reference: ['İki işaret parmağını birbirine dik yerleştirip T şekli oluştur.'],
  },
  { letter: 'U', slug: 'u', reference: ['C şeklini açıklığı yukarı bakacak biçimde tut.'] },
  { letter: 'Ü', slug: 'ü', reference: ['U şeklinin üstünde diğer elinle parmak şıklat.'] },
  { letter: 'V', slug: 'v', reference: ['İşaret ve orta parmaklarını açarak iki işareti yap.'] },
  { letter: 'Y', slug: 'y', reference: ['V’nin altından diğer elinin işaret parmağını çek.'] },
  {
    letter: 'Z',
    slug: 'z',
    reference: [
      'Bir elinde işaret ve orta parmağınla iki işareti yap.',
      'Bu şekli diğer elinin uzattığın işaret parmağının üstüne koy.',
    ],
  },
] as const satisfies readonly AlphabetEntry[];

export type PracticeLetter = (typeof alphabet)[number]['letter'];

export interface AlphabetEntry {
  letter: string;
  slug: string;
  name?: string;
  sourceUrl?: string;
  reference: readonly string[];
}

export function alphabetEntry(letter: PracticeLetter): AlphabetEntry {
  return alphabet.find((entry) => entry.letter === letter)!;
}

export function letterPracticePath(letter: PracticeLetter) {
  return `/pratik/${encodeURIComponent(alphabetEntry(letter).slug)}/kamera`;
}

export function alphabetPracticeRoute(path: string) {
  const match = /^\/pratik\/([^/]+)(?:\/(?:kamera|kamerasiz))?$/.exec(path);
  if (!match?.[1]) return undefined;

  let slug;
  try {
    slug = decodeURIComponent(match[1]);
  } catch {
    return undefined;
  }
  return alphabet.find((item) => item.slug === slug)?.letter;
}
