import {
  approachesAOpening,
  confirmA,
  describeAHand,
  evaluateARoles,
  MAX_FRAME_GAP_MS,
  type AFeedback,
  type AHandShape,
  type AHold,
  type Point,
} from './alphabetA';

export type ARole = 'v' | 'pointer';
export type ADetection = { points: Point[]; reliable: boolean };
type Observation = AHandShape & { index: number; nearEdge: boolean };
type Track = { hand: Observation; velocity: Point; time: number };
type Tracks = Record<ARole, Track>;
type Assignment = Record<ARole, Observation>;

export interface ATracking {
  tracks: Tracks | null;
  lastPairAt: number | null;
  unclearSince: number | null;
  hold: AHold | null;
  feedback: AFeedback;
  approach: { at: number; frames: number } | null;
}

export interface ADiagnostics {
  count: number | null;
  hands: (ADetection & { role: ARole | null })[];
  tracking: 'waiting' | 'reliable' | 'holding' | 'unclear';
  retainedRoles: ARole[];
  positionCheck: 'tracking-jump' | 'insufficient-entry' | 'direction-or-outside' | 'entry' | null;
}

export function aHandColor(role: ARole | null, index: number) {
  if (role === 'v') return '#7ef0cf';
  if (role === 'pointer') return '#ffc480';
  return index === 0 ? '#7dd3fc' : '#d8b4fe';
}

export const emptyATracking: ATracking = {
  tracks: null,
  lastPairAt: null,
  unclearSince: null,
  hold: null,
  feedback: 'show-hands',
  approach: null,
};

const RETAIN_MS = 700;
const STEADY_MESSAGE_MS = 240;
const APPROACH_MEMORY_MS = 420;
const VERIFIED_DISPLAY_GRACE_MS = 240;

function distance(a: Point, b: Point) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function hasShape(hand: Observation, role: ARole) {
  return role === 'v' ? Boolean(hand.opening) : Boolean(hand.horizontal);
}

function trackCost(hand: Observation, track: Track, role: ARole, now: number) {
  const age = Math.min(now - track.time, 200);
  const { center, scale } = track.hand;
  const prediction = {
    x: center.x + track.velocity.x * age,
    y: center.y + track.velocity.y * age,
  };
  const motion = Math.min(distance(hand.center, prediction), distance(hand.center, center) * 1.2);
  const movement = motion / Math.max(scale, hand.scale, 0.07);
  if (movement > 1.25) return Infinity;
  return movement + (hasShape(hand, role) ? 0 : 0.24);
}

function trackObservation(hand: Observation, old: Track | undefined, now: number): Track {
  const elapsed = old ? now - old.time : 0;
  const velocity =
    old && elapsed > 0 && elapsed <= MAX_FRAME_GAP_MS
      ? {
          x: (hand.center.x - old.hand.center.x) / elapsed,
          y: (hand.center.y - old.hand.center.y) / elapsed,
        }
      : { x: 0, y: 0 };
  return { hand, velocity, time: now };
}

function choosePair(hands: Observation[], tracks: Tracks | null, now: number): Assignment | null {
  const [first, second] = hands;
  if (!first || !second) return null;
  // An almost identical pair of palm centers can be duplicate detections under occlusion.
  if (distance(first.center, second.center) < 0.38 * Math.max(first.scale, second.scale, 0.07)) {
    return null;
  }
  const forward = { v: first, pointer: second };
  const reverse = { v: second, pointer: first };
  const hasBothShapes = (pair: Assignment) => pair.v.opening && pair.pointer.horizontal;
  if (!tracks) {
    if (hasBothShapes(forward) && !hasBothShapes(reverse)) return forward;
    if (hasBothShapes(reverse) && !hasBothShapes(forward)) return reverse;
    return null;
  }

  const cost = (pair: Assignment) =>
    trackCost(pair.v, tracks.v, 'v', now) + trackCost(pair.pointer, tracks.pointer, 'pointer', now);
  const forwardCost = cost(forward);
  const reverseCost = cost(reverse);
  const best = forwardCost < reverseCost ? forward : reverse;
  const other = best === forward ? reverse : forward;
  if (
    !Number.isFinite(Math.min(forwardCost, reverseCost)) ||
    Math.abs(forwardCost - reverseCost) < 0.32 ||
    (!hasBothShapes(best) && hasBothShapes(other))
  )
    return null;
  return best;
}

function partialRole(hand: Observation, tracks: Tracks, now: number): ARole | null {
  const v = trackCost(hand, tracks.v, 'v', now);
  const pointer = trackCost(hand, tracks.pointer, 'pointer', now);
  const nearest = v < pointer ? 'v' : 'pointer';
  return Number.isFinite(Math.min(v, pointer)) && Math.abs(v - pointer) >= 0.32 ? nearest : null;
}

function jumpedToOtherHand(
  hand: Observation,
  other: Observation,
  track: Track,
  joints: number[],
  now: number,
) {
  if (now - track.time > MAX_FRAME_GAP_MS) return false;
  const scale = Math.max(hand.scale, track.hand.scale, 0.07);
  const palmShift = {
    x: hand.center.x - track.hand.center.x,
    y: hand.center.y - track.hand.center.y,
  };
  const otherFingerPoints = other.points.slice(5);
  return joints.some((joint) => {
    const before = track.hand.points[joint]!;
    const point = hand.points[joint]!;
    const expected = { x: before.x + palmShift.x, y: before.y + palmShift.y };
    if (distance(point, expected) < 0.38 * scale) return false;
    return otherFingerPoints.some(
      (foreign) =>
        distance(point, foreign) < 0.16 * scale && distance(expected, foreign) > 0.32 * scale,
    );
  });
}

export function trackA(
  detections: ADetection[] | null,
  aspectRatio: number,
  now: number,
  previous: ATracking,
): { state: ATracking; diagnostics: ADiagnostics } {
  const tracks =
    previous.lastPairAt !== null && now - previous.lastPairAt <= RETAIN_MS ? previous.tracks : null;
  const hands = (detections ?? []).flatMap(({ points, reliable }, index) =>
    reliable && points.length === 21
      ? [
          {
            ...describeAHand(points, aspectRatio),
            index,
            nearEdge: points.some(({ x, y }) => x < 0.07 || x > 0.93 || y < 0.07 || y > 0.93),
          },
        ]
      : [],
  );
  const pair = choosePair(hands, tracks, now);
  const roles = new Map<number, ARole>();
  let state: ATracking;
  let tracking: ADiagnostics['tracking'];
  let positionCheck: ADiagnostics['positionCheck'] = null;

  if (pair) {
    roles.set(pair.v.index, 'v');
    roles.set(pair.pointer.index, 'pointer');
    // The pointer tip can legitimately meet a V edge. Inspect its supporting joints instead.
    const jump =
      tracks &&
      (jumpedToOtherHand(pair.pointer, pair.v, tracks.pointer, [5, 6, 7], now) ||
        jumpedToOtherHand(pair.v, pair.pointer, tracks.v, [5, 6, 7, 8, 9, 10, 11, 12], now));
    const frame = jump ? { status: 'unverified' as const } : evaluateARoles(pair.v, pair.pointer);
    const result = confirmA(frame, now, previous.hold);
    const near = !jump && approachesAOpening(pair.v, pair.pointer);
    const recent =
      previous.approach &&
      previous.unclearSince === null &&
      now - previous.approach.at <= MAX_FRAME_GAP_MS;
    positionCheck = jump
      ? 'tracking-jump'
      : frame.status === 'unverified'
        ? 'insufficient-entry'
        : frame.status === 'candidate'
          ? 'entry'
          : frame.status === 'place-index'
            ? 'direction-or-outside'
            : null;
    state = {
      tracks: jump
        ? tracks
        : {
            v: trackObservation(pair.v, tracks?.v, now),
            pointer: trackObservation(pair.pointer, tracks?.pointer, now),
          },
      lastPairAt: jump ? previous.lastPairAt : now,
      unclearSince: null,
      hold: result.hold,
      feedback: result.feedback,
      approach: near ? { at: now, frames: recent ? previous.approach!.frames + 1 : 1 } : null,
    };
    tracking = jump ? 'holding' : 'reliable';
  } else {
    const hand = hands.length === 1 ? hands[0] : undefined;
    const role = hand && tracks ? partialRole(hand, tracks, now) : null;
    if (hand && role) roles.set(hand.index, role);

    const hasV = hands.some((candidate) => candidate.opening);
    const hasPointer = hands.some((candidate) => candidate.horizontal);
    // A missing hand after a tracked pair or conflicting two-hand detections merit a pause.
    const uncertain =
      previous.unclearSince !== null ||
      Boolean(tracks) ||
      (hands.length === 2 && hasV && hasPointer);
    const unclearSince = uncertain ? (previous.unclearSince ?? now) : null;
    // One identified hand may be briefly hidden. A clipped hand, an empty frame,
    // or loss near the edge must not carry the estimate into the next pose.
    const approach =
      detections?.length === 1 &&
      tracks &&
      hand &&
      role &&
      !hand.nearEdge &&
      !tracks.v.hand.nearEdge &&
      !tracks.pointer.hand.nearEdge &&
      previous.approach &&
      now - previous.approach.at <= APPROACH_MEMORY_MS
        ? previous.approach
        : null;
    let feedback: AFeedback = hands.length < 2 ? 'show-hands' : hasV ? 'place-index' : 'make-v';
    if (unclearSince !== null) {
      if (
        now - unclearSince >= STEADY_MESSAGE_MS ||
        previous.feedback === 'matched' ||
        previous.feedback === 'steady'
      ) {
        feedback = 'steady';
      } else if (tracks) {
        feedback = previous.feedback;
      }
    }
    if (feedback === 'looks-like') feedback = 'steady';
    if (approach && approach.frames >= 2) feedback = 'looks-like';

    state = {
      tracks:
        tracks && hand && role
          ? { ...tracks, [role]: trackObservation(hand, tracks[role], now) }
          : tracks,
      lastPairAt: tracks ? previous.lastPairAt : null,
      unclearSince,
      hold: null,
      feedback,
      approach,
    };
    tracking = tracks ? 'holding' : uncertain ? 'unclear' : 'waiting';
  }

  return {
    state,
    diagnostics: {
      count: detections?.length ?? null,
      hands: (detections ?? []).map((detection, i) => ({
        ...detection,
        role: roles.get(i) ?? null,
      })),
      tracking,
      positionCheck,
      retainedRoles:
        !pair && tracks
          ? (['v', 'pointer'] as const).filter((role) => !Array.from(roles.values()).includes(role))
          : [],
    },
  };
}

export function stabilizeAPracticeFeedback(
  state: ATracking,
  diagnostics: ADiagnostics,
  now: number,
  verified: AHold | null,
): { feedback: AFeedback; verified: AHold | null } {
  const current = diagnostics.tracking === 'reliable' ? state.hold : null;
  if (state.feedback === 'matched' && current) {
    return { feedback: 'matched', verified: current };
  }

  if (verified && now > verified.lastAt && now - verified.lastAt <= VERIFIED_DISPLAY_GRACE_MS) {
    if (current) {
      // A new reliable frame can continue the display only if it still fits
      // the last verified pose within the existing stability threshold.
      const continued = confirmA(current.latest, now, { ...verified, first: verified.latest });
      if (continued.feedback === 'matched') {
        return { feedback: 'matched', verified: continued.hold };
      }
    }

    const ambiguous =
      diagnostics.positionCheck === 'tracking-jump' ||
      diagnostics.positionCheck === 'insufficient-entry' ||
      (diagnostics.count === 1 && state.approach !== null);
    if (ambiguous) return { feedback: 'matched', verified };
  }

  return { feedback: state.feedback, verified: null };
}
