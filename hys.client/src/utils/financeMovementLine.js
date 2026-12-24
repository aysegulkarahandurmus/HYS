export function withSelectedItemUnit(line, itemId, items = []) {
  const item = items.find((candidate) => String(candidate.id) === String(itemId));
  return { ...line, itemId: String(itemId), unit: item?.unit || '' };
}
