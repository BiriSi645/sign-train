// Camera-space 2D geometry. Angles and distances use aspect-corrected coordinates.
export type Point = { x: number; y: number };
type FingerName = 'thumb' | 'index' | 'middle' | 'ring' | 'pinky';
export const sub = (a: Point, b: Point): Point => ({ x: a.x - b.x, y: a.y - b.y });
export const norm = ({ x, y }: Point) => Math.hypot(x, y);
export const distance = (a: Point, b: Point) => norm(sub(a, b));
export const dot = (a: Point, b: Point) => a.x * b.x + a.y * b.y;
export const midpoint = (a: Point, b: Point): Point => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
export const between = (value: number, min: number, max: number) => value >= min && value <= max;
export const directionCos = (a: Point, b: Point) => dot(a, b) / Math.max(norm(a) * norm(b), 1e-8);

function finger(points: Point[], offset: number) {
  const [base, joint, distal, tip] = points.slice(offset, offset + 4) as [
    Point,
    Point,
    Point,
    Point,
  ];
  const axis = sub(tip, base);
  const span = norm(axis);
  const segments = [sub(joint, base), sub(distal, joint), sub(tip, distal)];
  const path = segments.reduce((total, segment) => total + norm(segment), 0);
  const turn = Math.min(
    directionCos(segments[0]!, segments[1]!),
    directionCos(segments[1]!, segments[2]!),
  );
  return { base, joint, distal, tip, axis, span, reach: path > 0 ? span / path : 0, turn };
}

export function readHand(points: Point[], aspect: number, sourceIndex: number) {
  if (
    points.length !== 21 ||
    !Number.isFinite(aspect) ||
    aspect <= 0 ||
    points.some(
      ({ x, y }) =>
        !Number.isFinite(x) || !Number.isFinite(y) || x < 0.02 || x > 0.98 || y < 0.02 || y > 0.98,
    )
  )
    return null;
  const p = points.map(({ x, y }) => ({ x: x * aspect, y }));
  const wrist = p[0]!;
  const palm = midpoint(wrist, p[9]!);
  const scale = Math.max(distance(wrist, p[9]!), distance(p[5]!, p[17]!));
  if (scale < 0.032) return null;
  const fingers = {
    thumb: finger(p, 1),
    index: finger(p, 5),
    middle: finger(p, 9),
    ring: finger(p, 13),
    pinky: finger(p, 17),
  };
  const aperture = midpoint(fingers.thumb.tip, fingers.index.tip);
  const opening = sub(aperture, midpoint(fingers.thumb.base, fingers.index.base));
  return { points: p, wrist, palm, scale, fingers, aperture, opening, sourceIndex };
}

export type Hand = NonNullable<ReturnType<typeof readHand>>;
export type HandCheck = (hand: Hand) => boolean;

export function extended(hand: Hand, name: FingerName) {
  const f = hand.fingers[name];
  return f.span > 0.42 * hand.scale && f.reach >= 0.86 && f.turn >= 0.58;
}

export function folded(hand: Hand, name: FingerName) {
  const f = hand.fingers[name];
  return f.reach > 0 && (f.reach < 0.72 || f.turn < 0.12);
}

export const indexUp: HandCheck = (hand) => extended(hand, 'index');
export const triple: HandCheck = (hand) =>
  indexUp(hand) && extended(hand, 'middle') && extended(hand, 'ring');

export function indexMiddle(hand: Hand) {
  return indexUp(hand) && extended(hand, 'middle');
}

export function adjacent(hand: Hand) {
  const { index, middle } = hand.fingers;
  return (
    indexMiddle(hand) &&
    directionCos(index.axis, middle.axis) > 0.9 &&
    distance(index.tip, middle.tip) < 0.48 * hand.scale
  );
}

export function vShape(hand: Hand) {
  const { index, middle } = hand.fingers;
  return (
    indexMiddle(hand) &&
    directionCos(index.axis, middle.axis) < 0.95 &&
    distance(index.tip, middle.tip) > distance(index.base, middle.base) + 0.13 * hand.scale
  );
}

export function ring(hand: Hand) {
  const { thumb, index } = hand.fingers;
  return (
    distance(thumb.tip, index.tip) <= 0.24 * hand.scale &&
    Math.min(thumb.span, index.span) >= 0.32 * hand.scale &&
    index.turn < 0.86
  );
}

export function traceableThumb(hand: Hand) {
  const { thumb, index } = hand.fingers;
  const parts = [thumb.base, thumb.joint, thumb.distal, thumb.tip];
  const indexParts = [index.base, index.joint, index.distal, index.tip];
  const minimum = 0.06 * hand.scale;
  return (
    parts.slice(1).every((point, i) => distance(point, parts[i]!) > minimum) &&
    indexParts.slice(1).every((point, i) => {
      const { t, offset } = projection(thumb.tip, indexParts[i]!, point);
      return !between(t, 0, 1) || offset > 0.08 * hand.scale;
    })
  );
}

export function facingCAperture(hand: Hand) {
  const { thumb, index } = hand.fingers;
  const gap = sub(index.tip, thumb.tip);
  return (
    traceableThumb(hand) &&
    between(norm(gap) / hand.scale, 0.31, 1.12) &&
    Math.min(thumb.span, index.span) >= 0.34 * hand.scale &&
    directionCos(sub(thumb.tip, thumb.distal), gap) > 0.15 &&
    directionCos(sub(index.distal, index.tip), gap) > 0.15
  );
}

export function cShape(hand: Hand) {
  const { index } = hand.fingers;
  return (
    facingCAperture(hand) && between(index.reach, 0.53, 0.96) && between(index.turn, -0.2, 0.88)
  );
}

export function uShape(hand: Hand) {
  return (
    cShape(hand) &&
    hand.opening.y < -0.3 * hand.scale &&
    -hand.opening.y >= 0.72 * Math.abs(hand.opening.x)
  );
}

export function spreadThumbIndex(hand: Hand) {
  const { thumb, index } = hand.fingers;
  return (
    indexUp(hand) &&
    thumb.span > 0.4 * hand.scale &&
    distance(thumb.tip, index.tip) >= 0.52 * hand.scale &&
    directionCos(thumb.axis, index.axis) < 0.85
  );
}

export function lShape(hand: Hand) {
  const { thumb } = hand.fingers;
  return spreadThumbIndex(hand) && thumb.turn >= 0.48 && thumb.reach >= 0.8;
}

export function pShape(hand: Hand) {
  return extended(hand, 'ring') && folded(hand, 'index');
}

export function distanceToSegment(point: Point, start: Point, end: Point) {
  const { t, offset } = projection(point, start, end);
  return between(t, 0, 1) && distance(start, end) > 0
    ? offset
    : Math.min(distance(point, start), distance(point, end));
}

export function projection(point: Point, start: Point, end: Point) {
  const axis = sub(end, start);
  const length = norm(axis);
  const p = sub(point, start);
  return {
    t: dot(p, axis) / Math.max(length * length, 1e-8),
    offset: Math.abs(axis.x * p.y - axis.y * p.x) / Math.max(length, 1e-8),
  };
}

export function inGap(point: Point, first: Point, second: Point, scale: number) {
  const { t, offset } = projection(point, first, second);
  return between(t, 0.17, 0.83) && offset < 0.23 * scale;
}

export const pairScale = (a: Hand, b: Hand) => (a.scale + b.scale) / 2;
