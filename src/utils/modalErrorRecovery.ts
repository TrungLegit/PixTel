import type { ModalId } from "../game";

const CHUNK_LOAD_ERROR_RE =
  /dynamically imported module|Importing a module script failed|Failed to fetch/i;

export function isChunkLoadError(error: unknown): boolean {
  return error instanceof Error && CHUNK_LOAD_ERROR_RE.test(error.message);
}

/**
 * Resets a failed lazy-loaded modal back to null so `activeModal` never stays
 * stuck non-null and freezes input, then notifies the user via toast.
 */
export function handleAsyncModalLoadFailure(
  failedModal: ModalId,
  error: unknown,
  controls: {
    setModal: (modal: ModalId, payload?: unknown) => void;
    toast: (msg: string, tone: "info" | "good" | "warn" | "epic") => void;
  }
): void {
  if (failedModal !== null) {
    controls.setModal(null);
  }
  const msg = isChunkLoadError(error)
    ? "Không thể tải cửa sổ (có bản cập nhật mới) — hãy nhấn F5 tải lại trang nếu cần."
    : "Không thể tải giao diện này. Vui lòng thử lại.";
  controls.toast(msg, "warn");
}
