import React from 'react';
import { CheckCircle2 } from 'lucide-react';

export default function Toast({ message }) {
  if (!message) return null;
  return (
    <div className="toast toast-enter" role="status" aria-live="polite">
      <CheckCircle2 size={16} color="#7bd3a7" />
      <span>{message}</span>
    </div>
  );
}
