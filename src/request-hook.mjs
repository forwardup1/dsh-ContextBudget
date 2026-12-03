/** Frozen Harness requests must be replaced, never mutated. */
export function requestHook(bridge, loadState) {
  const projected = new WeakSet();
  return function (options, next) {
    if (projected.has(options)) { bridge.observe(options); return next(); }
    const messages = options.sessionId && Array.isArray(options.messages)
      ? bridge.projectMessages(options.sessionId, options.messages, loadState(options.sessionId)) : options.messages;
    if (!messages || messages.every((message, index) => message === options.messages[index])) {
      bridge.observe(options); return next();
    }
    const replacement = Object.freeze({ ...options, messages: Object.freeze(messages) });
    projected.add(replacement);
    // Re-enter the public runtime with a new envelope; the guard delegates exactly once.
    return this.stream(replacement);
  };
}
