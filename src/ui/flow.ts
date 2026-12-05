export type FlowState = "boot" | "login" | "auth" | "createCharacter" | "game";

export type FlowEvent =
  | "BOOT_READY"
  | "OPEN_AUTH"
  | "CLOSE_AUTH"
  | "AUTH_NEED_CHARACTER"
  | "AUTH_ENTER_GAME"
  | "PLAY_NEED_CHARACTER"
  | "PLAY_ENTER_GAME"
  | "CHARACTER_CREATED"
  | "RETURN_LOGIN"
  | "SESSION_EXPIRED";

export const FLOW_TRANSITIONS: Readonly<
  Record<FlowState, Partial<Record<FlowEvent, FlowState>>>
> = {
  boot: {
    BOOT_READY: "login",
  },
  login: {
    OPEN_AUTH: "auth",
    PLAY_NEED_CHARACTER: "createCharacter",
    PLAY_ENTER_GAME: "game",
    SESSION_EXPIRED: "auth",
  },
  auth: {
    CLOSE_AUTH: "login",
    AUTH_NEED_CHARACTER: "createCharacter",
    AUTH_ENTER_GAME: "game",
    RETURN_LOGIN: "login",
  },
  createCharacter: {
    CHARACTER_CREATED: "game",
    RETURN_LOGIN: "login",
    SESSION_EXPIRED: "login",
  },
  game: {
    RETURN_LOGIN: "login",
    SESSION_EXPIRED: "login",
  },
};

export class InvalidFlowTransitionError extends Error {
  readonly fromState: FlowState;
  readonly event: FlowEvent;

  constructor(fromState: FlowState, event: FlowEvent) {
    super(`Illegal flow transition: ${fromState} --(${event})--> ?`);
    this.name = "InvalidFlowTransitionError";
    this.fromState = fromState;
    this.event = event;
  }
}

export type FlowTransitionListener = (
  nextState: FlowState,
  prevState: FlowState,
  event: FlowEvent
) => void;

export class FlowController {
  private current: FlowState = "boot";
  private listeners = new Set<FlowTransitionListener>();
  private stateCleanups = new Map<FlowState, Set<() => void>>();

  constructor(initialState: FlowState = "boot") {
    this.current = initialState;
  }

  get state(): FlowState {
    return this.current;
  }

  canTransition(event: FlowEvent): boolean {
    return Boolean(FLOW_TRANSITIONS[this.current]?.[event]);
  }

  getNextState(event: FlowEvent): FlowState | null {
    return FLOW_TRANSITIONS[this.current]?.[event] ?? null;
  }

  registerCleanup(state: FlowState, cleanup: () => void): () => void {
    let bucket = this.stateCleanups.get(state);
    if (!bucket) {
      bucket = new Set();
      this.stateCleanups.set(state, bucket);
    }
    bucket.add(cleanup);
    return () => {
      bucket?.delete(cleanup);
    };
  }

  onTransition(listener: FlowTransitionListener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  transition(event: FlowEvent): FlowState {
    const next = FLOW_TRANSITIONS[this.current]?.[event];
    if (!next) {
      throw new InvalidFlowTransitionError(this.current, event);
    }
    const prev = this.current;
    const cleanups = this.stateCleanups.get(prev);
    if (cleanups) {
      for (const fn of Array.from(cleanups)) {
        try {
          fn();
        } catch {
          // Ensure cleanup errors never strand state transition
        }
      }
      cleanups.clear();
    }
    this.current = next;
    for (const listener of this.listeners) {
      listener(next, prev, event);
    }
    return next;
  }

  dispose(): void {
    for (const bucket of this.stateCleanups.values()) {
      for (const fn of Array.from(bucket)) {
        try {
          fn();
        } catch {
          // ignore
        }
      }
      bucket.clear();
    }
    this.listeners.clear();
  }
}
