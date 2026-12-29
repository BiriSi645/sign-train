import {
  distance,
  distanceToSegment,
  pairScale,
  ring,
  sub,
  type Hand,
  type Point,
} from './letterGeometry';

type Edge = readonly [Point, Point];

function contour(hand: Hand) {
  const points = [1, 2, 3, 4, 8, 7, 6, 5].map((i) => hand.points[i]!);
  const edges = points.map((point, i): Edge => [point, points[(i + 1) % points.length]!]);
  // The gaps between fingertips and between finger bases are not visible finger edges.
  const visible = edges.filter((_, i) => i !== 3 && i !== 7);
  const center = points.reduce(
    (mean, p) => ({
      x: mean.x + p.x / points.length,
      y: mean.y + p.y / points.length,
    }),
    { x: 0, y: 0 },
  );
  return { points, edges, visible, center };
}

function distanceToEdge(point: Point, [start, end]: Edge) {
  return distanceToSegment(point, start, end);
}

function crosses([a, b]: Edge, [c, d]: Edge) {
  function side(start: Point, end: Point, p: Point) {
    const line = sub(end, start);
    const offset = sub(p, start);
    return line.x * offset.y - line.y * offset.x;
  }
  const opposite = (a: number, b: number) => (a > 1e-9 && b < -1e-9) || (b > 1e-9 && a < -1e-9);
  return opposite(side(a, b, c), side(a, b, d)) && opposite(side(c, d, a), side(c, d, b));
}

function inside(point: Point, edges: Edge[], margin: number) {
  if (edges.some((edge) => distanceToEdge(point, edge) <= margin)) return false;
  return (
    edges.filter(
      ([a, b]) =>
        a.y > point.y !== b.y > point.y &&
        point.x < a.x + ((point.y - a.y) * (b.x - a.x)) / (b.y - a.y),
    ).length %
      2 ===
    1
  );
}

export function bRingPlacement(a: Hand, b: Hand) {
  if (!ring(a) || !ring(b)) return 'not-rings';
  const first = contour(a);
  const second = contour(b);
  const scale = pairScale(a, b);
  const margin = 0.035 * scale;
  if (
    distance(first.center, second.center) < 0.2 * scale ||
    first.edges.some((edge) => second.edges.some((other) => crosses(edge, other))) ||
    first.points.some((point) => inside(point, second.edges, margin)) ||
    second.points.some((point) => inside(point, first.edges, margin))
  )
    return 'ring-overlap';

  const gap = Math.min(
    ...first.visible.flatMap((edge) =>
      second.visible.flatMap((other) => [
        ...edge.map((point) => distanceToEdge(point, other)),
        ...other.map((point) => distanceToEdge(point, edge)),
      ]),
    ),
  );
  return gap <= 0.05 * scale ? 'joined' : 'join-rings';
}
