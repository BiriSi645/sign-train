export interface SignLanguage {
  id: string;
  code: string;
  name: string;
  isActive: boolean;
}

interface LanguageResponse {
  data: SignLanguage[];
}

const apiUrl = import.meta.env.VITE_API_URL ?? 'http://localhost:4000';

export async function getLanguages(signal?: AbortSignal): Promise<SignLanguage[]> {
  const response = await fetch(`${apiUrl}/api/v1/languages`, { signal: signal ?? null });

  if (!response.ok) {
    throw new Error('Dil seçenekleri şu anda alınamıyor.');
  }

  const result = (await response.json()) as LanguageResponse;
  return result.data;
}
