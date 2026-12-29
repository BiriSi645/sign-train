interface Point {
  x: number;
  y: number;
  z: number;
}

export type Pose = number[];
export type DemoPose = 'open' | 'fist';

const fingers = [
  [1, 2, 3, 4],
  [5, 6, 7, 8],
  [9, 10, 11, 12],
  [13, 14, 15, 16],
  [17, 18, 19, 20],
] as const;

function angle(a: Point, b: Point, c: Point) {
  const u = [a.x - b.x, a.y - b.y, a.z - b.z];
  const v = [c.x - b.x, c.y - b.y, c.z - b.z];
  const lengths = Math.hypot(...u) * Math.hypot(...v);
  if (lengths < 1e-8) return NaN;
  const dot = u.reduce((sum, value, i) => sum + value * v[i]!, 0);
  return Math.acos(Math.max(-1, Math.min(1, dot / lengths))) / Math.PI;
}

export function describePose(points: Point[]): Pose | null {
  if (points.length !== 21) return null;
  const pose = fingers.flatMap(([base, middle, distal, tip]) => [
    angle(points[0]!, points[base]!, points[middle]!),
    angle(points[base]!, points[middle]!, points[distal]!),
    angle(points[middle]!, points[distal]!, points[tip]!),
  ]);
  return pose.every(Number.isFinite) ? pose : null;
}

export function matchesDemo(pose: Pose, target: DemoPose): boolean {
  // Compare only the four long fingers. Thumb placement may vary in both demos.
  return fingers.slice(1).every((_, index) => {
    const offset = (index + 1) * 3;
    const base = pose[offset]!;
    const middle = pose[offset + 1]!;
    const distal = pose[offset + 2]!;
    return target === 'open'
      ? base > 0.68 && middle > 0.76 && distal > 0.72
      : base < 0.74 && middle < 0.72;
  });
}

export function matchesReference(pose: Pose, reference: Pose): boolean {
  const errors = pose.map((value, index) => Math.abs(value - reference[index]!));
  return Math.hypot(...errors) / Math.sqrt(errors.length) < 0.14 && Math.max(...errors) < 0.3;
}
