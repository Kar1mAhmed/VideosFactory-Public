// The signed-out forms' submit: pending while it runs, and a refusal kept next to the form (FormError,
// the field it is about marked invalid) until the next try, instead of a toast that disappears while
// the person is still typing.
import { useState, type FormEvent } from "react";
import { useAction } from "../../lib/hooks";
import { ApiError, errorMessage } from "../../lib/http";

export interface Refusal {
  message: string;
  /** The HTTP status, 0 when the server could not be reached. */
  status: number;
}

export function useAuthSubmit(work: () => Promise<void>) {
  const [refused, setRefused] = useState<Refusal | null>(null);
  const action = useAction(work, {
    toastError: false,
    onError: (error) => setRefused({ message: errorMessage(error), status: error instanceof ApiError ? error.status : 0 }),
  });
  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    setRefused(null);
    void action.run();
  };
  return { onSubmit, pending: action.pending, refused };
}
