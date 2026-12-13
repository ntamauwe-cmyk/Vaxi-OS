import type { Metadata } from 'next';
import { CertificateVerification } from './verification';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = {
  title: 'Certificate verification — VAXI Academy',
  description: 'Verify a VAXI Academy course certificate.',
};

export default async function AcademyCertificatePage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  return <CertificateVerification code={code} apiBase={process.env.VAXI_API_BASE ?? '/api/v1'} />;
}
