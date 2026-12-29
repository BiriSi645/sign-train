import { alphabet, type PracticeLetter } from './alphabet';
import { facesLikePosterA, MAX_FRAME_GAP_MS } from './alphabetA';
import {
  distance,
  facingCAperture,
  folded,
  spreadThumbIndex,
  traceableThumb,
  type Hand,
} from './letterGeometry';
import { letterRules } from './letterRules';
import {
  createLetterTracking,
  prepareLetterFrame,
  updateLetterFromFrame,
  type LetterDetection,
  type LetterTracking,
} from './letterTracking';

const motionVariants = new Map<PracticeLetter, PracticeLetter>([
  ['C', 'Ç'],
  ['G', 'Ğ'],
  ['I', 'İ'],
  ['L', 'J'],
  ['O', 'Ö'],
  ['S', 'Ş'],
  ['U', 'Ü'],
  ['V', 'Y'],
]);
const STATIC_OBSERVATION_MS = 750;
const CANDIDATE_HOLD_MS = 90;

function sameHand(before: Hand, current: Hand) {
  const scale = Math.max(before.scale, current.scale);
  return (
    distance(before.palm, current.palm) < 1.3 * scale &&
    distance(before.wrist, current.wrist) < 1.55 * scale
  );
}

function isolatedIndex(hand: Hand) {
  // The selected-letter rule checks the index. In free recognition it also
  // needs evidence that this isn't the shared index component of another pose.
  return (
    folded(hand, 'middle') &&
    folded(hand, 'ring') &&
    folded(hand, 'pinky') &&
    traceableThumb(hand) &&
    folded(hand, 'thumb') &&
    !facingCAperture(hand) &&
    !spreadThumbIndex(hand)
  );
}

export function createFreeRecognition() {
  const tracks = new Map<PracticeLetter, LetterTracking>();
  const completedMotion = new Set<PracticeLetter>();
  let previous: { hands: Hand[]; time: number; aspect: number } | undefined;
  let pending: { text: string; since: number } | undefined;

  function reset() {
    tracks.clear();
    completedMotion.clear();
    previous = undefined;
    pending = undefined;
  }

  function update(detections: LetterDetection[] | null, aspect: number, now: number): string {
    const frame = prepareLetterFrame(detections, aspect);
    const hands = frame.singles.map(([hand]) => hand);
    if (
      !detections?.length ||
      hands.length !== detections.length ||
      (hands.length === 2 && frame.pairs.length === 0)
    ) {
      reset();
      return '';
    }

    if (
      previous &&
      (now <= previous.time ||
        now - previous.time > MAX_FRAME_GAP_MS ||
        aspect !== previous.aspect ||
        hands.length !== previous.hands.length ||
        ![hands, [...hands].reverse()].some((order) =>
          previous!.hands.every((hand, i) => sameHand(hand, order[i]!)),
        ))
    ) {
      reset();
    }
    previous = { hands, time: now, aspect };

    const matched = new Set<PracticeLetter>();
    let partialMatch = false;
    for (const { letter } of alphabet) {
      const requiredHands = letter === 'A' ? 2 : letterRules[letter].hands;
      if (requiredHands !== hands.length) continue;
      const result = updateLetterFromFrame(
        letter,
        frame,
        now,
        tracks.get(letter) ?? createLetterTracking(letter),
      );
      const attempt = result.state.attempt;
      const referenceHand = attempt?.last.roles[0];
      const v = result.state.a.tracks?.v.hand;
      if (
        letter === 'A' &&
        (result.aDiagnostics?.tracking !== 'reliable' || !v || !facesLikePosterA(v))
      ) {
        tracks.delete(letter);
        continue;
      }
      if ((letter === 'I' || letter === 'İ') && referenceHand && !isolatedIndex(referenceHand)) {
        tracks.delete(letter);
        continue;
      }
      tracks.set(letter, result.state);
      if (result.feedback === 'partial-verified') partialMatch = true;
      if (result.feedback !== 'matched') continue;
      if (motionVariants.has(letter) && attempt && now - attempt.first.time < STATIC_OBSERVATION_MS)
        continue;
      matched.add(letter);
      if (letter !== 'A' && 'motion' in letterRules[letter]) completedMotion.add(letter);
    }

    for (const [base, motion] of motionVariants) {
      if (!tracks.get(base)?.attempt && !matched.has(motion)) completedMotion.delete(motion);
      // A visible motion resolves its own static counterpart. Never reuse a
      // motion vote as a new static guess while its starting shape remains.
      if (completedMotion.has(motion)) matched.delete(base);
    }

    // Every candidate passed its own full rule and the same temporal gate.
    // Without comparable evidence, report up to two candidates in alphabet order.
    const text = !partialMatch && matched.size <= 2 ? [...matched].join(' / ') : '';
    if (!text) {
      pending = undefined;
      return '';
    }
    if (pending?.text !== text) {
      pending = { text, since: now };
      return '';
    }
    return now - pending.since >= CANDIDATE_HOLD_MS ? text : '';
  }

  return { update, reset };
}
