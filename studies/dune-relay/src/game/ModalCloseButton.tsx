"use client";
import type { Ref } from "react";

type Props = { label: string; onClick: () => void; disabled?: boolean; buttonRef?: Ref<HTMLButtonElement> };

export function ModalCloseButton({ label, onClick, disabled, buttonRef }: Props) {
  return <button ref={buttonRef} type="button" className="modal-close" aria-label={label} title={label} disabled={disabled} onClick={onClick}>
    <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" aria-hidden="true"><path d="M5 5l14 14M19 5L5 19" /></svg>
  </button>;
}
