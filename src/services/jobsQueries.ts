import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { searchJobs, fetchJobDetail, fetchJobOfTheDay, JobSearchParams } from './jobsApi';

export function useJobs(params: JobSearchParams) {
  return useInfiniteQuery({
    queryKey: ['jobs', params],
    queryFn: ({ pageParam }: { pageParam: number }) => searchJobs({ ...params, page: pageParam }),
    initialPageParam: 1,
    getNextPageParam: (lastPage) =>
      lastPage.page * lastPage.limit < lastPage.total ? lastPage.page + 1 : undefined,
    staleTime: 1000 * 60 * 5,
  });
}

export function useJobDetail(provider: string, reference: string) {
  return useQuery({
    queryKey: ['job-detail', provider, reference],
    queryFn: () => fetchJobDetail(provider, reference),
    enabled: !!provider && !!reference,
  });
}

export function useJobOfTheDay() {
  return useQuery({
    queryKey: ['job-of-the-day'],
    queryFn: fetchJobOfTheDay,
    staleTime: 1000 * 60 * 60,
  });
}
