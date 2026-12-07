/** Stands in for the browser's EventSource: records what was opened and lets a test push events. */
export class FakeEventSource {
  static last: FakeEventSource | undefined;
  static opened: FakeEventSource[] = [];
  readonly listeners = new Map<string, ((e: MessageEvent) => void)[]>();
  onerror: ((e: Event) => void) | null = null;
  closed = false;
  /** 0 connecting, 1 open, 2 closed: the browser gives up retrying once it is 2. */
  readyState = 0;
  constructor(readonly url: string) {
    FakeEventSource.last = this;
    FakeEventSource.opened.push(this);
  }
  addEventListener(type: string, fn: (e: MessageEvent) => void) {
    this.listeners.set(type, [...(this.listeners.get(type) ?? []), fn]);
  }
  close() {
    this.closed = true;
    this.readyState = 2;
  }
  /** Deliver an event; `lastEventId` is the SSE `id:` line. */
  emit(type: string, data: string, lastEventId = "") {
    this.readyState = 1;
    for (const fn of this.listeners.get(type) ?? [])
      fn(new MessageEvent(type, { data, lastEventId }));
  }
  /** The connection drops: 0 while the browser retries, 2 once it has given up. */
  fail(readyState: 0 | 2 = 0) {
    this.readyState = readyState;
    this.onerror?.(new Event("error"));
  }
  static reset() {
    FakeEventSource.last = undefined;
    FakeEventSource.opened = [];
  }
}

export const asEventSource = FakeEventSource as unknown as typeof EventSource;
