import {
  resolveClipPriority,
  type AnimClipSpec,
  type AnimFrameEvent,
  type AnimPhase,
} from "./animData";

export type AnimEventHandler<TClipId extends string = string> = (
  event: AnimFrameEvent,
  clipId: TClipId,
  snapshot: Readonly<AnimSnapshot<TClipId>>
) => void;

export interface AnimStateMachineOptions<TClipId extends string = string> {
  initialClip?: TClipId;
  onEvent?: AnimEventHandler<TClipId>;
  speedMultiplier?: number;
  maxEventsPerStep?: number;
}

export interface AnimRequestOptions {
  force?: boolean;
  restart?: boolean;
}

export interface AnimSnapshot<TClipId extends string = string> {
  currentClipId: TClipId;
  frameIndex: number;
  normalizedTime: number;
  phase: AnimPhase;
  squashX: number;
  squashY: number;
  completed: boolean;
  loopCount: number;
  frozen: boolean;
  firedEventCount: number;
}

interface CompiledClip<TClipId extends string> {
  readonly spec: AnimClipSpec<TClipId>;
  readonly frames: number;
  readonly rate: number;
  readonly priority: number;
  readonly interruptPriority: number;
  readonly cancelableFromFrame: number;
  readonly activeFrame: number;
  readonly recoveryFrame: number;
  readonly holdOnEnd: boolean;
  readonly canExitSet: ReadonlySet<string> | null;
  readonly sortedEvents: readonly AnimFrameEvent[];
  readonly squashStretch: readonly (readonly [number, number])[] | null;
}

const MAX_LOOP_ITERATIONS_PER_STEP = 10_000;
const DEFAULT_EVENT_BUFFER_CAPACITY = 64;

function clamp01(v: number): number {
  return v <= 0 ? 0 : v >= 1 ? 1 : v;
}

function compileClip<TClipId extends string>(spec: AnimClipSpec<TClipId>): CompiledClip<TClipId> {
  const frames = Number.isFinite(spec.frames) && spec.frames > 0 ? spec.frames : 1;
  const fps = Number.isFinite(spec.fps) && spec.fps > 0 ? spec.fps : 0;
  const speedScale = Number.isFinite(spec.speedScale) && spec.speedScale > 0 ? spec.speedScale : 0;
  const priority = resolveClipPriority(spec);
  const interruptPriority =
    typeof spec.interruptPriority === "number" && Number.isFinite(spec.interruptPriority)
      ? spec.interruptPriority
      : priority + 1;

  const cancelableFromFrame = Number.isNaN(spec.cancelableFromFrame)
    ? frames
    : spec.cancelableFromFrame < 0
      ? 0
      : spec.cancelableFromFrame;

  let activeFrame = 0;
  let recoveryFrame = frames;
  if (!spec.loop) {
    if (typeof spec.activeFrame === "number" && Number.isFinite(spec.activeFrame)) {
      activeFrame = Math.max(0, Math.min(frames, spec.activeFrame));
    } else {
      activeFrame = frames <= 1 ? 0 : Math.max(1, Math.round(frames * 0.22));
    }
    if (typeof spec.recoveryFrame === "number" && Number.isFinite(spec.recoveryFrame)) {
      recoveryFrame = Math.max(activeFrame, Math.min(frames, spec.recoveryFrame));
    } else {
      recoveryFrame = frames <= 1 ? frames : Math.max(activeFrame + 1, Math.round(frames * 0.45));
    }
  }

  const sortedEvents = spec.events
    .map((ev) => ({
      ...ev,
      frame: !Number.isFinite(ev.frame) ? 0 : ev.frame < 0 ? 0 : ev.frame,
    }))
    .sort((a, b) => a.frame - b.frame);

  return {
    spec,
    frames,
    rate: fps * speedScale,
    priority,
    interruptPriority,
    cancelableFromFrame,
    activeFrame,
    recoveryFrame,
    holdOnEnd: Boolean(spec.holdOnEnd),
    canExitSet: spec.canExitTo && spec.canExitTo.length > 0 ? new Set(spec.canExitTo) : null,
    sortedEvents,
    squashStretch: spec.squashStretch && spec.squashStretch.length > 0 ? spec.squashStretch : null,
  };
}

/**
 * Zero-GC declarative Animation State Machine (Phase G2).
 *
 * Pre-compiles clip metadata and allocates fixed event/snapshot buffers in its constructor so
 * `step(dt)` performs 0 heap allocations while firing frame events exactly once per cursor crossing
 * and supporting Co-op per-target visual micro-freeze (`applyTargetMicroFreeze`).
 */
export class AnimStateMachine<TClipId extends string = string> {
  private readonly _clips = new Map<TClipId, CompiledClip<TClipId>>();
  private readonly _initialClipId: TClipId;
  private readonly _firedSlots: (AnimFrameEvent | null)[];
  private readonly _snapshot: AnimSnapshot<TClipId>;

  private _onEvent: AnimEventHandler<TClipId> | null = null;
  private _speedMultiplier = 1;

  private _current: CompiledClip<TClipId>;
  private _frameCursor = 0;
  private _completed = false;
  private _loopCount = 0;
  private _cycleStartPending = true;
  private _freezeRemainingSec = 0;
  private _firedCount = 0;
  private _transitionToken = 0;

  constructor(
    clips: Readonly<Record<TClipId, AnimClipSpec<TClipId>>>,
    initialOrOptions?: TClipId | AnimStateMachineOptions<TClipId>,
    onEvent?: AnimEventHandler<TClipId>
  ) {
    let initialClip: TClipId | undefined;
    let eventCapacity = DEFAULT_EVENT_BUFFER_CAPACITY;

    if (typeof initialOrOptions === "string") {
      initialClip = initialOrOptions;
      this._onEvent = onEvent ?? null;
    } else if (initialOrOptions && typeof initialOrOptions === "object") {
      initialClip = initialOrOptions.initialClip;
      this._onEvent = initialOrOptions.onEvent ?? onEvent ?? null;
      if (
        typeof initialOrOptions.speedMultiplier === "number" &&
        Number.isFinite(initialOrOptions.speedMultiplier) &&
        initialOrOptions.speedMultiplier >= 0
      ) {
        this._speedMultiplier = initialOrOptions.speedMultiplier;
      }
      if (
        typeof initialOrOptions.maxEventsPerStep === "number" &&
        Number.isFinite(initialOrOptions.maxEventsPerStep) &&
        initialOrOptions.maxEventsPerStep >= 8
      ) {
        eventCapacity = Math.floor(initialOrOptions.maxEventsPerStep);
      }
    } else {
      this._onEvent = onEvent ?? null;
    }

    let firstId: TClipId | undefined;
    for (const key of Object.keys(clips) as TClipId[]) {
      const spec = clips[key];
      if (!spec) continue;
      this._clips.set(key, compileClip(spec));
      if (firstId === undefined) firstId = key;
    }

    if (firstId === undefined) {
      throw new Error("AnimStateMachine requires at least one AnimClipSpec.");
    }

    const fallbackId = this._clips.has("idle" as TClipId) ? ("idle" as TClipId) : firstId;
    const resolvedInitial =
      initialClip !== undefined && this._clips.has(initialClip) ? initialClip : fallbackId;

    this._initialClipId = resolvedInitial;
    this._current = this._clips.get(resolvedInitial)!;
    this._firedSlots = new Array<AnimFrameEvent | null>(eventCapacity).fill(null);

    this._snapshot = {
      currentClipId: this._current.spec.id,
      frameIndex: 0,
      normalizedTime: 0,
      phase: this._resolvePhase(this._current, 0),
      squashX: 1,
      squashY: 1,
      completed: false,
      loopCount: 0,
      frozen: false,
      firedEventCount: 0,
    };
    this._syncSnapshot(false);
  }

  get currentClipId(): TClipId {
    return this._snapshot.currentClipId;
  }

  get frameIndex(): number {
    return this._snapshot.frameIndex;
  }

  get normalizedTime(): number {
    return this._snapshot.normalizedTime;
  }

  get phase(): AnimPhase {
    return this._snapshot.phase;
  }

  get squashX(): number {
    return this._snapshot.squashX;
  }

  get squashY(): number {
    return this._snapshot.squashY;
  }

  get completed(): boolean {
    return this._snapshot.completed;
  }

  get loopCount(): number {
    return this._snapshot.loopCount;
  }

  get frozen(): boolean {
    return this._snapshot.frozen;
  }

  get firedEventCount(): number {
    return this._firedCount;
  }

  get frameCursor(): number {
    return this._frameCursor;
  }

  get currentClip(): AnimClipSpec<TClipId> {
    return this._current.spec;
  }

  setEventHandler(handler: AnimEventHandler<TClipId> | null): void {
    this._onEvent = handler;
  }

  setSpeedMultiplier(multiplier: number): void {
    if (!Number.isFinite(multiplier) || multiplier < 0) {
      this._speedMultiplier = 0;
      return;
    }
    this._speedMultiplier = multiplier;
  }

  hasClip(clipId: string): clipId is TClipId {
    return this._clips.has(clipId as TClipId);
  }

  getSnapshot(): Readonly<AnimSnapshot<TClipId>> {
    return this._snapshot;
  }

  getFiredEvent(index: number): AnimFrameEvent | undefined {
    if (index < 0 || index >= this._firedCount) return undefined;
    return this._firedSlots[index] ?? undefined;
  }

  forEachFiredEvent(fn: (event: AnimFrameEvent, index: number) => void): void {
    for (let i = 0; i < this._firedCount; i++) {
      const ev = this._firedSlots[i];
      if (ev) fn(ev, i);
    }
  }

  /**
   * Freezes only this entity's animation frame progression for `durationMs` milliseconds.
   * Used in Co-op where global simulation `dt` must never pause.
   */
  applyTargetMicroFreeze(durationMs: number): void {
    if (!Number.isFinite(durationMs) || durationMs <= 0) return;
    const sec = durationMs * 0.001;
    if (sec > this._freezeRemainingSec) {
      this._freezeRemainingSec = sec;
    }
    this._snapshot.frozen = true;
  }

  clearMicroFreeze(): void {
    this._freezeRemainingSec = 0;
    this._snapshot.frozen = false;
  }

  reset(clipId?: TClipId): void {
    const targetId = clipId !== undefined && this._clips.has(clipId) ? clipId : this._initialClipId;
    const target = this._clips.get(targetId)!;
    this._freezeRemainingSec = 0;
    this._firedCount = 0;
    this._enterClip(target);
  }

  canTransition(nextClipId: TClipId, force = false): boolean {
    const next = this._clips.get(nextClipId);
    if (!next) return false;
    if (force) return true;

    const cur = this._current;
    if (cur.spec.id === next.spec.id) {
      return !cur.spec.loop && this._completed;
    }

    // Terminal / locked poses (e.g. downed, death) remain locked after finishing unless allowed.
    if (cur.holdOnEnd) {
      if (cur.canExitSet && cur.canExitSet.has(next.spec.id)) {
        return true;
      }
      return next.priority >= cur.interruptPriority;
    }

    // Looping states and finished non-loop states yield freely to any next state.
    if (cur.spec.loop || this._completed) {
      return true;
    }

    // Cancel window reached (e.g. recovery cancel into walk / combo / dash).
    if (this._frameCursor >= cur.cancelableFromFrame) {
      return true;
    }

    // Before cancelableFromFrame: only sufficiently higher-priority interrupts (hurt / downed) pass.
    return next.priority >= cur.interruptPriority;
  }

  request(nextClipId: TClipId, options?: boolean | AnimRequestOptions): boolean {
    const next = this._clips.get(nextClipId);
    if (!next) return false;

    const force = typeof options === "boolean" ? options : Boolean(options?.force);
    const restart = typeof options === "boolean" ? false : Boolean(options?.restart);

    if (this._current.spec.id === next.spec.id) {
      if (force || (restart && (!this._current.spec.loop || this._frameCursor > 0))) {
        this._enterClip(next);
        return true;
      }
      if (!this._current.spec.loop && this._completed) {
        this._enterClip(next);
        return true;
      }
      return false;
    }

    if (!this.canTransition(nextClipId, force)) {
      return false;
    }

    this._enterClip(next);
    return true;
  }

  forceState(nextClipId: TClipId): boolean {
    return this.request(nextClipId, { force: true, restart: true });
  }

  /**
   * Advances the animation cursor by `dt` seconds with 0 heap allocations.
   * Returns a reused snapshot view updated in-place.
   */
  step(dt: number, onEvent?: AnimEventHandler<TClipId>): Readonly<AnimSnapshot<TClipId>> {
    this._firedCount = 0;

    if (!Number.isFinite(dt) || dt <= 0) {
      this._syncSnapshot(this._freezeRemainingSec > 0);
      return this._snapshot;
    }

    let remainingDt = dt;
    if (this._freezeRemainingSec > 0) {
      if (remainingDt <= this._freezeRemainingSec + 1e-12) {
        const nextFreeze = this._freezeRemainingSec - remainingDt;
        this._freezeRemainingSec = nextFreeze > 1e-12 ? nextFreeze : 0;
        this._syncSnapshot(true);
        return this._snapshot;
      }
      remainingDt -= this._freezeRemainingSec;
      this._freezeRemainingSec = 0;
    }

    const clip = this._current;
    const rate = clip.rate * this._speedMultiplier;
    if (rate <= 0 || remainingDt <= 0) {
      this._syncSnapshot(false);
      return this._snapshot;
    }

    const activeToken = this._transitionToken;
    const frames = clip.frames;
    let remainingFrames = remainingDt * rate;

    if (!clip.spec.loop) {
      if (!this._completed) {
        const prev = this._frameCursor;
        const rawNext = prev + remainingFrames;
        const next = rawNext >= frames ? frames : rawNext;

        if (this._cycleStartPending && next > 0) {
          this._cycleStartPending = false;
          this._emitZeroFrameEvents(clip, activeToken, onEvent);
          if (this._transitionToken !== activeToken) return this._snapshot;
        }

        this._emitRangeEvents(clip, prev, next, activeToken, onEvent);
        if (this._transitionToken !== activeToken) return this._snapshot;

        this._frameCursor = next;
        if (rawNext >= frames) {
          this._completed = true;
        }
      }
      this._syncSnapshot(false);
      return this._snapshot;
    }

    let iterations = 0;
    while (remainingFrames > 0 && iterations < MAX_LOOP_ITERATIONS_PER_STEP) {
      iterations++;
      const prev = this._frameCursor;
      const avail = frames - prev;
      const reachedEnd = remainingFrames >= avail;
      const stepFrames = reachedEnd ? avail : remainingFrames;
      const rawNext = reachedEnd ? frames : prev + remainingFrames;
      const next = rawNext >= frames ? frames : rawNext;

      if (this._cycleStartPending && stepFrames > 0) {
        this._cycleStartPending = false;
        this._emitZeroFrameEvents(clip, activeToken, onEvent);
        if (this._transitionToken !== activeToken) return this._snapshot;
      }

      this._emitRangeEvents(clip, prev, next, activeToken, onEvent);
      if (this._transitionToken !== activeToken) return this._snapshot;

      remainingFrames = reachedEnd ? remainingFrames - avail : 0;
      if (reachedEnd || next >= frames) {
        this._frameCursor = 0;
        this._loopCount += 1;
        this._cycleStartPending = true;
      } else {
        this._frameCursor = next;
      }
    }

    this._syncSnapshot(false);
    return this._snapshot;
  }

  private _enterClip(next: CompiledClip<TClipId>): void {
    this._transitionToken++;
    this._current = next;
    this._frameCursor = 0;
    this._completed = false;
    this._loopCount = 0;
    this._cycleStartPending = true;
    this._syncSnapshot(this._freezeRemainingSec > 0);
  }

  private _emitZeroFrameEvents(
    clip: CompiledClip<TClipId>,
    activeToken: number,
    stepHandler?: AnimEventHandler<TClipId>
  ): void {
    const events = clip.sortedEvents;
    for (let i = 0; i < events.length; i++) {
      const ev = events[i];
      if (ev.frame > 0) break;
      this._recordAndNotify(ev, clip.spec.id, stepHandler);
      if (this._transitionToken !== activeToken) return;
    }
  }

  private _emitRangeEvents(
    clip: CompiledClip<TClipId>,
    prev: number,
    next: number,
    activeToken: number,
    stepHandler?: AnimEventHandler<TClipId>
  ): void {
    const events = clip.sortedEvents;
    for (let i = 0; i < events.length; i++) {
      const ev = events[i];
      if (ev.frame <= prev) continue;
      if (ev.frame > next) break;
      this._recordAndNotify(ev, clip.spec.id, stepHandler);
      if (this._transitionToken !== activeToken) return;
    }
  }

  private _recordAndNotify(
    ev: AnimFrameEvent,
    clipId: TClipId,
    stepHandler?: AnimEventHandler<TClipId>
  ): void {
    if (this._firedCount < this._firedSlots.length) {
      this._firedSlots[this._firedCount] = ev;
      this._firedCount++;
    }
    this._syncSnapshot(false);
    if (stepHandler) {
      stepHandler(ev, clipId, this._snapshot);
    }
    if (this._onEvent && this._onEvent !== stepHandler) {
      this._onEvent(ev, clipId, this._snapshot);
    }
  }

  private _resolvePhase(clip: CompiledClip<TClipId>, frameIndex: number): AnimPhase {
    if (
      clip.spec.loop &&
      clip.spec.activeFrame === undefined &&
      clip.spec.recoveryFrame === undefined
    ) {
      return "loop";
    }
    if (frameIndex < clip.activeFrame) return "anticipation";
    if (frameIndex < clip.recoveryFrame) return "active";
    return "recovery";
  }

  private _syncSnapshot(frozen: boolean): void {
    const clip = this._current;
    const frames = clip.frames;
    const rawIndex = Math.floor(this._frameCursor);
    const maxIndex = Math.max(0, frames - 1);
    const frameIndex = this._completed
      ? maxIndex
      : rawIndex < 0
        ? 0
        : rawIndex > maxIndex
          ? maxIndex
          : rawIndex;

    const normalizedTime = this._completed ? 1 : clamp01(this._frameCursor / frames);
    const phase = this._resolvePhase(clip, frameIndex);

    let squashX = 1;
    let squashY = 1;
    const curve = clip.squashStretch;
    if (curve && curve.length > 0) {
      if (curve.length === 1) {
        squashX = curve[0][0];
        squashY = curve[0][1];
      } else if (clip.spec.loop) {
        const len = curve.length;
        const pos = normalizedTime * len;
        const base = Math.floor(pos);
        const i0 = base % len;
        const i1 = (i0 + 1) % len;
        const frac = pos - base;
        squashX = curve[i0][0] + (curve[i1][0] - curve[i0][0]) * frac;
        squashY = curve[i0][1] + (curve[i1][1] - curve[i0][1]) * frac;
      } else {
        const last = curve.length - 1;
        const pos = normalizedTime * last;
        const i0 = Math.min(last, Math.floor(pos));
        const i1 = Math.min(last, i0 + 1);
        const frac = pos - i0;
        squashX = curve[i0][0] + (curve[i1][0] - curve[i0][0]) * frac;
        squashY = curve[i0][1] + (curve[i1][1] - curve[i0][1]) * frac;
      }
    }

    const snap = this._snapshot;
    snap.currentClipId = clip.spec.id;
    snap.frameIndex = frameIndex;
    snap.normalizedTime = normalizedTime;
    snap.phase = phase;
    snap.squashX = squashX;
    snap.squashY = squashY;
    snap.completed = this._completed;
    snap.loopCount = this._loopCount;
    snap.frozen = frozen;
    snap.firedEventCount = this._firedCount;
  }
}
