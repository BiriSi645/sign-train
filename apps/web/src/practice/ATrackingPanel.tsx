import { useEffect, useRef, useState } from 'react';
import { aHandColor, type ADiagnostics, type ARole } from './alphabetTracking';

const roleLabel: Record<ARole, string> = { v: 'V yapan el', pointer: 'Yatay işaret parmağı' };
const trackLabel: Record<ADiagnostics['tracking'], string> = {
  waiting: 'Rol ataması bekleniyor',
  reliable: 'İki el güvenilir biçimde izleniyor',
  holding: 'Geçici kayıp veya belirsizlik, önceki roller korunuyor',
  unclear: 'Roller güvenilir biçimde belirlenemedi',
};

const positionLabel: Record<NonNullable<ADiagnostics['positionCheck']>, string> = {
  'tracking-jump': 'Eklem diğer ele sıçramış olabilir',
  'insufficient-entry': 'V açıklığına giriş için yeterli kanıt yok',
  'direction-or-outside': 'Yön uygun değil veya parmak açıklığın dışında',
  entry: 'Parmak bölümü V açıklığına giriyor',
};

export function ATrackingPanel({ read }: { read: () => ADiagnostics | null }) {
  const panel = useRef<HTMLDetailsElement>(null);
  const [diagnostic, setDiagnostic] = useState(read);
  useEffect(() => {
    const timer = window.setInterval(() => {
      if (panel.current?.open) setDiagnostic(read());
    }, 250);
    return () => window.clearInterval(timer);
  }, [read]);

  return (
    <details ref={panel} className="mt-5 rounded-md border border-ink/15 bg-cream p-4">
      <summary className="cursor-pointer font-semibold">A takibi · Geliştirme</summary>
      <dl className="mt-3 space-y-2 text-sm">
        <div className="flex flex-wrap gap-x-2">
          <dt>Algılanan el sayısı</dt>
          <dd className="font-bold tabular-nums">{diagnostic?.count ?? 'Ölçüm yok'}</dd>
        </div>
        <div className="flex flex-wrap gap-x-2">
          <dt>Takip durumu</dt>
          <dd>{diagnostic ? trackLabel[diagnostic.tracking] : 'Kamera verisi bekleniyor'}</dd>
        </div>
        {diagnostic?.positionCheck && (
          <div className="flex flex-wrap gap-x-2">
            <dt>Konum kontrolü</dt>
            <dd>{positionLabel[diagnostic.positionCheck]}</dd>
          </div>
        )}
        {diagnostic && diagnostic.retainedRoles.length > 0 && (
          <div className="flex flex-wrap gap-x-2">
            <dt>Önceki kareden korunan</dt>
            <dd>{diagnostic.retainedRoles.map((role) => roleLabel[role]).join(', ')}</dd>
          </div>
        )}
      </dl>
      {diagnostic && diagnostic.hands.length > 0 && (
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          {diagnostic.hands.map(({ role, reliable, points }, i) => (
            <details className="rounded-lg border border-ink/15 bg-white p-3 text-sm" key={i}>
              <summary className="cursor-pointer">
                <span
                  aria-hidden="true"
                  className="mr-2 inline-block h-3 w-3 rounded-full border border-ink/30"
                  style={{ backgroundColor: aHandColor(role, i) }}
                />
                Algılama {i + 1} · {role ? roleLabel[role] : 'Rol belirsiz'} · {points.length} nokta
                {!reliable && ' · Kadraj yetersiz'}
              </summary>
              <table className="mt-2 w-full text-right tabular-nums">
                <caption className="sr-only">Aynalanmış önizlemede eklem konumları (0–1)</caption>
                <thead>
                  <tr>
                    <th scope="col">Nokta</th>
                    <th scope="col">X</th>
                    <th scope="col">Y</th>
                  </tr>
                </thead>
                <tbody>
                  {points.map(({ x, y }, joint) => (
                    <tr key={joint}>
                      <th scope="row">{joint}</th>
                      <td>{(1 - x).toFixed(3)}</td>
                      <td>{y.toFixed(3)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </details>
          ))}
        </div>
      )}
    </details>
  );
}
