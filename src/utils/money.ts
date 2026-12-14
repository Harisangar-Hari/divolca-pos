// Money text for the screens. Always 2 decimals, never a long float.
export const money = (value: unknown): string => {
    const n = Number(value ?? 0);
    if (!Number.isFinite(n)) return "0.00";
    return n.toLocaleString("en-US", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    });
};
