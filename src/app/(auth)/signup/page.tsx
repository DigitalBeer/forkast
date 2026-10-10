import SignUpForm from "@/components/auth/SignUpForm";

export const metadata = {
  title: "Sign Up | Forkast",
};

export default function SignUpPage() {
  return (
    <div className="flex items-center justify-center min-h-screen p-4">
      <div className="w-full max-w-md">
        {/* Headings live in SignUpForm so they can change after sign-up. */}
        <SignUpForm />
      </div>
    </div>
  );
}
