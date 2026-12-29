import { useEffect, useState } from 'react';
import type { CameraMetrics } from './cameraMetrics';

function milliseconds(value: number | null) {
  return value === null ? 'Ölçülmedi' : `${value.toFixed(1)} ms`;
}

export function CameraMetricsPanel({ metrics }: { metrics: CameraMetrics }) {
  const [snapshot, setSnapshot] = useState(() => metrics.snapshot());
  useEffect(() => {
    const timer = window.setInterval(() => setSnapshot(metrics.snapshot()), 1000);
    return () => window.clearInterval(timer);
  }, [metrics]);

  return (
    <details className="mt-5 rounded-md border border-ink/15 bg-cream p-4 text-sm">
      <summary className="cursor-pointer font-semibold">Kamera performansı</summary>
      <dl className="mt-3 space-y-2">
        <div>
          <dt>İşleme yeri</dt>
          <dd>
            {snapshot.engine === 'worker'
              ? 'Web Worker'
              : snapshot.engine === 'main'
                ? 'Ana iş parçacığı'
                : 'Ölçülmedi'}
          </dd>
        </div>
        {snapshot.fallbackReason && (
          <div>
            <dt>Worker başlangıç hatası</dt>
            <dd>{snapshot.fallbackReason}</dd>
          </div>
        )}
        <div>
          <dt>İlk kamera karesi</dt>
          <dd>{milliseconds(snapshot.cameraFrame)}</dd>
        </div>
        <div>
          <dt>İlk görünür önizleme</dt>
          <dd>{milliseconds(snapshot.preview)}</dd>
        </div>
        <div>
          <dt>İlk el algılaması</dt>
          <dd>{milliseconds(snapshot.firstHand)}</dd>
        </div>
        <div>
          <dt>İşlenen kare</dt>
          <dd>{snapshot.frames}</dd>
        </div>
        <div>
          <dt>Model süresi (medyan / P95)</dt>
          <dd>
            {snapshot.model
              ? `${milliseconds(snapshot.model.median)} / ${milliseconds(snapshot.model.p95)} (${snapshot.model.count} kare)`
              : 'Ölçülmedi'}
          </dd>
        </div>
        <div>
          <dt>Kareden geri bildirim güncellemesine (medyan / P95)</dt>
          <dd>
            {snapshot.feedback
              ? `${milliseconds(snapshot.feedback.median)} / ${milliseconds(snapshot.feedback.p95)} (${snapshot.feedback.count} değişim)`
              : 'Ölçülmedi'}
          </dd>
        </div>
      </dl>
    </details>
  );
}
