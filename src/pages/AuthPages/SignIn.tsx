import PageMeta from "../../components/common/PageMeta";
import AuthLayout from "./AuthPageLayout";
import SignInForm from "../../components/auth/SignInForm";

export default function SignIn() {
  return (
    <>
      <PageMeta
        title="Iniciar sesión · SOLTEC Analytics"
        description="Accede a tu plataforma de inteligencia de negocios SOLTEC Analytics."
      />
      <AuthLayout>
        <SignInForm />
      </AuthLayout>
    </>
  );
}
