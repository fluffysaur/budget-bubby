/**
 * SVG path for a smooth line through evenly spaced values. Monotone cubic
 * (Fritsch-Carlson), so the curve never rises above or dips below the real
 * values between two points.
 */

export interface CurvePoint {
    x: number;
    y: number;
}

/** Spreads values over a width x height box, largest at the top. */
export function toCurvePoints(
    values: number[],
    width: number,
    height: number,
    pad = 0,
): CurvePoint[] {
    if (values.length === 0) return [];
    const min = Math.min(...values);
    const range = Math.max(...values) - min;
    const inner = height - pad * 2;
    return values.map((v, i) => ({
        x: values.length === 1 ? width / 2 : (i / (values.length - 1)) * width,
        y:
            range === 0
                ? height / 2
                : pad + inner - ((v - min) / range) * inner,
    }));
}

function slopes(points: CurvePoint[]): number[] {
    const secants = points
        .slice(1)
        .map((p, i) => (p.y - points[i].y) / (p.x - points[i].x));
    return points.map((_, i) => {
        if (i === 0) return secants[0];
        if (i === points.length - 1) return secants[secants.length - 1];
        const [before, after] = [secants[i - 1], secants[i]];
        if (before * after <= 0) return 0;
        // Harmonic mean keeps each segment monotone
        return (2 * before * after) / (before + after);
    });
}

export function smoothPath(points: CurvePoint[]): string {
    if (points.length < 2) return "";
    const n = (v: number) => Number(v.toFixed(2));
    const m = slopes(points);
    return points.reduce((path, p, i) => {
        if (i === 0) return `M${n(p.x)},${n(p.y)}`;
        const prev = points[i - 1];
        const third = (p.x - prev.x) / 3;
        return `${path} C${n(prev.x + third)},${n(prev.y + m[i - 1] * third)} ${n(p.x - third)},${n(p.y - m[i] * third)} ${n(p.x)},${n(p.y)}`;
    }, "");
}
