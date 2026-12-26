export function solve(prices, budget) {
  const seen = new Map();
  for (let i = 0; i < prices.length; i++) {
    const need = budget - prices[i];
    if (seen.has(need)) return [seen.get(need), i];
    seen.set(prices[i], i);
  }
  return [];
}
