import { InMemoryFixflowStore } from '../src/storage/in-memory-fixflow.store.js';

/**
 * Second, small storage implementation used only in tests.
 * It reuses the in-memory behaviour but reports a different driver name and records
 * every storage method that business services call. Binding it to FIXFLOW_STORE
 * proves services depend on the token, not on a concrete class.
 */
export class RecordingFakeStore extends InMemoryFixflowStore {
  override readonly driver: string = 'recording-fake';
  readonly calls: string[] = [];

  constructor() {
    super();
    return new Proxy(this, {
      get: (target, prop, receiver) => {
        const value = Reflect.get(target, prop, receiver);
        if (
          typeof value === 'function' &&
          typeof prop === 'string' &&
          prop !== 'constructor'
        ) {
          return (...args: unknown[]) => {
            target.calls.push(prop);
            return (value as (...a: unknown[]) => unknown).apply(
              receiver,
              args,
            );
          };
        }
        return value;
      },
    });
  }
}
