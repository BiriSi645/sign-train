import { describe, expect, it } from 'vitest';
import { confirmA, describeAHand, evaluateARoles, type AHold } from './alphabetA';
import { aHandColor, emptyATracking, stabilizeAPracticeFeedback, trackA } from './alphabetTracking';
import { createFreeRecognition } from './freeRecognition';

type FixturePoint = [number, number];
const aspect = 4 / 3;

function hand(wrist: FixturePoint, palm: FixturePoint) {
  const points = Array.from({ length: 21 }, () => ({ x: palm[0] / aspect, y: palm[1] }));
  points[0] = { x: wrist[0] / aspect, y: wrist[1] };
  return points;
}

function finger(
  points: ReturnType<typeof hand>,
  base: number,
  start: FixturePoint,
  end: FixturePoint,
) {
  for (let joint = 0; joint <= 3; joint++) {
    const t = joint / 3;
    points[base + joint] = {
      x: (start[0] + t * (end[0] - start[0])) / aspect,
      y: start[1] + t * (end[1] - start[1]),
    };
  }
}

function vHand(closed = false) {
  const points = hand([0.5, 0.74], [0.54, 0.55]);
  finger(points, 5, [0.46, 0.55], [closed ? 0.46 : 0.39, 0.35]);
  finger(points, 9, [0.54, 0.55], [closed ? 0.54 : 0.61, 0.35]);
  return points;
}

function pointer(tip: FixturePoint = [0.52, 0.45], base: FixturePoint = [0.33, 0.45]) {
  const points = hand([0.27, 0.61], [0.28, 0.5]);
  finger(points, 5, base, tip);
  return points;
}

function mirror(points: ReturnType<typeof hand>) {
  return points.map(({ x, y }) => ({ x: 1 - x, y }));
}

function observe(hands: ReturnType<typeof hand>[], now = 0, previous = emptyATracking) {
  return trackA(
    hands.map((points) => ({ points, reliable: true })),
    aspect,
    now,
    previous,
  );
}

describe('A pratiği ekran geri bildirimi', () => {
  const good = [vHand(), pointer()];
  const uncertain = [vHand(), pointer([0.49, 0.45], [0.25, 0.45])];
  const outside = [vHand(), pointer([0.37, 0.45], [0.27, 0.45])];

  function afterConfirmation(...frames: [number, typeof good][]) {
    let tracking = emptyATracking;
    let shown: AHold | null = null;
    return [
      ...[0, 100, 200, 300, 450].map((now): [number, typeof good] => [now, good]),
      ...frames,
    ].map(([now, hands]) => {
      const result = observe(hands, now, tracking);
      tracking = result.state;
      const display = stabilizeAPracticeFeedback(tracking, result.diagnostics, now, shown);
      shown = display.verified;
      return display.feedback;
    });
  }

  it('ilk onay için sabit pozu bekler ve tek belirsiz karede yazıyı değiştirmez', () => {
    expect(afterConfirmation([550, uncertain], [650, good])).toEqual([
      'place-index',
      'place-index',
      'place-index',
      'place-index',
      'matched',
      'matched',
      'matched',
    ]);
  });

  it('bir el kısa süre örtülür ve aynı poz dönerse onay ekranda kalır', () => {
    expect(afterConfirmation([550, [good[1]!]], [650, good]).slice(-2)).toEqual([
      'matched',
      'matched',
    ]);
  });

  it('belirsizlik uzadığında onayı kaldırır ve poz dönünce yeniden sabitlik bekler', () => {
    expect(
      afterConfirmation([550, uncertain], [650, uncertain], [750, uncertain], [850, good]).slice(
        -4,
      ),
    ).toEqual(['matched', 'matched', 'unverified', 'place-index']);
  });

  it('parmak açıklığın dışına çıkınca veya iki el kaybolunca onayı hemen kaldırır', () => {
    expect(afterConfirmation([550, outside]).at(-1)).toBe('place-index');
    expect(afterConfirmation([550, []]).at(-1)).not.toBe('matched');
  });
});

const posterA = [vHand(), pointer()].map((points) => points.map(({ x, y }) => ({ x, y: 1 - y })));

function recognizeA(hands: typeof posterA) {
  const room = createFreeRecognition();
  return [0, 100, 200, 300, 450, 550, 650].map((time, index) =>
    room.update(
      (index % 2 ? [...hands].reverse() : hands).map((points) => ({
        points,
        reliable: true,
      })),
      aspect,
      time,
    ),
  );
}

describe('Serbest tanımada A yönü', () => {
  it('afişteki normal A’yı, V aşağı bakarken tanır', () => {
    expect(recognizeA(posterA).at(-1)).toBe('A');
  });

  it('aynalanmış sağ-sol düzeninde aynı A’yı tanır', () => {
    expect(recognizeA(posterA.map(mirror)).at(-1)).toBe('A');
  });

  it('180 derece çevrilen A’yı A olarak tanımaz', () => {
    const inverted = posterA.map((points) => mirror(points).map(({ x, y }) => ({ x, y: 1 - y })));
    expect(recognizeA(inverted).every((guess) => !guess.split(' / ').includes('A'))).toBe(true);
  });
});

describe('Alfabe A kamera geometrisi', () => {
  it('tek el için iki el ister', () => {
    expect(observe([vHand()]).state.feedback).toBe('show-hands');
  });

  it('kapalı V için parmakların açılmasını ister', () => {
    expect(observe([vHand(true), pointer()]).state.feedback).toBe('make-v');
  });

  it('V dışında kalan yatay parmağı kabul etmez', () => {
    const result = observe([vHand(), pointer([0.37, 0.45], [0.27, 0.45])]);
    expect(result.state.feedback).toBe('place-index');
    expect(result.diagnostics.count).toBe(2);
    expect(result.diagnostics.hands.map((hand) => hand.role)).toEqual(['v', 'pointer']);
  });

  it('V içine giren eğik parmağı kabul etmez', () => {
    expect(observe([vHand(), pointer([0.5, 0.36])]).state.feedback).toBe('place-index');
  });

  it('uç V sınırına denk gelse de desteklenen parmak bölümü içerideyse geçerli sayar', () => {
    const result = observe([vHand(), pointer([0.575, 0.45])]);
    expect(result.diagnostics.positionCheck).toBe('entry');
    expect(result.state.hold).not.toBeNull();
  });

  it('önden görüntüde V boyunca kesişip diğer kenardan çıkan parmağı onaylamaz', () => {
    const v = vHand();
    const crossing = pointer([0.63, 0.45]);
    let state = emptyATracking;
    for (const now of [0, 100, 200, 300, 450]) {
      const result = observe([v, crossing], now, state);
      state = result.state;
      expect(result.diagnostics.positionCheck).toBe('insufficient-entry');
      expect(state.feedback).toBe('unverified');
      expect(state.hold).toBeNull();
    }
  });

  it('yalnız uç içerideyse yön yatay olsa bile giriş doğrulamaz', () => {
    const result = observe([vHand(), pointer([0.49, 0.45], [0.25, 0.45])]);
    expect(result.state.feedback).toBe('unverified');
    expect(result.state.hold).toBeNull();
  });

  it('orta eklem diğer elin eklemine sıçradığında güvenilir kareyi korur', () => {
    const v = vHand();
    const good = pointer();
    let state = emptyATracking;
    for (const now of [0, 100, 200, 300, 450]) state = observe([v, good], now, state).state;
    expect(state.feedback).toBe('matched');
    const corrupted = good.map((point) => ({ ...point }));
    corrupted[6] = { ...v[10]! };
    const jump = observe([v, corrupted], 550, state);
    expect(jump.diagnostics.positionCheck).toBe('tracking-jump');
    expect(jump.state.feedback).toBe('unverified');
    expect(jump.state.tracks).toBe(state.tracks);
    expect(jump.state.hold).toBeNull();
    const recovered = observe([good, v], 650, jump.state);
    expect(recovered.state.hold?.startedAt).toBe(650);
    expect(recovered.state.feedback).not.toBe('matched');
  });

  it('önizlemede rolü atanmış ve henüz atanmamış iki eli ayrı renklerle ayırır', () => {
    expect(aHandColor(null, 0)).not.toBe(aHandColor(null, 1));
    expect(aHandColor('v', 0)).not.toBe(aHandColor('pointer', 1));
    expect(aHandColor('v', 0)).toBe(aHandColor('v', 1));
  });

  it('iki aynalanmış el düzeninde ve iki model sıralamasında da rolleri bulur', () => {
    const v = vHand();
    const index = pointer();
    for (const [a, b] of [
      [v, index],
      [mirror(v), mirror(index)],
    ] as const) {
      const first = observe([a, b]);
      expect(first.state.hold).not.toBeNull();
      expect(first.diagnostics.hands.map((hand) => hand.role)).toEqual(['v', 'pointer']);
      const reordered = observe([b, a], 100, first.state);
      expect(reordered.diagnostics.hands.map((hand) => hand.role)).toEqual(['pointer', 'v']);
      expect(reordered.state.hold?.startedAt).toBe(0);
    }
  });

  it('tek kareyi onaylamaz; aynı poz farklı karelerde yeterince uzun kalınca onaylar', () => {
    const frame = evaluateARoles(describeAHand(vHand(), aspect), describeAHand(pointer(), aspect));
    let hold: AHold | null = null;
    for (const now of [0, 100, 200, 300, 400, 450]) {
      const result = confirmA(frame, now, hold);
      expect(result.feedback).toBe(now === 450 ? 'matched' : 'place-index');
      hold = result.hold;
    }
  });

  it('el kaybı, belirgin hareket veya uzun kare arası bekleyişi başa döndürür', () => {
    const frame = evaluateARoles(describeAHand(vHand(), aspect), describeAHand(pointer(), aspect));
    const hold = confirmA(frame, 100, confirmA(frame, 0, null).hold).hold;
    const lost = confirmA({ status: 'show-hands' }, 200, hold);
    expect(lost).toEqual({ hold: null, feedback: 'show-hands' });
    const moved = [vHand(), pointer()].map((points) =>
      points.map(({ x, y }) => ({ x, y: y + 0.08 })),
    );
    const shifted = evaluateARoles(
      describeAHand(moved[0]!, aspect),
      describeAHand(moved[1]!, aspect),
    );
    expect(shifted.status).toBe('candidate');
    expect(confirmA(shifted, 200, hold).hold?.startedAt).toBe(200);
    expect(confirmA(frame, 500, hold).hold?.startedAt).toBe(500);
  });

  it('örtüşmede el sayısı iki yerine bir olunca eksik rolü tutar ve geri dönüşte onayı sıfırlar', () => {
    const v = vHand();
    const index = pointer();
    let state = emptyATracking;
    for (const now of [0, 100, 200, 300, 450]) state = observe([v, index], now, state).state;
    expect(state.feedback).toBe('matched');

    const lost = observe([index], 550, state);
    expect(lost.diagnostics.count).toBe(1);
    expect(lost.diagnostics.hands[0]?.role).toBe('pointer');
    expect(lost.diagnostics.retainedRoles).toEqual(['v']);
    expect(lost.state.hold).toBeNull();
    expect(lost.state.feedback).toBe('looks-like');

    const recovered = observe([index, v], 650, lost.state);
    expect(recovered.diagnostics.count).toBe(2);
    expect(recovered.diagnostics.hands.map((hand) => hand.role)).toEqual(['pointer', 'v']);
    expect(recovered.state.feedback).not.toBe('matched');
    state = recovered.state;
    for (const now of [750, 850, 950, 1100]) state = observe([v, index], now, state).state;
    expect(state.feedback).toBe('matched');
  });

  it('iki güvenilir yaklaşım karesinden sonra kısa örtüşmede yalnız tahmin verir', () => {
    const v = vHand();
    const near = pointer([0.49, 0.45], [0.25, 0.45]);
    const first = observe([v, near], 0);
    expect(first.state.hold).toBeNull();
    expect(observe([v], 90, first.state).state.feedback).not.toBe('looks-like');
    const second = observe([near, v], 100, first.state);
    expect(second.state.hold).toBeNull();
    const overlap = observe([v], 190, second.state);
    expect(overlap.state.feedback).toBe('looks-like');
    expect(overlap.state.hold).toBeNull();
    expect(observe([v], 530, overlap.state).state.feedback).not.toBe('looks-like');
  });

  it('yalnız V şekli görüldüğünde A tahmini üretmez', () => {
    const first = observe([vHand()], 0);
    const next = observe([vHand()], 100, first.state);
    expect(next.state.approach).toBeNull();
    expect(next.state.feedback).toBe('show-hands');
  });

  it('parmak açıkça dışarıdaysa veya iki el kaybolursa önceki tahmini temizler', () => {
    const v = vHand();
    const near = pointer();
    const first = observe([v, near], 0);
    const history = observe([v, near], 100, first.state).state;
    expect(observe([v], 150, history).state.feedback).toBe('looks-like');
    const outside = pointer([0.37, 0.45], [0.27, 0.45]);
    const moved = observe([v, outside], 180, history);
    expect(moved.state.feedback).toBe('place-index');
    expect(moved.state.approach).toBeNull();
    expect(observe([v], 240, moved.state).state.feedback).not.toBe('looks-like');
    const gone = observe([], 180, history);
    expect(gone.state.approach).toBeNull();
    expect(observe([v], 240, gone.state).state.feedback).not.toBe('looks-like');
  });

  it('ikinci el kadraj kenarında güvenilirliğini kaybederse tahmini temizler', () => {
    const v = vHand();
    const near = pointer();
    const history = observe([v, near], 100, observe([v, near]).state).state;
    const cropped = trackA(
      [
        { points: v, reliable: true },
        { points: near, reliable: false },
      ],
      aspect,
      180,
      history,
    );
    expect(cropped.state.approach).toBeNull();
    expect(cropped.state.feedback).not.toBe('looks-like');
  });

  it('iki çakışan algılamayı iki güvenilir el saymaz ve bekleme mesajı verir', () => {
    const initial = observe([vHand(), pointer()]);
    const overlap = observe([vHand(), vHand()], 100, initial.state);
    expect(overlap.diagnostics.count).toBe(2);
    expect(overlap.diagnostics.hands.map((hand) => hand.role)).toEqual([null, null]);
    expect(overlap.diagnostics.retainedRoles).toEqual(['v', 'pointer']);
    expect(overlap.state.hold).toBeNull();
    const persistent = observe([vHand(), vHand()], 350, overlap.state);
    expect(persistent.state.feedback).toBe('steady');
    const expired = observe([vHand(), vHand()], 750, persistent.state);
    expect(expired.diagnostics.retainedRoles).toEqual([]);
  });
});
