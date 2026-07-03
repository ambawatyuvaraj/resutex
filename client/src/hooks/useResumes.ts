import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { listResumes, createResume, deleteResume } from '../lib/api';

const RESUMES_KEY = ['resumes'] as const;

export function useResumes() {
  // staleTime 0 so returning to the dashboard always reflects the latest titles/edits.
  return useQuery({ queryKey: RESUMES_KEY, queryFn: listResumes, staleTime: 0 });
}

export function useCreateResume() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: createResume,
    onSuccess: () => qc.invalidateQueries({ queryKey: RESUMES_KEY }),
  });
}

export function useDeleteResume() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: deleteResume,
    onSuccess: () => qc.invalidateQueries({ queryKey: RESUMES_KEY }),
  });
}
