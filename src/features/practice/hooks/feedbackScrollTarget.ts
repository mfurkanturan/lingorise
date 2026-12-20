/** The action row is relative to the card, which is relative to the scroll content. */
export function feedbackScrollTarget(
  cardY: number,
  row: { y: number; height: number },
  viewportHeight: number,
  offset: number,
): number | null {
  const top = cardY + row.y;
  const bottom = top + row.height;
  if (top < offset) return top;
  return bottom > offset + viewportHeight ? bottom - viewportHeight : null;
}
