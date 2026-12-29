export type Point = { x: number; y: number };

export type AFeedback =
  'show-hands' | 'make-v' | 'place-index' | 'matched' | 'steady' | 'unverified' | 'looks-like';

export type AFrame =
  | { status: Exclude<AFeedback, 'matched'> }
  | { status: 'candidate'; anchors: Point[]; scale: number };

type Candidate = Extract<AFrame, { status: 'candidate' }>;
export type AHold = {
  startedAt: number;
  lastAt: number;
  first: Candidate;
  latest: Candidate;
  frames: number;
};

const HOLD_MS = 450;
export const MAX_FRAME_GAP_MS = 320;

function vector(from: Point, to: Point): Point {
  return { x: to.x - from.x, y: to.y - from.y };
}

function length(p: Point) {
  return Math.hypot(p.x, p.y);
}

function dot(a: Point, b: Point) {
  return a.x * b.x + a.y * b.y;
}

function straightFinger(hand: Point[], base: number) {
  const start = hand[base]!;
  const tip = hand[base + 3]!;
  const direction = vector(start, tip);
  const span = length(direction);
  if (span === 0) return null;

  for (let joint = base; joint < base + 3; joint++) {
    const segment = vector(hand[joint]!, hand[joint + 1]!);
    if (dot(direction, segment) <= 0.72 * span * length(segment)) return null;
  }
  return { start, tip, direction, span };
}

function vOpening(hand: Point[]) {
  const index = straightFinger(hand, 5);
  const middle = straightFinger(hand, 9);
  if (!index || !middle) return null;

  const palm = length(vector(hand[0]!, middle.start));
  const scale = (index.span + middle.span) / 2;
  const alignment = dot(index.direction, middle.direction) / (index.span * middle.span);
  if (Math.min(index.span, middle.span) < 0.55 * palm || alignment < 0.15 || alignment > 0.94) {
    return null;
  }
  if (
    length(vector(index.tip, middle.tip)) <
    length(vector(index.start, middle.start)) + 0.19 * scale
  ) {
    return null;
  }
  return { index, middle, scale };
}

function gapClearance(target: Point, opening: NonNullable<ReturnType<typeof vOpening>>) {
  // Project into axes along and across the V so a tilted V still works.
  const { index, middle } = opening;
  const origin = {
    x: (index.start.x + middle.start.x) / 2,
    y: (index.start.y + middle.start.y) / 2,
  };
  const top = { x: (index.tip.x + middle.tip.x) / 2, y: (index.tip.y + middle.tip.y) / 2 };
  const axis = vector(origin, top);
  const axisLength = length(axis);
  const vertical = { x: axis.x / axisLength, y: axis.y / axisLength };
  const horizontal = { x: -vertical.y, y: vertical.x };
  const relative = vector(origin, target);
  const y = dot(relative, vertical);
  if (y < 0.15 * axisLength || y > 0.88 * axisLength) return -Infinity;

  function edgeAt(finger: typeof index) {
    const start = vector(origin, finger.start);
    const rise = dot(finger.direction, vertical);
    if (rise <= 0) return NaN;
    const t = (y - dot(start, vertical)) / rise;
    if (t < 0 || t > 1) return NaN;
    return dot(start, horizontal) + t * dot(finger.direction, horizontal);
  }

  const a = edgeAt(index);
  const b = edgeAt(middle);
  const x = dot(relative, horizontal);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return -Infinity;
  return Math.min(x - Math.min(a, b), Math.max(a, b) - x);
}

function horizontalIndex(hand: Point[], palmScale: number) {
  const [start, middle, distal, tip] = [hand[5]!, hand[6]!, hand[7]!, hand[8]!];
  const direction = vector(start, middle);
  const span = length(direction);
  if (
    span < 0.2 * palmScale ||
    span < 0.005 ||
    Math.abs(direction.y) > 0.32 * Math.abs(direction.x)
  )
    return null;

  const middleBone = vector(middle, distal);
  const terminal = vector(distal, tip);
  const along = (p: Point) => dot(p, direction) / span;
  const across = (p: Point) => Math.abs(p.x * direction.y - p.y * direction.x) / span;
  const coherent =
    along(middleBone) >= 0.22 * span &&
    along(middleBone) <= 1.5 * span &&
    across(middleBone) <= 0.4 * span &&
    along(terminal) >= -0.2 * span &&
    along(terminal) <= 1.5 * span &&
    across(terminal) <= 0.5 * span;
  return { start, middle, distal, tip, coherent };
}

function segmentPoints(a: Point, b: Point) {
  return Array.from({ length: 9 }, (_, step) => {
    const t = step / 8;
    return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
  });
}

export function describeAHand(points: Point[], aspectRatio: number) {
  // MediaPipe normalizes each image axis separately. Use equal units for angles and distances.
  const hand = points.map(({ x, y }) => ({ x: x * aspectRatio, y }));
  const wrist = hand[0]!;
  const knuckle = hand[9]!;
  const scale = length(vector(wrist, knuckle));
  return {
    points: hand,
    center: { x: (wrist.x + knuckle.x) / 2, y: (wrist.y + knuckle.y) / 2 },
    scale,
    opening: vOpening(hand),
    horizontal: horizontalIndex(hand, scale),
  };
}

export type AHandShape = ReturnType<typeof describeAHand>;

export function facesLikePosterA(hand: AHandShape) {
  const opening = hand.opening;
  if (!opening) return false;
  const { index, middle } = opening;
  const x = index.direction.x + middle.direction.x;
  const y = index.direction.y + middle.direction.y;
  // Image Y grows downwards. The preview mirrors only X; the poster's V opens down.
  return y > Math.abs(x);
}

export function approachesAOpening(v: AHandShape, pointer: AHandShape): boolean {
  const opening = v.opening;
  const index = pointer.horizontal;
  if (!opening || !index?.coherent) return false;
  const tolerance = 0.08 * opening.scale;
  return (
    gapClearance(index.start, opening) < -tolerance &&
    gapClearance(index.distal, opening) >= -tolerance &&
    gapClearance(index.tip, opening) >= -tolerance
  );
}

export function evaluateARoles(v: AHandShape, pointer: AHandShape): AFrame {
  const opening = v.opening;
  const index = pointer.horizontal;
  if (!opening) return { status: 'make-v' };
  if (!index) return { status: 'place-index' };
  if (!index.coherent) return { status: 'unverified' };

  // The first two bones must enter the gap from outside. The fingertip alone
  // cannot establish entry, and a projection that crosses out the far side is ambiguous.
  const inset = 0.05 * opening.scale;
  const edgeTolerance = 0.08 * opening.scale;
  const support = [
    ...segmentPoints(index.start, index.middle).slice(0, -1),
    ...segmentPoints(index.middle, index.distal),
  ].map((point) => gapClearance(point, opening));
  const tipClearance = gapClearance(index.tip, opening);
  if (Math.max(...support, tipClearance) < -edgeTolerance) return { status: 'place-index' };
  const interior = support.filter((clearance) => clearance >= inset).length;
  if (
    support[0]! >= -inset ||
    support.at(-1)! < inset ||
    interior < 3 ||
    tipClearance < -edgeTolerance
  )
    return { status: 'unverified' };

  return {
    status: 'candidate',
    anchors: [
      opening.index.start,
      opening.middle.start,
      opening.index.tip,
      opening.middle.tip,
      index.start,
      index.middle,
      index.distal,
    ],
    scale: opening.scale,
  };
}

export function confirmA(
  frame: AFrame,
  now: number,
  previous: AHold | null,
): {
  hold: AHold | null;
  feedback: AFeedback;
} {
  if (frame.status !== 'candidate') return { hold: null, feedback: frame.status };
  const stable =
    previous &&
    now > previous.lastAt &&
    now - previous.lastAt <= MAX_FRAME_GAP_MS &&
    frame.anchors.every(
      (point, i) => length(vector(previous.first.anchors[i]!, point)) < 0.22 * previous.first.scale,
    );
  const hold = stable
    ? { ...previous, lastAt: now, latest: frame, frames: previous.frames + 1 }
    : { startedAt: now, lastAt: now, first: frame, latest: frame, frames: 1 };
  return {
    hold,
    feedback: now - hold.startedAt >= HOLD_MS && hold.frames >= 4 ? 'matched' : 'place-index',
  };
}
