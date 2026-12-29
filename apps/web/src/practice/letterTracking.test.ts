import { describe, expect, it } from 'vitest';
import { alphabet, type PracticeLetter } from './alphabet';
import { trackA } from './alphabetTracking';
import { createFreeRecognition } from './freeRecognition';
import {
  createLetterTracking,
  letterEvaluator,
  updateLetter,
  type LetterTracking,
} from './letterTracking';
import type { Point } from './letterGeometry';

type XY = readonly [number, number];
type Finger = readonly [XY, XY, XY, XY];
type Fingers = Partial<Record<1 | 5 | 9 | 13 | 17, Finger>>;
const unit = 0.1;
const straight = (a: XY, b: XY): Finger => [
  a,
  [(a[0] * 2) / 3 + b[0] / 3, (a[1] * 2) / 3 + b[1] / 3],
  [a[0] / 3 + (b[0] * 2) / 3, a[1] / 3 + (b[1] * 2) / 3],
  b,
];
const curl = (x: number): Finger => [
  [x, 0],
  [x, -0.3],
  [x + 0.1, -0.22],
  [x + 0.12, 0.05],
];
const thumbFold: Finger = [
  [-0.36, 0.58],
  [-0.3, 0.37],
  [-0.15, 0.5],
  [-0.1, 0.44],
];
const index = straight([-0.24, 0], [-0.24, -1]);
const middle = straight([0, 0], [0, -1.1]);
const ringFinger = straight([0.24, 0], [0.29, -0.93]);
const pinky = straight([0.49, 0], [0.54, -0.92]);
const vFingers: Fingers = {
  5: straight([-0.24, 0], [-0.7, -1.05]),
  9: straight([0, 0], [0.45, -1.04]),
};
const cIndex: Finger = [
  [-0.24, 0],
  [-0.05, -0.62],
  [0.28, -0.68],
  [0.54, -0.34],
];
const cThumb: Finger = [
  [-0.36, 0.58],
  [-0.22, 0.46],
  [0.1, 0.4],
  [0.47, 0.3],
];
const cFingers: Fingers = { 1: cThumb, 5: cIndex };
const oFingers: Fingers = {
  1: [
    [-0.36, 0.58],
    [-0.22, 0.37],
    [0.28, 0.08],
    [0.54, -0.34],
  ],
  5: cIndex,
};
const lFingers: Fingers = {
  1: [
    [-0.38, 0.5],
    [-0.66, 0.45],
    [-0.91, 0.25],
    [-1.12, 0.26],
  ],
  5: index,
};
const pFingers: Fingers = { 5: curl(-0.24), 13: ringFinger };

function hand(origin: XY, fingers: Fingers = {}, angle = 0, mirror = false): Point[] {
  const all: Finger[] = [
    fingers[1] ?? thumbFold,
    fingers[5] ?? curl(-0.24),
    fingers[9] ?? curl(0),
    fingers[13] ?? curl(0.24),
    fingers[17] ?? curl(0.49),
  ];
  return [[0, 1] as XY, ...all.flat()].map(([rawX, y]) => {
    const x = mirror ? -rawX : rawX;
    return {
      x: origin[0] + unit * (x * Math.cos(angle) - y * Math.sin(angle)),
      y: origin[1] + unit * (x * Math.sin(angle) + y * Math.cos(angle)),
    };
  });
}

const singleIndex = (origin: XY) => hand(origin, { 5: index });
const c = (origin: XY) => hand(origin, cFingers);
const u = (origin: XY) => hand(origin, cFingers, -Math.PI / 2);
const o = (origin: XY) => hand(origin, oFingers);
const ringPair = (offset = 0) => [o([0.42, 0.45]), hand([0.528 + offset, 0.45], oFingers, 0, true)];
const v = (origin: XY) => hand(origin, vFingers);
const atIndex = ([x, y]: XY) => singleIndex([x + 0.024, y + 0.1]);
const twoC = [c([0.45, 0.43]), c([0.49, 0.457])];
const topS = c([0.43, 0.42]);
const bottomS = hand([0.53, 0.484], cFingers, 0, true);

// Approximate placement, in square image units, traced from the D screenshot.
const dReference = [
  [
    [422, 352],
    [363, 343],
    [328, 321],
    [284, 305],
    [249, 296],
    [351, 228],
    [314, 200],
    [276, 192],
    [247, 189],
    [388, 235],
    [299, 244],
    [305, 289],
    [322, 303],
    [404, 256],
    [321, 261],
    [329, 300],
    [350, 306],
    [409, 283],
    [347, 275],
    [352, 300],
    [371, 302],
  ],
  [
    [112, 446],
    [190, 429],
    [224, 395],
    [244, 375],
    [250, 398],
    [212, 314],
    [229, 270],
    [238, 240],
    [243, 212],
    [269, 328],
    [288, 350],
    [275, 353],
    [269, 340],
    [261, 342],
    [276, 363],
    [265, 367],
    [257, 356],
    [243, 365],
    [252, 385],
    [242, 390],
    [236, 380],
  ],
].map((points) => points.map(([x, y]) => ({ x: x! / 600, y: y! / 600 })));

const staticCases = {
  B: ringPair(),
  C: [c([0.5, 0.5])],
  D: dReference,
  E: [
    hand([0.5, 0.5], { 5: index, 9: middle, 13: ringFinger }, Math.PI / 2),
    atIndex([0.529, 0.445]),
  ],
  F: [hand([0.5, 0.5], lFingers), atIndex([0.432, 0.463])],
  G: twoC,
  H: [hand([0.5, 0.45], { 5: index, 17: pinky }, Math.PI), atIndex([0.49, 0.52])],
  I: [singleIndex([0.5, 0.5])],
  K: [
    hand([0.47, 0.48], { 5: index, 9: middle }),
    hand([0.44, 0.45], { 5: index, 9: middle }, Math.PI / 4),
  ],
  L: [hand([0.5, 0.5], lFingers)],
  M: [hand([0.46, 0.56], vFingers, Math.PI), hand([0.56, 0.56], vFingers, Math.PI)],
  N: [hand([0.46, 0.56], vFingers, Math.PI), hand([0.54, 0.56], { 5: index }, Math.PI)],
  O: [o([0.5, 0.5])],
  P: [hand([0.5, 0.5], pFingers)],
  R: [hand([0.46, 0.5], pFingers), atIndex([0.51, 0.43])],
  S: [topS, bottomS],
  T: [singleIndex([0.5, 0.5]), hand([0.38, 0.46], { 5: straight([0, -0.6], [1.8, -0.6]) })],
  U: [u([0.5, 0.5])],
  V: [v([0.5, 0.5])],
  Z: [v([0.5, 0.42]), hand([0.39, 0.51], { 5: straight([0, -0.6], [1.8, -0.6]) })],
} satisfies Partial<Record<PracticeLetter, Point[][]>>;

function snapActor(target: XY, released = false) {
  return hand(target, {
    1: [
      [-0.36, 0.58],
      [-0.28, 0.3],
      [-0.16, 0.17],
      [0, 0],
    ],
    5: [[-0.24, 0], [-0.18, -0.55], [0.1, -0.31], released ? [0.48, -0.36] : [0.03, -0.01]],
  });
}

function snap(base: Point[], target: XY) {
  const start = [base, snapActor(target)];
  const moved = [base, snapActor(target, true)];
  return { start, movement: [moved, [...moved].reverse()] };
}

const jBase = hand([0.5, 0.5], lFingers);
const jActor = (target: XY) => hand([target[0], target[1] - 0.1]);
const yBase = v([0.5, 0.4]);
const movingCases = {
  Ç: snap(c([0.5, 0.45]), [0.55, 0.51]),
  Ğ: {
    start: twoC,
    movement: [0.031, 0.04].map((shift) => [
      twoC[0]!.map((p, i) => (i === 8 ? { ...p, y: p.y - shift } : p)),
      twoC[1]!,
    ]),
  },
  İ: snap(singleIndex([0.5, 0.45]), [0.48, 0.29]),
  J: {
    start: [jBase, jActor([0.476, 0.4])],
    movement: [
      [jBase, jActor([0.431, 0.459])],
      [jBase, jActor([0.388, 0.526])],
    ],
  },
  Ö: snap(o([0.5, 0.45]), [0.553, 0.35]),
  Ş: {
    start: [topS, bottomS],
    movement: [0.031, 0.04].map((shift) => [
      topS,
      bottomS.map((p, i) => (i === 4 ? { ...p, y: p.y + shift } : p)),
    ]),
  },
  Ü: snap(u([0.5, 0.45]), [0.5, 0.34]),
  Y: {
    start: [yBase, atIndex([0.5, 0.46])],
    movement: [
      [yBase, atIndex([0.5, 0.53])],
      [yBase, atIndex([0.51, 0.55])],
    ],
  },
} satisfies Partial<Record<PracticeLetter, { start: Point[][]; movement: Point[][][] }>>;

function step(
  letter: PracticeLetter,
  hands: Point[][],
  time: number,
  state = createLetterTracking(letter),
) {
  return updateLetter(
    letter,
    hands.map((points) => ({ points, reliable: true })),
    1,
    time,
    state,
  );
}

function repeat(letter: PracticeLetter, hands: Point[][], initial?: LetterTracking) {
  let result = step(letter, hands, 0, initial);
  for (const time of [100, 200, 300, 450]) {
    result = step(letter, time % 200 ? [...hands].reverse() : hands, time, result.state);
  }
  return result;
}

function freeFrame(room: ReturnType<typeof createFreeRecognition>, hands: Point[][], time: number) {
  return room.update(
    hands.map((points) => ({ points, reliable: true })),
    1,
    time,
  );
}

function holdFree(room: ReturnType<typeof createFreeRecognition>, hands: Point[][], from = 0) {
  return Array.from({ length: 10 }, (_, i) => freeFrame(room, hands, from + i * 100));
}

describe('P ve R ortak el şekli', () => {
  it('tek elde açık yüzük ve kıvrık işaret parmağıyla P’yi tanır', () => {
    expect(repeat('P', staticCases.P).feedback).toBe('matched');
    expect(holdFree(createFreeRecognition(), staticCases.P).at(-1)).toBe('P');
    expect(repeat('R', staticCases.P).feedback).not.toBe('matched');
  });

  it.each([
    ['işaret parmağı açık', { ...pFingers, 5: index }],
    ['yüzük parmağı kapalı', { ...pFingers, 13: curl(0.24) }],
  ] satisfies [string, Fingers][])('%s durumunda P’yi onaylamaz', (_name, fingers) => {
    const hands = [hand([0.5, 0.5], fingers)];
    expect(repeat('P', hands).feedback).not.toBe('matched');
    expect(holdFree(createFreeRecognition(), hands).at(-1)?.split(' / ')).not.toContain('P');
  });

  it('P için diğer parmakların açık ya da kapalı olmasını şart koşmaz', () => {
    const hands = [hand([0.5, 0.5], { ...pFingers, 9: middle, 17: pinky })];
    expect(repeat('P', hands).feedback).toBe('matched');
    expect(holdFree(createFreeRecognition(), hands).at(-1)).toBe('P');
  });

  it('uzatılmış ikinci işaret parmağı P şekline yaklaşırsa R’yi tanır', () => {
    expect(repeat('R', staticCases.R).feedback).toBe('matched');
    expect(holdFree(createFreeRecognition(), [...staticCases.R].reverse()).at(-1)).toBe('R');
  });

  it('ikinci işaret parmağı uzakta kalırsa R’yi onaylamaz', () => {
    const hands = [staticCases.R[0]!, atIndex([0.69, 0.43])];
    expect(repeat('R', hands).feedback).not.toBe('matched');
    expect(holdFree(createFreeRecognition(), hands).at(-1)?.split(' / ')).not.toContain('R');
  });

  it('yakındaki ikinci el işaret parmağını uzatmazsa R’yi onaylamaz', () => {
    const hands = [staticCases.R[0]!, hand([0.51, 0.45])];
    expect(repeat('R', hands).feedback).not.toBe('matched');
    expect(holdFree(createFreeRecognition(), hands).at(-1)?.split(' / ')).not.toContain('R');
  });
});

describe('H işaret ve serçe aralığı', () => {
  it('aşağı bakan doğru H’yi her iki akışta algılar', () => {
    expect(repeat('H', staticCases.H).feedback).toBe('matched');
    expect(holdFree(createFreeRecognition(), staticCases.H).at(-1)).toBe('H');
  });

  it('sağ-sol aynasında ve ters el sıralamasında doğru H’yi algılar', () => {
    const mirrored = staticCases.H.map((points) => points.map(({ x, y }) => ({ x: 1 - x, y })));
    expect(repeat('H', [...mirrored].reverse()).feedback).toBe('matched');
    expect(holdFree(createFreeRecognition(), mirrored).at(-1)).toBe('H');
  });

  it.each([
    [
      'işaret ve yüzük açık',
      [hand([0.5, 0.45], { 5: index, 13: ringFinger }, Math.PI), staticCases.H[1]!],
    ],
    [
      'işaret ve serçe yukarı bakıyor',
      staticCases.H.map((points) => points.map(({ x, y }) => ({ x, y: 1 - y }))),
    ],
    ['ikinci işaret parmağı aralığın dışında', [staticCases.H[0]!, atIndex([0.56, 0.52])]],
  ] satisfies [string, Point[][]][])('%s durumunda H’yi onaylamaz', (_name, hands) => {
    expect(repeat('H', hands).feedback).not.toBe('matched');
    expect(holdFree(createFreeRecognition(), hands).at(-1)?.split(' / ')).not.toContain('H');
  });
});

describe('D çizgi ve kavis rolleri', () => {
  it('referansta kavis uçlarını parmağın iki farklı bölümünde kabul eder', () => {
    expect(repeat('D', dReference).feedback).toBe('matched');
    expect(holdFree(createFreeRecognition(), dReference).at(-1)).toBe('D');
  });

  it('aynalanmış referansta ve model el sırası değişince D’yi tanır', () => {
    const mirrored = dReference.map((points) => points.map(({ x, y }) => ({ x: 1 - x, y })));
    expect(repeat('D', [...mirrored].reverse()).feedback).toBe('matched');
    expect(holdFree(createFreeRecognition(), mirrored).at(-1)).toBe('D');
  });

  it.each([
    ['yalnız C', [dReference[0]!]],
    ['yalnız dikey çizgi', [dReference[1]!]],
    [
      'çizginin tersine açılan C',
      [dReference[0]!.map(({ x, y }) => ({ x: (2 * 248) / 600 - x, y })), dReference[1]!],
    ],
  ] satisfies [string, Point[][]][])('%s yerleşimini D diye onaylamaz', (_name, hands) => {
    expect(repeat('D', hands).feedback).not.toBe('matched');
    expect(holdFree(createFreeRecognition(), hands).at(-1)?.split(' / ')).not.toContain('D');
  });
});

describe('Serbest Tanıma Odası', () => {
  it('karşılıklı açık kavis görüldüğünde C tahmini yapar', () => {
    expect(holdFree(createFreeRecognition(), staticCases.C).at(-1)).toBe('C');
  });

  it('işaret parmağı açık, diğerleri kapalıyken noktasız I tahmini yapar', () => {
    expect(holdFree(createFreeRecognition(), staticCases.I).at(-1)).toBe('I');
  });

  it('C’nin başparmağı örtülünce uzamış işaret parmağını I olarak yorumlamaz', () => {
    const room = createFreeRecognition();
    expect(holdFree(room, staticCases.I).at(-1)).toBe('I');
    const obscuredC = hand([0.5, 0.5], { ...cFingers, 5: index });
    for (const joint of [2, 3, 4]) obscuredC[joint] = obscuredC[1]!;
    expect(holdFree(room, [obscuredC], 1000)).toEqual(Array<string>(10).fill(''));
  });

  it('tek güçlü adayı birkaç ardışık kareden sonra gösterir', () => {
    const results = holdFree(createFreeRecognition(), staticCases.O);
    expect(results.slice(0, -1)).toEqual(Array<string>(9).fill(''));
    expect(results.at(-1)).toBe('O');
  });

  it('iki güçlü aday arasında yön kanıtı birini dışlamıyorsa ikisini gösterir', () => {
    expect(holdFree(createFreeRecognition(), staticCases.U).at(-1)).toBe('C / U');
  });

  it.each([
    ['bilinmeyen yumruk', [hand([0.5, 0.5])]],
    ...Object.entries({
      M: staticCases.M,
      N: staticCases.N,
    }),
  ])('%s için tahmin üretmez', (_name, hands) => {
    expect(holdFree(createFreeRecognition(), hands)).toEqual(Array<string>(10).fill(''));
  });

  it.each([
    ['C', 'Ç'],
    ['G', 'Ğ'],
    ['I', 'İ'],
    ['L', 'J'],
    ['O', 'Ö'],
    ['S', 'Ş'],
    ['U', 'Ü'],
    ['V', 'Y'],
  ] as const)('%s başlangıcından %s hareketini ayırır', (base, moving) => {
    const still = holdFree(createFreeRecognition(), staticCases[base]);
    expect(still[0]).toBe('');
    expect(still.at(-1)?.split(' / ')).toContain(base);
    expect(still.every((value) => !value.includes(moving))).toBe(true);

    const fixture = movingCases[moving];
    const room = createFreeRecognition();
    expect(freeFrame(room, fixture.start, 0)).toBe('');
    expect(freeFrame(room, [...fixture.start].reverse(), 100)).toBe('');
    expect(freeFrame(room, fixture.movement[0]!, 200)).toBe('');
    expect(freeFrame(room, [...fixture.movement[1]!].reverse(), 300)).toBe('');
    expect(freeFrame(room, fixture.movement[1]!, 400)).toBe(moving);
  });

  it('ikinci el gözlem aralığında gelirse C tahminini erkenden göstermeden Ç’yi izler', () => {
    const room = createFreeRecognition();
    const { start, movement } = movingCases.Ç;
    for (const time of [0, 100, 200, 300, 400, 500, 600])
      expect(freeFrame(room, [start[0]!], time)).toBe('');
    expect(freeFrame(room, start, 700)).toBe('');
    expect(freeFrame(room, start, 800)).toBe('');
    expect(freeFrame(room, movement[0]!, 900)).toBe('');
    expect(freeFrame(room, movement[1]!, 1000)).toBe('');
    expect(freeFrame(room, movement[1]!, 1100)).toBe('Ç');
  });

  it('eller inince tahmini ve sonraki hareketi etkileyen geçmişi temizler', () => {
    const room = createFreeRecognition();
    expect(holdFree(room, staticCases.C).at(-1)).toBe('C');
    expect(freeFrame(room, [], 1000)).toBe('');
    expect(freeFrame(room, staticCases.C, 1100)).toBe('');
    expect(holdFree(room, staticCases.C, 1200).at(-1)).toBe('C');

    const { start, movement } = movingCases.Ç;
    freeFrame(room, start, 2200);
    freeFrame(room, start, 2300);
    freeFrame(room, movement[0]!, 2400);
    expect(freeFrame(room, [], 2500)).toBe('');
    expect(freeFrame(room, movement[1]!, 2600)).toBe('');
    expect(freeFrame(room, movement[1]!, 2700)).toBe('');
  });

  it('bozuk veya geciken kareden sonra önceki tahmini yeniden kullanmaz', () => {
    const room = createFreeRecognition();
    expect(holdFree(room, staticCases.O).at(-1)).toBe('O');
    expect(room.update([{ points: staticCases.O[0]!, reliable: false }], 1, 1000)).toBe('');
    expect(holdFree(room, staticCases.O, 1100).at(-1)).toBe('O');
    expect(freeFrame(room, staticCases.O, 2400)).toBe('');
  });
});

describe('B halkalarının yerleşimi', () => {
  it('iki halkanın kenarları birleşince B’yi her iki akışta tanır', () => {
    expect(repeat('B', ringPair()).feedback).toBe('matched');
    expect(holdFree(createFreeRecognition(), ringPair()).at(-1)).toBe('B');
  });

  it('küçük görünür boşlukta halkaları değdirmeyi ister', () => {
    const hands = ringPair(0.009);
    expect(repeat('B', hands).feedback).toBe('join-rings');
    expect(holdFree(createFreeRecognition(), hands).at(-1)).toBe('');
  });

  it('tek halka görünürken B’yi onaylamaz', () => {
    const hands = [ringPair()[0]!];
    expect(repeat('B', hands).feedback).toBe('missing');
    expect(holdFree(createFreeRecognition(), hands).at(-1)).toBe('O');
  });

  it('iki halka üst üste geldiğinde birleşmeyi doğrulamaz', () => {
    for (const hands of [ringPair(-0.035), [o([0.42, 0.45]), o([0.42, 0.45])]]) {
      expect(repeat('B', hands).feedback).toBe('ring-overlap');
      expect(holdFree(createFreeRecognition(), hands).at(-1)).toBe('');
    }
  });
});

describe('Kamera değerlendiricileri', () => {
  it('29 rotanın her birine farklı değerlendirici bağlar ve A için mevcut izleyiciyi kullanır', () => {
    expect(new Set(alphabet.map(({ letter }) => letterEvaluator(letter))).size).toBe(29);
    expect(letterEvaluator('A')).toBe(trackA);
  });

  it.each(Object.entries(staticCases))(
    '%s sabit pozunu ve eksik görüntüyü ayırır',
    (key, hands) => {
      const letter = key as keyof typeof staticCases;
      const result = repeat(letter, hands);
      expect(result.feedback).toBe(['M', 'N'].includes(letter) ? 'partial-verified' : 'matched');
      const missing = step(letter, hands.slice(1), 550, result.state);
      expect(missing.feedback).not.toBe('matched');
      expect(missing.feedback).not.toBe('partial-verified');
      const clipped = hands.map((points) =>
        points.map((point, i) => (i === 0 ? { ...point, x: 0 } : point)),
      );
      expect(repeat(letter, clipped).feedback).toBe('missing');
    },
  );

  it.each(Object.entries(movingCases))(
    '%s için başlangıç, gözlenen hareket ve iz kaybını ayırır',
    (key, fixture) => {
      const letter = key as keyof typeof movingCases;
      const first = step(letter, fixture.start, 0);
      const armed = step(letter, [...fixture.start].reverse(), 100, first.state);
      expect(armed.feedback).toBe('do-motion');
      expect(repeat(letter, fixture.start).feedback).not.toBe('matched');
      const firstMove = step(letter, fixture.movement[0]!, 200, armed.state);
      expect(firstMove.feedback).not.toBe('matched');
      const completed = step(letter, [...fixture.movement[1]!].reverse(), 300, firstMove.state);
      expect(completed.feedback).toBe('matched');
      expect(step(letter, [], 210, firstMove.state).feedback).toBe('motion-unverified');
    },
  );

  it.each([
    ['B', [o([0.3, 0.3]), o([0.6, 0.56])]],
    ['C', staticCases.O],
    ['D', staticCases.G],
    ['E', staticCases.I],
    ['F', [staticCases.F[0]!, atIndex([0.57, 0.47])]],
    ['G', staticCases.S],
    ['H', [staticCases.H[0]!, atIndex([0.63, 0.35])]],
    ['I', [hand([0.5, 0.5])]],
    ['K', staticCases.T],
    ['L', staticCases.V],
    ['M', staticCases.V],
    ['N', staticCases.M],
    ['O', staticCases.C],
    ['P', staticCases.I],
    ['R', staticCases.B],
    ['S', staticCases.G],
    ['T', staticCases.K],
    ['U', staticCases.C],
    ['V', staticCases.M],
    ['Z', staticCases.H],
  ] satisfies [PracticeLetter, Point[][]][])(
    '%s yakın fakat yanlış pozu onaylamaz',
    (letter, bad) => {
      const result = repeat(letter, bad);
      expect(result.feedback).not.toBe('matched');
      expect(result.feedback).not.toBe('partial-verified');
    },
  );

  it.each([
    ['Ç', staticCases.C],
    ['Ğ', staticCases.G],
    ['İ', staticCases.I],
    ['J', staticCases.L],
    ['Ö', staticCases.O],
    ['Ş', staticCases.S],
    ['Ü', staticCases.U],
    ['Y', staticCases.V],
  ] satisfies [PracticeLetter, Point[][]][])(
    '%s, karşılık gelen hareketsiz harfi kabul etmez',
    (letter, still) => {
      expect(repeat(letter, still).feedback).not.toBe('matched');
    },
  );

  it('harf değişiminde sabitlik ve hareket geçmişini taşımaz', () => {
    const start = movingCases.Ğ.start;
    const armed = repeat('Ğ', start).state;
    expect(armed.attempt?.armed).not.toBeNull();
    const result = step('G', start, 550, armed);
    expect(result.state.letter).toBe('G');
    expect(result.state.attempt?.count).toBe(1);
    expect(result.feedback).toBe('hold-shape');
  });

  it('şıklatma pozunda bütün el kayarsa şıklatma saymaz', () => {
    const [base, actor] = movingCases.Ç.start;
    const first = step('Ç', [base!, actor!], 0);
    let state = step('Ç', [base!, actor!], 100, first.state).state;
    for (const time of [200, 300, 400]) {
      const shifted = actor!.map((p) => ({ x: p.x + time / 10000, y: p.y }));
      const result = step('Ç', [base!, shifted], time, state);
      expect(result.feedback).not.toBe('matched');
      state = result.state;
    }
  });

  it('model sırası değişince rol renkleri fiziksel elleri izler', () => {
    const original = step('D', staticCases.D, 0);
    const reversed = step('D', [...staticCases.D].reverse(), 100, original.state);
    expect(original.colors).toEqual(['#7ef0cf', '#ffc480']);
    expect(reversed.colors).toEqual(['#ffc480', '#7ef0cf']);
  });

  it.each(['E', 'M', 'N'] as const)('%s tek el görünürken ikinci eli ister', (letter) => {
    expect(repeat(letter, [staticCases[letter][0]!]).feedback).toBe('support-missing');
  });

  it('E için uzakta duran ikinci el yeterli olmaz', () => {
    expect(repeat('E', [staticCases.E[0]!, atIndex([0.75, 0.43])]).feedback).toBe('wrong-shape');
  });

  it('E destek elinde çizimden kesinleşmeyen parmak kimliğini zorunlu kılmaz', () => {
    const support = hand([0.529, 0.545], { 9: middle });
    expect(repeat('E', [support, staticCases.E[0]!]).feedback).toBe('matched');
  });

  it('N, hangi taraftaki işaret–orta parmak çiftinin kısaldığını sabitlemez', () => {
    const pairOnLeft = hand([0.49, 0.56], { 9: middle }, Math.PI);
    const fullOnRight = hand([0.56, 0.56], vFingers, Math.PI);
    expect(repeat('N', [fullOnRight, pairOnLeft]).feedback).toBe('partial-verified');
    expect(repeat('N', staticCases.M).feedback).not.toBe('partial-verified');
  });

  it('B için birleşik halkaların yatay dizilmesini şart koşmaz', () => {
    const turned = ringPair().map((points) => points.map(({ x, y }) => ({ x: 1 - y, y: x })));
    expect(repeat('B', turned).feedback).toBe('matched');
  });

  it('P için elin ekranda belli bir yöne bakmasını koşul yapmaz', () => {
    expect(repeat('P', [hand([0.5, 0.5], pFingers, Math.PI)]).feedback).toBe('matched');
  });

  it('parmak diğer ele sıçrarsa aktif hareket onayını sıfırlar', () => {
    const [base, actor] = movingCases.Ç.start;
    const first = step('Ç', [base!, actor!], 0);
    const armed = step('Ç', [base!, actor!], 100, first.state);
    const corrupted = actor!.map((p, i) => (i === 8 ? base![8]! : p));
    const invalid = step('Ç', [base!, corrupted], 200, armed.state);
    expect(invalid.feedback).toBe('motion-unverified');
    expect(invalid.state.attempt).toBeNull();
  });

  it('üst C birlikte dönerse tek başına Ğ parmak hareketi saymaz', () => {
    const [upper, lower] = twoC;
    const first = step('Ğ', [upper!, lower!], 0);
    let state = step('Ğ', [upper!, lower!], 100, first.state).state;
    for (const time of [200, 300, 400]) {
      const rotated = hand([0.45, 0.43], cFingers, -0.33);
      const result = step('Ğ', [rotated, lower!], time, state);
      expect(result.feedback).toBe('do-motion');
      state = result.state;
    }
  });
});
