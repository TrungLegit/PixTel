import { sfx } from "../audio/chiptuneSynth";
import { RENAME_TICKET_ITEM_ID } from "../config/onboarding";
import type { PixTelOpenWorldGame } from "../game";
import { VI, formatI18n } from "../i18n/vi";
import { AuthError, type AuthApi } from "../net/authApi";
import { normalizeCharacterName, validateCharacterName } from "../systems/validators";

export class RenameModalUI {
  private readonly modalEl: HTMLElement;
  private readonly boxEl: HTMLElement;
  private readonly titleEl: HTMLElement;
  private readonly descEl: HTMLElement;
  private readonly closeBtn: HTMLButtonElement;
  private readonly cancelBtn: HTMLButtonElement;
  private readonly confirmBtn: HTMLButtonElement;
  private readonly nameInput: HTMLInputElement;
  private readonly counterEl: HTMLElement;
  private readonly statusEl: HTMLElement;

  private readonly game: PixTelOpenWorldGame;
  private readonly getAuthApi: () => AuthApi;
  private readonly onRenamed?: () => void;
  private openState = false;
  private submitting = false;
  private checkedName = "";
  private nameValid = false;
  private debounceTimer: ReturnType<typeof setTimeout> | null = null;
  private abortCtrl: AbortController | null = null;
  private checkSeq = 0;
  private returnFocusEl: HTMLElement | null = null;
  private readonly keydownHandler: (e: KeyboardEvent) => void;

  constructor(game: PixTelOpenWorldGame, getAuthApi: () => AuthApi, onRenamed?: () => void) {
    this.game = game;
    this.getAuthApi = getAuthApi;
    this.onRenamed = onRenamed;

    this.modalEl = document.getElementById("modal-rename-char")!;
    this.boxEl = this.modalEl.querySelector(".ob-modal-box") as HTMLElement;
    this.titleEl = document.getElementById("rename-modal-title")!;
    this.descEl = document.getElementById("rename-modal-desc")!;
    this.closeBtn = document.getElementById("btn-close-rename") as HTMLButtonElement;
    this.cancelBtn = document.getElementById("btn-rename-cancel") as HTMLButtonElement;
    this.confirmBtn = document.getElementById("btn-rename-confirm") as HTMLButtonElement;
    this.nameInput = document.getElementById("rename-inp-name") as HTMLInputElement;
    this.counterEl = document.getElementById("rename-char-counter")!;
    this.statusEl = document.getElementById("rename-status-line")!;

    this.titleEl.textContent = VI.settings.renameTitle;
    this.nameInput.placeholder = VI.name.placeholder;
    this.confirmBtn.textContent = VI.settings.renameBtn;

    this.keydownHandler = (e) => this.onKeydown(e);
    this.bindEvents();
  }

  private bindEvents(): void {
    for (const btn of [this.closeBtn, this.cancelBtn, this.confirmBtn]) {
      btn.addEventListener("pointerenter", () => sfx.playUiHover());
    }

    this.closeBtn.addEventListener("click", () => {
      if (!this.submitting) this.close();
    });
    this.cancelBtn.addEventListener("click", () => {
      if (!this.submitting) this.close();
    });
    this.modalEl.addEventListener("click", (e) => {
      if (e.target === this.modalEl && !this.submitting) this.close();
    });

    this.nameInput.addEventListener("input", () => {
      this.handleNameInput();
    });

    this.confirmBtn.addEventListener("click", () => {
      void this.handleSubmit();
    });

    this.nameInput.addEventListener("keydown", (e) => {
      if (e.key === "Enter" && !this.confirmBtn.disabled) {
        e.preventDefault();
        void this.handleSubmit();
      }
    });

    window.addEventListener("keydown", this.keydownHandler);
  }

  open(): void {
    this.returnFocusEl = document.activeElement as HTMLElement | null;
    this.nameValid = false;
    this.checkedName = "";
    this.nameInput.value = "";
    this.updateCounter("");
    this.confirmBtn.disabled = true;

    const ticketCount = this.game.inv.countItem(RENAME_TICKET_ITEM_ID);
    if (ticketCount <= 0) {
      this.descEl.textContent = VI.settings.renameNoTicket;
      this.setStatus(VI.errors.MISSING_RENAME_TICKET, "error");
      this.nameInput.disabled = true;
    } else {
      this.descEl.textContent = `${VI.settings.renameDesc} (Đang giữ: x${ticketCount})`;
      this.setStatus("", "neutral");
      this.nameInput.disabled = false;
    }

    this.openState = true;
    this.modalEl.classList.remove("hidden");
    sfx.unlock();
    sfx.playModalOpen();
    if (!this.nameInput.disabled) {
      this.nameInput.focus();
    } else {
      this.cancelBtn.focus();
    }
  }

  close(): void {
    if (!this.openState) return;
    this.openState = false;
    if (this.debounceTimer) {
      clearTimeout(this.debounceTimer);
      this.debounceTimer = null;
    }
    this.abortCtrl?.abort();
    this.abortCtrl = null;
    this.modalEl.classList.add("hidden");
    sfx.playModalClose();

    if (this.returnFocusEl && this.returnFocusEl.isConnected) {
      this.returnFocusEl.focus();
    }
    this.returnFocusEl = null;
  }

  private updateCounter(raw: string): void {
    const len = normalizeCharacterName(raw).length;
    this.counterEl.textContent = `${len}/12`;
  }

  private setStatus(msg: string, tone: "neutral" | "valid" | "error"): void {
    this.statusEl.textContent = msg;
    this.statusEl.classList.remove("valid", "error");
    if (tone === "valid") this.statusEl.classList.add("valid");
    if (tone === "error") this.statusEl.classList.add("error");
  }

  private handleNameInput(): void {
    const raw = this.nameInput.value;
    this.updateCounter(raw);
    this.nameValid = false;
    this.confirmBtn.disabled = true;

    if (this.debounceTimer) {
      clearTimeout(this.debounceTimer);
      this.debounceTimer = null;
    }
    this.abortCtrl?.abort();
    this.abortCtrl = null;

    if (this.game.inv.countItem(RENAME_TICKET_ITEM_ID) <= 0) {
      this.setStatus(VI.errors.MISSING_RENAME_TICKET, "error");
      return;
    }

    const res = validateCharacterName(raw);
    if (!res.ok) {
      this.setStatus(res.code ? VI.name.errors[res.code] : VI.errors.INVALID_NAME, raw.trim() ? "error" : "neutral");
      return;
    }

    this.setStatus(VI.name.checking, "neutral");
    const seq = ++this.checkSeq;
    const candidate = res.normalized;
    this.debounceTimer = setTimeout(() => {
      void this.verifyNameAvailability(seq, candidate);
    }, 400);
  }

  private async verifyNameAvailability(seq: number, candidate: string): Promise<void> {
    const ctrl = new AbortController();
    this.abortCtrl = ctrl;
    try {
      const check = await this.getAuthApi().checkName(candidate, ctrl.signal);
      if (ctrl.signal.aborted || seq !== this.checkSeq || !this.openState) return;
      if (!check.ok) {
        const msg = check.reason ? VI.name.errors[check.reason] : VI.errors.INVALID_NAME;
        this.setStatus(msg, "error");
        this.nameValid = false;
        this.confirmBtn.disabled = true;
        sfx.playUiError();
        return;
      }
      this.checkedName = candidate;
      this.nameValid = true;
      this.confirmBtn.disabled = this.game.inv.countItem(RENAME_TICKET_ITEM_ID) <= 0;
      this.setStatus(VI.name.valid, "valid");
      sfx.playNameValid();
    } catch (err) {
      if (err instanceof Error && err.name === "AbortError") return;
      if (seq !== this.checkSeq || !this.openState) return;
      this.nameValid = false;
      this.confirmBtn.disabled = true;
      this.setStatus(VI.name.errors.NETWORK, "error");
      sfx.playUiError();
    }
  }

  private async handleSubmit(): Promise<void> {
    if (this.submitting || !this.nameValid) return;
    if (this.game.inv.countItem(RENAME_TICKET_ITEM_ID) <= 0) {
      sfx.playUiError();
      this.setStatus(VI.errors.MISSING_RENAME_TICKET, "error");
      return;
    }

    this.submitting = true;
    this.confirmBtn.disabled = true;
    this.confirmBtn.textContent = VI.auth.submitting;
    try {
      const profile = await this.getAuthApi().renameCharacter(this.checkedName, RENAME_TICKET_ITEM_ID);
      this.game.applyCharacterRename(profile.name, profile);
      this.onRenamed?.();
      sfx.playUiConfirm();
      this.game.uiToast(formatI18n(VI.settings.renameSuccess, { name: profile.name }), "good");
      this.close();
    } catch (err) {
      sfx.playUiError();
      this.nameValid = false;
      this.confirmBtn.disabled = true;
      const msg = err instanceof AuthError ? err.message : VI.errors.NETWORK_ERROR;
      this.setStatus(msg, "error");
    } finally {
      this.submitting = false;
      this.confirmBtn.textContent = VI.settings.renameBtn;
    }
  }

  private getFocusableElements(): HTMLElement[] {
    const candidates = Array.from(
      this.boxEl.querySelectorAll<HTMLElement>(
        'button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])'
      )
    );
    return candidates.filter((el) => el.offsetParent !== null && !el.closest(".hidden"));
  }

  private onKeydown(e: KeyboardEvent): void {
    if (!this.openState) return;
    if (e.key === "Escape" && !this.submitting) {
      e.preventDefault();
      this.close();
      return;
    }
    if (e.key === "Tab") {
      const list = this.getFocusableElements();
      if (list.length === 0) return;
      const first = list[0];
      const last = list[list.length - 1];
      const active = document.activeElement as HTMLElement | null;
      if (e.shiftKey) {
        if (!active || active === first || !this.boxEl.contains(active)) {
          e.preventDefault();
          last.focus();
        }
      } else {
        if (!active || active === last || !this.boxEl.contains(active)) {
          e.preventDefault();
          first.focus();
        }
      }
    }
  }

  dispose(): void {
    if (this.debounceTimer) clearTimeout(this.debounceTimer);
    this.abortCtrl?.abort();
    window.removeEventListener("keydown", this.keydownHandler);
  }
}
