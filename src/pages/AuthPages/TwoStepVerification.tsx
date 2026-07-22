import OtpForm from "../../components/auth/OtpForm";
import PageMeta from "../../components/common/PageMeta";
import AuthLayout from "./AuthPageLayout";

export default function TwoStepVerification() {
  return (
    <>
      <PageMeta
        title="Verificación en dos pasos · SOLTEC Analytics"
        description="Confirma tu identidad para acceder a SOLTEC Analytics."
      />
      <AuthLayout>
        <OtpForm />
      </AuthLayout>
    </>
  );
}
