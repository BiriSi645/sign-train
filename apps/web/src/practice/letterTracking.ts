import type { PracticeLetter } from './alphabet';
import { bRingPlacement } from './bRings';
import { MAX_FRAME_GAP_MS, type AFeedback } from './alphabetA';
import {
  aHandColor,
  emptyATracking,
  trackA,
  type ADiagnostics,
  type ATracking,
} from './alphabetTracking';
import { distance, readHand, sub, type Hand, type Point } from './letterGeometry';
import { letterRules, type LetterRule, type Roles } from './letterRules';

export type LetterFeedback =
  | AFeedback
  | 'missing'
  | 'wrong-shape'
  | 'hold-shape'
  | 'do-motion'
  | 'motion-unverified'
  | 'support-missing'
  | 'join-rings'
  | 'ring-overlap'
  | 'partial-verified';
export type LetterDetection = { points: Point[]; reliable: boolean };
type Sample = { roles: Roles; time: number };
interface Attempt {
  first: Sample;
  last: Sample;
  count: number;
  armed: Sample | null;
  samples: Sample[];
  matchedAt: number | null;
}

export interface LetterTracking {
  letter: PracticeLetter;
  a: ATracking;
  attempt: Attempt | null;
}

export interface LetterResult {
  state: LetterTracking;
  feedback: LetterFeedback;
  colors: string[];
  aDiagnostics?: ADiagnostics;
}

export function createLetterTracking(letter: PracticeLetter): LetterTracking {
  return { letter, a: emptyATracking, attempt: null };
}

export function letterEvaluator(letter: PracticeLetter) {
  return letter === 'A' ? trackA : letterRules[letter];
}

const HOLD_MS = 440;
const MOTION_MS = 1450;

function distinct(a: Hand, b: Hand) {
  const scale = Math.max(a.scale, b.scale);
  if (distance(a.palm, b.palm) >= 0.23 * scale) return true;
  return (
    distance(a.wrist, b.wrist) > 0.23 * scale ||
    a.points.filter((p, i) => distance(p, b.points[i]!) > 0.26 * scale).length >= 8
  );
}

export function prepareLetterFrame(detections: LetterDetection[] | null, aspect: number) {
  const hands = (detections ?? []).flatMap(({ points, reliable }, sourceIndex) => {
    const hand = reliable ? readHand(points, aspect, sourceIndex) : null;
    return hand ? [hand] : [];
  });
  const [a, b] = hands;
  const singles: Roles[] = hands.map((hand) => [hand]);
  const pairs: Roles[] =
    a && b && distinct(a, b)
      ? [
          [a, b],
          [b, a],
        ]
      : [];
  return { detections, aspect, singles, pairs };
}

function matchesMotionTrail(pair: Roles, reference: Roles) {
  return pair.reduce((sum, hand, i) => {
    const old = reference[i];
    if (!hand || !old) return sum;
    const scale = Math.max(hand.scale, old.scale);
    const movement =
      (0.65 * distance(hand.palm, old.palm) + 0.35 * distance(hand.wrist, old.wrist)) / scale;
    return movement <= 1.3 ? sum + movement : Infinity;
  }, 0);
}

function follow(pairs: Roles[], previous: Sample) {
  const options = pairs
    .map((roles) => ({
      roles,
      cost: matchesMotionTrail(roles, previous.roles),
    }))
    .filter(({ cost }) => Number.isFinite(cost))
    .sort((a, b) => a.cost - b.cost);
  const [first, alternate] = options;
  return first && (!alternate || alternate.cost - first.cost >= 0.14) ? first.roles : null;
}

function poseSteady(current: Roles, original: Roles) {
  return current.every((hand, i) => {
    const before = original[i];
    if (!hand || !before) return false;
    // Stability includes the fingertips that establish the pose.
    return [0, 4, 8, 12, 16].every(
      (joint) => distance(hand.points[joint]!, before.points[joint]!) < 0.31 * before.scale,
    );
  });
}

function crossedLandmark(roles: Roles, before: Roles) {
  if (!roles[1] || !before[1]) return false;
  return ([0, 1] as const).some((i) => {
    const hand = roles[i]!;
    const other = roles[i === 0 ? 1 : 0]!;
    const old = before[i]!;
    const shift = sub(hand.palm, old.palm);
    return [4, 6, 7, 8, 10, 11, 12, 16, 20].some((j) => {
      const point = hand.points[j]!;
      const prior = old.points[j]!;
      const expected = { x: prior.x + shift.x, y: prior.y + shift.y };
      return (
        distance(point, expected) > 0.48 * hand.scale &&
        other.points
          .slice(4)
          .some(
            (foreign) =>
              distance(point, foreign) < 0.12 * hand.scale &&
              distance(expected, foreign) > 0.42 * hand.scale,
          )
      );
    });
  });
}

function seed(rule: LetterRule, pairs: Roles[], now: number): Attempt | null {
  const fitting = pairs.filter(rule.starts);
  // A moving role or the single signing hand must be unambiguous.
  if (rule.motion && fitting.length !== 1) return null;
  const roles = fitting.sort((a, b) => a[0].palm.x - b[0].palm.x || a[0].palm.y - b[0].palm.y)[0];
  if (!roles) return null;
  const sample = { roles, time: now };
  return { first: sample, last: sample, count: 1, armed: null, samples: [], matchedAt: null };
}

function checkRule(
  rule: LetterRule,
  pairs: Roles[],
  now: number,
  old: Attempt | null,
): {
  attempt: Attempt | null;
  feedback: LetterFeedback;
} {
  if (rule.hands === 1 && pairs.filter(rule.starts).length > 1) {
    return { attempt: null, feedback: 'unverified' };
  }
  const previous =
    old && now > old.last.time && now - old.last.time <= MAX_FRAME_GAP_MS ? old : null;
  const roles = previous ? follow(pairs, previous.last) : null;
  if (roles && previous && crossedLandmark(roles, previous.last.roles)) {
    return { attempt: null, feedback: previous.armed ? 'motion-unverified' : 'unverified' };
  }
  if (previous?.armed && rule.motion) {
    if (
      !roles ||
      !rule.keepsReference?.(roles) ||
      distance(roles[0].palm, previous.armed.roles[0].palm) > 0.48 * roles[0].scale
    ) {
      return { attempt: null, feedback: 'motion-unverified' };
    }
    const elapsed = now - previous.armed.time;
    if (elapsed > MOTION_MS) {
      return { attempt: seed(rule, pairs, now), feedback: 'motion-unverified' };
    }
    const samples = [...previous.samples, { roles, time: now }].slice(-24);
    const matchedAt =
      previous.matchedAt ??
      (elapsed >= 130 &&
      samples.length >= 2 &&
      rule.motion(
        previous.armed.roles,
        samples.map((s) => s.roles),
        elapsed,
      )
        ? now
        : null);
    return {
      attempt: { ...previous, last: { roles, time: now }, samples, matchedAt },
      feedback: matchedAt !== null && now - matchedAt <= 550 ? 'matched' : 'do-motion',
    };
  }

  if (!roles || !previous || !rule.starts(roles) || !poseSteady(roles, previous.first.roles)) {
    const attempt = seed(rule, pairs, now);
    return {
      attempt,
      feedback: old?.armed
        ? 'motion-unverified'
        : attempt
          ? 'hold-shape'
          : pairs.length > 0
            ? 'wrong-shape'
            : old
              ? 'unverified'
              : 'missing',
    };
  }

  const sample = { roles, time: now };
  const count = previous.count + 1;
  if (rule.motion) {
    return {
      attempt: {
        ...previous,
        last: sample,
        count,
        armed: now - previous.first.time >= 90 ? sample : null,
      },
      feedback: now - previous.first.time >= 90 ? 'do-motion' : 'hold-shape',
    };
  }
  return {
    attempt: { ...previous, last: sample, count },
    feedback:
      now - previous.first.time >= HOLD_MS && count >= 4
        ? rule.partial
          ? 'partial-verified'
          : 'matched'
        : 'hold-shape',
  };
}

export function updateLetter(
  letter: PracticeLetter,
  detections: LetterDetection[] | null,
  aspect: number,
  now: number,
  previous: LetterTracking,
): LetterResult {
  return updateLetterFromFrame(letter, prepareLetterFrame(detections, aspect), now, previous);
}

export function updateLetterFromFrame(
  letter: PracticeLetter,
  frame: ReturnType<typeof prepareLetterFrame>,
  now: number,
  previous: LetterTracking,
): LetterResult {
  const { detections, aspect, singles } = frame;
  const state = previous.letter === letter ? previous : createLetterTracking(letter);
  const evaluator = letterEvaluator(letter);
  if (typeof evaluator === 'function') {
    const result = evaluator(detections, aspect, now, state.a);
    return {
      state: { ...state, a: result.state },
      feedback: result.state.feedback,
      colors: result.diagnostics.hands.map(({ role }, i) => aHandColor(role, i)),
      aDiagnostics: result.diagnostics,
    };
  }
  const rule: LetterRule = evaluator;
  const pairs = rule.hands === 1 ? singles : frame.pairs;
  const result = checkRule(rule, pairs, now, state.attempt);
  const supportMissing =
    pairs.length === 0 && singles.length === 1 && rule.singleClue?.(singles[0]![0]);
  const activeRoles = result.attempt?.last.roles;
  const ringFeedback =
    letter === 'B' && !activeRoles && singles.length === 2
      ? bRingPlacement(singles[0]![0], singles[1]![0])
      : null;
  return {
    state: { ...state, attempt: result.attempt },
    feedback:
      ringFeedback === 'ring-overlap' || ringFeedback === 'join-rings'
        ? ringFeedback
        : supportMissing
          ? 'support-missing'
          : result.feedback,
    colors: (detections ?? []).map((_, i) =>
      i === activeRoles?.[0].sourceIndex
        ? '#7ef0cf'
        : i === activeRoles?.[1]?.sourceIndex
          ? '#ffc480'
          : i === 0
            ? '#7dd3fc'
            : '#d8b4fe',
    ),
  };
}
