module.exports = {
  solve(text) {
    const pairs = { ')': '(', ']': '[', '}': '{' };
    const stack = [];
    for (const ch of text) {
      if (ch in pairs) {
        if (!stack.length || stack.pop() !== pairs[ch]) return false;
      } else {
        stack.push(ch);
      }
    }
    return stack.length === 0;
  },
};
