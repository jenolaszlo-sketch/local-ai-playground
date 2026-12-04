// Minimal Chrome DevTools Protocol client for Node >= 22 (global WebSocket/fetch).
// Zero dependencies. Used to drive the real installed Chrome build over
// --remote-debugging-port with an experimental --user-data-dir.

export async function listTargets(port = 9333) {
  const res = await fetch(`http://127.0.0.1:${port}/json/list`);
  if (!res.ok) throw new Error(`CDP list failed: HTTP ${res.status}`);
  return res.json();
}

// Creates a fresh page target (escapes any network emulation left on older targets).
export async function createPageTarget(port = 9333, url = 'about:blank') {
  const res = await fetch(`http://127.0.0.1:${port}/json/new?${encodeURIComponent(url)}`, { method: 'PUT' });
  if (!res.ok) throw new Error(`CDP /json/new failed: HTTP ${res.status}`);
  return res.json();
}

export async function connect(port = 9333, { targetType = 'page', webSocketDebuggerUrl = null, targetId = null } = {}) {
  let target;
  if (webSocketDebuggerUrl) {
    target = { webSocketDebuggerUrl, type: 'page', id: targetId ?? 'adhoc' };
  } else {
    const targets = await listTargets(port);
    target = targets.find((t) => t.type === targetType) ?? targets[0];
  }
  if (!target) throw new Error('No CDP targets available');
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    ws.onopen = resolve;
    ws.onerror = (e) => reject(new Error('WebSocket error: ' + (e.message ?? 'unknown')));
  });
  let nextId = 0;
  const pending = new Map();
  const listeners = new Map();
  ws.onmessage = (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.id !== undefined && pending.has(msg.id)) {
      const { resolve, reject } = pending.get(msg.id);
      pending.delete(msg.id);
      if (msg.error) reject(new Error(`${msg.error.message} ${msg.error.data ?? ''}`));
      else resolve(msg.result);
    } else if (msg.method) {
      const subs = listeners.get(msg.method) ?? [];
      for (const fn of subs) fn(msg.params);
    }
  };
  const send = (method, params = {}) =>
    new Promise((resolve, reject) => {
      const id = ++nextId;
      pending.set(id, { resolve, reject });
      ws.send(JSON.stringify({ id, method, params }));
    });
  const on = (method, fn) => {
    if (!listeners.has(method)) listeners.set(method, []);
    listeners.get(method).push(fn);
  };
  return {
    target,
    send,
    on,
    close: () => ws.close(),
  };
}

export async function evaluate(cdp, expression, { awaitPromise = true, timeoutMs = 120000 } = {}) {
  const result = await cdp.send('Runtime.evaluate', {
    expression,
    awaitPromise,
    returnByValue: true,
    userGesture: true,
  });
  if (result.exceptionDetails) {
    const d = result.exceptionDetails;
    throw new Error(
      'Page exception: ' +
        (d.exception?.description ?? d.text ?? JSON.stringify(d)).slice(0, 4000),
    );
  }
  return result.result?.value;
}

export async function navigate(cdp, url, { timeoutMs = 60000 } = {}) {
  const loaded = new Promise((resolve) => {
    const timer = setTimeout(resolve, timeoutMs);
    cdp.on('Page.loadEventFired', () => {
      clearTimeout(timer);
      resolve();
    });
  });
  await cdp.send('Page.enable');
  await cdp.send('Page.navigate', { url });
  await loaded;
}
