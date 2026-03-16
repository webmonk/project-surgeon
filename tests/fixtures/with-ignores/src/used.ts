export function usedFunction() {
  return 'used';
}

// surgeon-ignore-next-line deadcode
export function intentionallyUnused() {
  return 'this is intentionally unused but ignored';
}

// This one is NOT ignored, should be flagged
export function actuallyUnused() {
  return 'this should be flagged';
}
