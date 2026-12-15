export function ConfirmMessage({ title, message }: { title: string; message: string }) {
  return (
    <div className="min-h-screen flex items-center justify-center bg-background">
      <div className="text-center max-w-md px-4">
        <h1 className="text-2xl font-bold text-destructive">{title}</h1>
        <p className="mt-2 text-muted-foreground">{message}</p>
        <a href="/login" className="mt-4 inline-block text-primary hover:underline">
          Back to login
        </a>
      </div>
    </div>
  );
}
