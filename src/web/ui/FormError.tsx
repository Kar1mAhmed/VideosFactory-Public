// Why a form was refused, shown above its button until the next try: a wrong password stays in view
// while the person types it again. Announced once as an alert. Renders nothing without a message.
export interface FormErrorProps {
  message: string | null;
}

export function FormError({ message }: FormErrorProps) {
  if (!message) return null;
  return (
    <p className="form-error" role="alert">
      {message}
    </p>
  );
}
