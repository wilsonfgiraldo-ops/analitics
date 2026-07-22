import PageMeta from "../../components/common/PageMeta";
import AuthLayout from "./AuthPageLayout";
import SignUpForm from "../../components/auth/SignUpForm";

export default function SignUp() {
  return (
    <>
      <PageMeta
        title="Crear cuenta · SOLTEC Analytics"
        description="Crea tu cuenta en SOLTEC Analytics y consolida la información de tu empresa."
      />
      <AuthLayout>
        <SignUpForm />
      </AuthLayout>
    </>
  );
}
