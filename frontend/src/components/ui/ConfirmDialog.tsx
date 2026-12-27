import React from 'react';
import { AlertTriangle } from 'lucide-react';
import { Modal } from './Modal';
import { Button } from './Button';

interface ConfirmDialogProps {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: string;
  description: string;
  confirmLabel?: string;
  variant?: 'primary' | 'danger';
  loading?: boolean;
}

export const ConfirmDialog: React.FC<ConfirmDialogProps> = ({
  open,
  onClose,
  onConfirm,
  title,
  description,
  confirmLabel = 'Confirm',
  variant = 'primary',
  loading = false,
}) => (
  <Modal open={open} onClose={onClose} title={title} size="sm">
    <div className="flex items-start gap-3">
      <div
        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border ${
          variant === 'danger'
            ? 'border-rose-500/30 bg-rose-500/12 text-rose-400'
            : 'border-blue-500/30 bg-blue-500/12 text-blue-400'
        }`}
      >
        <AlertTriangle className="h-4 w-4" />
      </div>
      <p className="text-sm leading-relaxed text-slate-300">{description}</p>
    </div>
    <div className="mt-6 flex items-center justify-end gap-2.5">
      <Button variant="secondary" size="sm" onClick={onClose}>
        Cancel
      </Button>
      <Button
        variant={variant === 'danger' ? 'danger' : 'primary'}
        size="sm"
        loading={loading}
        onClick={() => {
          onConfirm();
          onClose();
        }}
      >
        {confirmLabel}
      </Button>
    </div>
  </Modal>
);
