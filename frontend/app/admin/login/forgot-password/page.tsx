import type { Metadata } from "next";
import AdminForgotPasswordForm from "@/components/admin/AdminForgotPasswordForm";

export const metadata: Metadata = {
  title: "Admin forgot password",
  robots: { index: false, follow: false },
};

// Lives under /admin/login so the admin layout shows it without the console shell or a sign-in check.
export default function AdminForgotPasswordPage() {
  return <AdminForgotPasswordForm />;
}
