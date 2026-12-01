import { useQuery } from '@tanstack/react-query';
import { ApiError, api } from '@/core/api';
import type { Flow, Matrix, Meta } from './model';

type Pending = { status: 'pending' };
const isPending = (data: unknown): data is Pending => (data as Pending | undefined)?.status === 'pending';
type Params = Record<string, string | number | undefined>;

/** الواجهة معزولة عن الإنترنت: أول طلب يردّ 202 ثم يجلب عامل الطابور البيانات من OEC، فنعيد السؤال كل ثانيتين حتى تجهز. */
function usePolled<T>(path: string, params: Params, enabled = true) {
  const query = useQuery({
    queryKey: ['trade-explorer', path, params],
    queryFn: ({ signal }) => api<T | Pending>(`trade-explorer/${path}`, params, signal),
    enabled,
    staleTime: 3_600_000,
    retry: (count, error) => error instanceof ApiError && error.status === 429 && count < 4,
    retryDelay: 3000,
    refetchInterval: (state) => (isPending(state.state.data) ? 2000 : false),
  });
  const pending = isPending(query.data);
  return {
    data: pending ? undefined : (query.data as T | undefined),
    loading: enabled && (query.isLoading || pending),
    error: query.error,
    refetch: query.refetch,
  };
}

export const useMeta = () => usePolled<Meta>('meta', {});

export const useMatrix = (reporter: string, year: number | undefined, flow: Flow) =>
  usePolled<Matrix>('matrix', { reporter, year, flow }, year != null);

export const useTrend = (reporter: string, flow: Flow, partner?: string, product?: string) =>
  usePolled<{ points: [number, number][] }>('trend', { reporter, flow, partner, product });

export type Line = { code: string; name: string; value: number; tons: number | null };
export const useLines = (reporter: string, year: number | undefined, flow: Flow, product?: string, partner?: string) =>
  usePolled<{ rows: Line[] }>('lines', { reporter, year, flow, product, partner }, year != null && product != null);

type TariffRate = { rate: number; type: 'PREF' | 'MFN'; nomenclature: string; specific_lines: number };
export const useTariffs = (reporter: string, year: number, hs6?: string) =>
  usePolled<{ rates: Record<string, TariffRate> | [] }>('tariffs', { reporter, year, hs6 }, hs6 != null);
