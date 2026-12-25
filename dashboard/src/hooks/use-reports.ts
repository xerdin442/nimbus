'use client';

import { keepPreviousData, useMutation, useQuery } from '@tanstack/react-query';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { errorMessage } from '@/lib/errors';
import type { ReportQuery } from '@/lib/types';

/** The last report stays while the next one loads. */
export const useReportSummary = (query: ReportQuery) =>
  useQuery({
    queryKey: ['reports', 'summary', query],
    queryFn: () => api.reports.summary(query),
    placeholderData: keepPreviousData,
  });

export const useReportShowtimes = (query: ReportQuery, page: number) =>
  useQuery({
    queryKey: ['reports', 'showtimes', query, page],
    queryFn: () => api.reports.showtimes(query, page),
    placeholderData: keepPreviousData,
  });

export const useReportDownload = (filename: string) =>
  useMutation({
    mutationFn: api.reports.export,
    onSuccess: (file) => {
      const link = document.createElement('a');
      link.href = URL.createObjectURL(file);
      link.download = filename;
      link.click();
      URL.revokeObjectURL(link.href);
    },
    onError: (error) =>
      toast.error('The report didn’t download', {
        description: errorMessage(error),
      }),
  });
