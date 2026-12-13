'use client';

import { useEffect, useState } from 'react';

type Certificate = {
  courseTitle: string;
  level: string;
  issuedAt: string;
  certificateCode: string;
  status: 'valid';
};

export function CertificateVerification({ code, apiBase }: { code: string; apiBase: string }) {
  const [certificate, setCertificate] = useState<Certificate | null>(null);
  const [state, setState] = useState<'loading' | 'valid' | 'invalid' | 'unavailable'>('loading');

  useEffect(() => {
    let active = true;
    if (!/^VAXI-[A-F0-9]{24}$/.test(code)) {
      setState('invalid');
      return () => { active = false; };
    }
    fetch(`${apiBase}/courses/certificate/${encodeURIComponent(code)}`, { headers: { accept: 'application/json' }, cache: 'no-store' })
      .then(async (response) => {
        if (response.status === 404) throw new Error('invalid');
        if (!response.ok) throw new Error('unavailable');
        return response.json() as Promise<Certificate>;
      })
      .then((result) => {
        if (!active) return;
        setCertificate(result);
        setState('valid');
      })
      .catch((error: unknown) => {
        if (!active) return;
        setState(error instanceof Error && error.message === 'invalid' ? 'invalid' : 'unavailable');
      });
    return () => { active = false; };
  }, [apiBase, code]);

  const heading = state === 'valid' ? 'Certificate verified' : state === 'loading' ? 'Verifying certificate' : state === 'invalid' ? 'Certificate not found' : 'Verification unavailable';
  const description = state === 'valid'
    ? 'This certificate is recorded by VAXI Academy.'
    : state === 'loading'
      ? 'Checking the certificate against the VAXI Academy record.'
      : state === 'invalid'
        ? 'This code does not match a valid VAXI Academy certificate.'
        : 'The VAXI Academy verification service could not be reached. Try again shortly.';

  return (
    <main className="certificate-page">
      <a className="certificate-back" href="/academy">← VAXI Academy</a>
      <section className="certificate-sheet" aria-labelledby="certificate-heading" aria-live="polite">
        <div className={`certificate-seal certificate-seal-${state}`} aria-hidden="true">{state === 'valid' ? '✓' : state === 'loading' ? '…' : '!'}</div>
        <p className="certificate-eyebrow">VAXI ACADEMY · CREDENTIAL RECORD</p>
        <h1 id="certificate-heading">{heading}</h1>
        <p className="certificate-description">{description}</p>
        {certificate && (
          <dl className="certificate-details">
            <div><dt>Course</dt><dd>{certificate.courseTitle}</dd></div>
            <div><dt>Level</dt><dd>{certificate.level}</dd></div>
            <div><dt>Issued</dt><dd>{new Date(certificate.issuedAt).toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' })}</dd></div>
            <div><dt>Certificate ID</dt><dd className="certificate-code">{certificate.certificateCode}</dd></div>
          </dl>
        )}
        <div className="certificate-footer"><span>VAXI OS</span><span>LEARN · BUILD · ADVANCE</span></div>
      </section>
      <p className="certificate-privacy">Verification confirms the credential and course record. Learner identity and workspace details are not disclosed.</p>
    </main>
  );
}
