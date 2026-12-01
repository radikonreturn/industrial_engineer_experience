import React from 'react';
import { Button, Modal } from './ui';

export default function ConfirmModal({
  isOpen,
  title,
  message,
  confirmLabel = 'Onayla',
  cancelLabel = 'Vazgeç',
  isLoading = false,
  onConfirm,
  onCancel,
}) {
  return (
    <Modal isOpen={isOpen} title={title} onClose={onCancel} maxWidth="max-w-md">
      <div className="px-5 py-4 text-sm leading-relaxed text-zinc-600">
        {message}
      </div>

      <div className="flex items-center justify-end gap-2 border-t border-zinc-200 bg-zinc-50/70 px-5 py-3 rounded-b-lg">
        <Button
          type="button"
          variant="secondary"
          onClick={onCancel}
          disabled={isLoading}
        >
          {cancelLabel}
        </Button>
        <Button
          type="button"
          variant="danger"
          onClick={onConfirm}
          disabled={isLoading}
        >
          {isLoading ? 'Sıfırlanıyor...' : confirmLabel}
        </Button>
      </div>
    </Modal>
  );
}
