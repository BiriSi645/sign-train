import type { PracticeLetter } from './alphabet';
import { bRingPlacement } from './bRings';
import {
  adjacent,
  between,
  cShape,
  directionCos,
  distance,
  distanceToSegment,
  dot,
  extended,
  folded,
  indexMiddle,
  indexUp,
  inGap,
  lShape,
  midpoint,
  norm,
  pairScale,
  projection,
  pShape,
  ring,
  spreadThumbIndex,
  sub,
  triple,
  uShape,
  vShape,
  type Hand,
  type HandCheck,
  type Point,
} from './letterGeometry';

export type Roles = readonly [Hand, Hand?];
type PairCheck = (first: Hand, second: Hand) => boolean;
type Motion = (start: Roles, frames: readonly Roles[], elapsed: number) => boolean;
export interface LetterRule {
  hands: 1 | 2;
  starts: (roles: Roles) => boolean;
  motion?: Motion;
  keepsReference?: (roles: Roles) => boolean;
  partial?: string;
  singleClue?: HandCheck;
}

const one = (check: HandCheck, partial?: string): LetterRule => ({
  hands: 1,
  starts: ([hand]) => check(hand),
  ...(partial ? { partial } : {}),
});

const two = (check: PairCheck, partial?: string): LetterRule => ({
  hands: 2,
  starts: ([a, b]) => Boolean(b && check(a, b)),
  ...(partial ? { partial } : {}),
});

const moving = (start: PairCheck, reference: PairCheck, motion: Motion): LetterRule => ({
  ...two(start),
  keepsReference: two(reference).starts,
  motion,
});

function dShape(curve: Hand, stemHand: Hand) {
  const stem = stemHand.fingers.index;
  if (
    !indexUp(stemHand) ||
    !(['middle', 'ring', 'pinky'] as const).every((name) => folded(stemHand, name)) ||
    stem.axis.y >= 0 ||
    Math.abs(stem.axis.x) > -0.55 * stem.axis.y
  )
    return false;

  const { thumb, index } = curve.fingers;
  const scale = pairScale(curve, stemHand);
  const [upper, lower] =
    thumb.tip.y < index.tip.y ? [thumb.tip, index.tip] : [index.tip, thumb.tip];
  const upperOnStem = projection(upper, stem.base, stem.tip);
  const lowerOnStem = projection(lower, stem.base, stem.tip);
  const middleOnStem = projection(curve.aperture, stem.base, stem.tip).t;
  const closest = {
    x: stem.base.x + middleOnStem * stem.axis.x,
    y: stem.base.y + middleOnStem * stem.axis.y,
  };
  // In a D the C can look shallow from the camera angle. Check the opening
  // as a whole relative to the stem, even when the terminal bones look flat.
  const bow = Math.max(
    ...[thumb, index].flatMap(({ base, joint, distal, tip }) => [
      projection(joint, base, tip).offset,
      projection(distal, base, tip).offset,
    ]),
  );
  return (
    Math.min(thumb.span, index.span) >= 0.34 * curve.scale &&
    between(distance(upper, lower) / curve.scale, 0.35, 1.25) &&
    bow >= 0.055 * curve.scale &&
    Math.abs(curve.opening.x) >= 0.35 * curve.scale &&
    dot(sub(closest, curve.aperture), curve.opening) >= -0.05 * scale * norm(curve.opening) &&
    distance(upper, stem.tip) <= 0.34 * scale &&
    between(lowerOnStem.t, 0.12, 0.76) &&
    upperOnStem.t - lowerOnStem.t >= 0.22 &&
    lowerOnStem.offset <= 0.31 * scale
  );
}

function hShape(reference: Hand, pointer: Hand) {
  const { index, pinky } = reference.fingers;
  if (
    !indexUp(reference) ||
    !extended(reference, 'pinky') ||
    extended(reference, 'middle') ||
    extended(reference, 'ring') ||
    !indexUp(pointer) ||
    ![index, pinky].every(({ axis }) => axis.y > Math.abs(axis.x))
  )
    return false;

  // Image Y grows down. Compare the two finger edges at the pointer's height.
  const target = pointer.fingers.index.tip;
  const along = [index, pinky].map(({ base, axis }) => (target.y - base.y) / axis.y);
  const edges = [index, pinky].map(({ base, axis }, i) => base.x + along[i]! * axis.x);
  const left = Math.min(...edges);
  const right = Math.max(...edges);
  const inset = 0.08 * reference.scale;
  return (
    along.every((position) => between(position, 0.16, 1.1)) &&
    between(target.x, left + inset, right - inset)
  );
}

function rShape(base: Hand, pointer: Hand) {
  if (!pShape(base) || !indexUp(pointer)) return false;
  const target = pointer.fingers.index.tip;
  const limit = 0.46 * pairScale(base, pointer);
  return [base.fingers.index, base.fingers.ring].some(
    ({ base, joint, distal, tip }) =>
      distanceToSegment(target, base, joint) <= limit ||
      distanceToSegment(target, joint, distal) <= limit ||
      distanceToSegment(target, distal, tip) <= limit,
  );
}

function tripleWithSupport(base: Hand, support: Hand) {
  const { index, middle, ring } = base.fingers;
  return (
    triple(base) &&
    (['index', 'middle', 'ring'] as const).some((name) => {
      const finger = support.fingers[name];
      const across = projection(midpoint(index.joint, ring.joint), finger.base, finger.tip);
      return (
        extended(support, name) &&
        Math.abs(directionCos(middle.axis, finger.axis)) < 0.68 &&
        between(across.t, -0.15, 1.2) &&
        across.offset < 0.53 * pairScale(base, support)
      );
    })
  );
}

function oneOfPair(hand: Hand) {
  return (
    (indexUp(hand) && folded(hand, 'middle')) || (extended(hand, 'middle') && folded(hand, 'index'))
  );
}

function nearbyFingerRows(a: Hand, b: Hand, reduced: boolean) {
  if (!indexMiddle(a) || (reduced ? !oneOfPair(b) : !indexMiddle(b))) return false;
  const aFingers = [a.fingers.index, a.fingers.middle];
  const bFingers = (['index', 'middle'] as const)
    .filter((name) => extended(b, name))
    .map((name) => b.fingers[name]);
  return aFingers.some((first) =>
    bFingers.some(
      (second) =>
        directionCos(first.axis, second.axis) > 0.45 &&
        distance(first.tip, second.tip) < 0.46 * pairScale(a, b),
    ),
  );
}

function nested(a: Hand, b: Hand) {
  const scale = pairScale(a, b);
  return (
    cShape(a) &&
    cShape(b) &&
    distance(a.aperture, b.aperture) < 0.52 * scale &&
    distance(a.palm, b.palm) > 0.18 * scale
  );
}

function joinedS(a: Hand, b: Hand) {
  const scale = pairScale(a, b);
  const aTips = [a.fingers.thumb.tip, a.fingers.index.tip];
  const bTips = [b.fingers.thumb.tip, b.fingers.index.tip];
  const gaps = aTips.flatMap((first, i) =>
    bTips.map((second, j) => ({
      joined: distance(first, second),
      open: distance(aTips[1 - i]!, bTips[1 - j]!),
    })),
  );
  return (
    cShape(a) &&
    cShape(b) &&
    directionCos(a.opening, b.opening) < -0.32 &&
    gaps.some(({ joined, open }) => joined < 0.25 * scale && open > 0.55 * scale)
  );
}

function pointOver(point: Point, target: Point, scale: number, side: -1 | 1) {
  return (
    Math.abs(point.x - target.x) < 0.95 * scale &&
    between(side * (point.y - target.y), 0.04 * scale, 1.45 * scale)
  );
}

function tShape(a: Hand, b: Hand) {
  const stem = a.fingers.index;
  const bar = b.fingers.index;
  const meeting = projection(stem.tip, bar.base, bar.tip);
  return (
    indexUp(a) &&
    indexUp(b) &&
    Math.abs(directionCos(stem.axis, bar.axis)) < 0.27 &&
    between(meeting.t, 0.22, 0.78) &&
    meeting.offset < 0.19 * pairScale(a, b)
  );
}

function snapGaps(hand: Hand) {
  return [8, 12, 16, 20].map(
    (index) => distance(hand.points[4]!, hand.points[index]!) / hand.scale,
  );
}

function snapRule(measure: HandCheck, target: (hand: Hand) => Point, side: -1 | 1) {
  const positioned: PairCheck = (base, actor) =>
    measure(base) && pointOver(actor.points[4]!, target(base), pairScale(base, actor), side);
  return moving(
    (base, actor) => positioned(base, actor) && snapGaps(actor).some((gap) => gap < 0.24),
    positioned,
    ([, actor], frames, elapsed) => {
      if (elapsed > 460) return false;
      const initial = snapGaps(actor!);
      return (
        frames.filter(([, frame]) => {
          const gaps = snapGaps(frame!);
          return initial.some(
            (before, i) => before < 0.24 && gaps[i]! - before >= 0.33 && gaps[i]! >= 0.5,
          );
        }).length >= 2
      );
    },
  );
}

function tipMovement(role: 0 | 1, jointFor: (hand: Hand) => number): Motion {
  function localTip(hand: Hand, joint: number) {
    const palmAxis = sub(hand.points[9]!, hand.wrist);
    const length = norm(palmAxis);
    if (length < 0.028) return null;
    const point = sub(hand.points[joint]!, hand.wrist);
    const unit = { x: palmAxis.x / length, y: palmAxis.y / length };
    return {
      x: (point.x * unit.y - point.y * unit.x) / hand.scale,
      y: (point.x * unit.x + point.y * unit.y) / hand.scale,
    };
  }
  return (start, frames) => {
    const initial = start[role]!;
    const joint = jointFor(initial);
    const original = localTip(initial, joint);
    if (!original) return false;
    // Require the same finger to move relative to its own palm in two observations.
    return (
      frames.filter((roles) => {
        const hand = roles[role]!;
        const current = localTip(hand, joint);
        return current !== null && distance(current, original) > 0.23;
      }).length >= 2
    );
  };
}

const jMotion: Motion = (start, frames) => {
  // Check that one tracked point of the moving hand visits both landmark neighborhoods.
  const [base] = start;
  const spots = [base.fingers.index.tip, base.fingers.thumb.tip].map((p) => sub(p, base.palm));
  return [0, 8, 12, 16, 20].some((index) => {
    const trace = [start, ...frames].map(([reference, actor]) =>
      sub(actor!.points[index]!, reference.palm),
    );
    const first = trace.findIndex((point) => distance(point, spots[0]!) < 0.3 * base.scale);
    const second = trace.findIndex((point) => distance(point, spots[1]!) < 0.3 * base.scale);
    return (
      first >= 0 &&
      second >= 0 &&
      first !== second &&
      distance(trace[first]!, trace[second]!) > 0.44 * base.scale
    );
  });
};

const yMotion: Motion = (start, frames) => {
  const [basis, initial] = start;
  const gap = (hand: Hand) => midpoint(hand.fingers.index.tip, hand.fingers.middle.tip);
  const initialOffset = sub(initial!.fingers.index.tip, gap(basis));
  return (
    frames.filter(([reference, actor]) => {
      const offset = sub(actor!.fingers.index.tip, gap(reference));
      return (
        distance(offset, initialOffset) > 0.46 * basis.scale &&
        norm(offset) > norm(initialOffset) + 0.24 * basis.scale
      );
    }).length >= 2
  );
};

export const letterRules = {
  B: two((a, b) => bRingPlacement(a, b) === 'joined'),
  C: one(cShape),
  Ç: snapRule(cShape, (hand) => hand.aperture, 1),
  D: two(dShape),
  E: { ...two(tripleWithSupport), singleClue: triple },
  F: two(
    (a, b) =>
      spreadThumbIndex(a) &&
      indexUp(b) &&
      inGap(b.fingers.index.tip, a.fingers.thumb.tip, a.fingers.index.tip, a.scale),
  ),
  G: two(nested),
  Ğ: moving(
    (a, b) => nested(a, b) && a.fingers.index.tip.y + 0.08 * a.scale < b.fingers.index.tip.y,
    (a, b) => cShape(b) && distance(a.aperture, b.aperture) < 0.85 * pairScale(a, b),
    tipMovement(0, () => 8),
  ),
  H: two(hShape),
  I: one(indexUp),
  İ: snapRule(indexUp, (hand) => hand.fingers.index.tip, -1),
  J: moving(
    (a, b) =>
      lShape(a) &&
      [0, 8, 12, 16, 20].some(
        (i) =>
          Math.min(
            distance(b.points[i]!, a.fingers.index.tip),
            distance(b.points[i]!, a.fingers.thumb.tip),
          ) <
          0.5 * a.scale,
      ),
    (a) => lShape(a),
    jMotion,
  ),
  K: two((a, b) => {
    const angle = Math.acos(
      Math.min(1, Math.abs(directionCos(a.fingers.index.axis, b.fingers.index.axis))),
    );
    return (
      adjacent(a) &&
      indexMiddle(b) &&
      between(angle, Math.PI / 6, Math.PI / 3) &&
      distance(a.fingers.index.tip, b.fingers.index.tip) < 0.8 * pairScale(a, b)
    );
  }),
  L: one(lShape),
  M: {
    ...two(
      (a, b) => nearbyFingerRows(a, b, false),
      'Afişte iki elin uzatılan parmakları yan yana. Hangi iç uçların temas ettiği ve diğer parmakların konumu kesinleştirilemedi.',
    ),
    singleClue: indexMiddle,
  },
  N: {
    ...two(
      (a, b) => nearbyFingerRows(a, b, true),
      'Afişte iki el var. Hangi elde hangi parmağın kapatıldığı kesinleştirilemedi.',
    ),
    singleClue: (hand) => indexMiddle(hand) || oneOfPair(hand),
  },
  O: one(ring),
  Ö: snapRule(ring, (hand) => hand.aperture, -1),
  P: one(pShape),
  R: two(rShape),
  S: two(joinedS),
  Ş: moving(
    (a, b) =>
      joinedS(a, b) &&
      Math.max(b.fingers.index.tip.y, b.fingers.thumb.tip.y) >
        Math.max(a.fingers.index.tip.y, a.fingers.thumb.tip.y) + 0.08 * pairScale(a, b) &&
      Math.abs(b.fingers.index.tip.y - b.fingers.thumb.tip.y) > 0.08 * b.scale,
    (a, b) => cShape(a) && distance(a.aperture, b.aperture) < 1.35 * pairScale(a, b),
    tipMovement(1, (hand) => (hand.fingers.thumb.tip.y > hand.fingers.index.tip.y ? 4 : 8)),
  ),
  T: two(tShape),
  U: one(uShape),
  Ü: snapRule(uShape, (hand) => hand.aperture, -1),
  V: one(vShape),
  Y: moving(
    (a, b) =>
      vShape(a) &&
      indexUp(b) &&
      pointOver(b.fingers.index.tip, a.fingers.middle.base, pairScale(a, b), 1),
    (a, b) => vShape(a) && indexUp(b),
    yMotion,
  ),
  Z: two((a, b) => {
    const point = a.fingers.index.base;
    const line = b.fingers.index;
    const { t, offset } = projection(point, line.base, line.tip);
    const scale = pairScale(a, b);
    const lineY = line.base.y + t * (line.tip.y - line.base.y);
    return (
      vShape(a) &&
      indexUp(b) &&
      between(t, 0.08, 0.92) &&
      between(offset / scale, 0.03, 0.48) &&
      point.y < lineY
    );
  }),
} satisfies Record<Exclude<PracticeLetter, 'A'>, LetterRule>;
