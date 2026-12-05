'use client';

import { useQuery } from '@tanstack/react-query';
import { apiClient } from './apiClient';
import {
  mapBlogRow,
  mapProjectRow,
  mapReviewRow,
  mapServiceRow,
  mapSkillRow,
} from './mappers';
import type { ProjectDefinition } from '@/data/projects';
import type { ServiceDefinition } from '@/data/services';
import type { DisplayReview, DisplaySkill } from './mappers';
import type { BlogPost } from '@/data/blog';
import prebuildDataRaw from '@/data/prebuild.json';

const prebuildData = prebuildDataRaw as Record<string, any>;

const prebuiltProjects: ProjectDefinition[] = (prebuildData.projects || [])
  .filter((r: any) => r.status === 'published')
  .map((r: any) => mapProjectRow(r));

const prebuiltServices: ServiceDefinition[] = (prebuildData.services || [])
  .filter((r: any) => r.status === 'published')
  .map((r: any) => mapServiceRow(r));

const prebuiltReviews: DisplayReview[] = (prebuildData.reviews || [])
  .filter((r: any) => r.visible !== false)
  .map((r: any) => mapReviewRow(r));

const prebuiltBlogPosts: BlogPost[] = (prebuildData.blogPosts || [])
  .filter((r: any) => r.status === 'published')
  .map((r: any) => mapBlogRow(r));

const prebuiltSkills: DisplaySkill[] = (prebuildData.skills || [])
  .filter((r: any) => r.visible !== false)
  .map((r: any) => mapSkillRow(r));

const prebuiltSettings = prebuildData.siteSettings?.[0] ?? null;

export function useSettings() {
  return useQuery({
    queryKey: ['settings'],
    queryFn: async () => {
      const rows = await apiClient.entities.SiteSettings.list();
      return rows[0] ?? prebuiltSettings;
    },
    placeholderData: prebuiltSettings,
    staleTime: 5 * 60 * 1000,
  });
}

export function useProjects() {
  return useQuery({
    queryKey: ['projects'],
    queryFn: async () => {
      const rows = await apiClient.entities.Project.list('universe');
      if (!rows.length) return prebuiltProjects;
      return rows
        .filter((r) => r.status === 'published')
        .map((r) => mapProjectRow(r as Record<string, unknown>));
    },
    staleTime: 2 * 60 * 1000,
    placeholderData: prebuiltProjects,
  });
}

export function useProject(slug: string) {
  return useQuery({
    queryKey: ['project', slug],
    queryFn: async () => {
      const rows = await apiClient.entities.Project.filter({ slug, status: 'published' });
      if (!rows.length) {
        return prebuiltProjects.find((p: any) => p.slug === slug) ?? null;
      }
      return mapProjectRow(rows[0] as Record<string, unknown>);
    },
    placeholderData: () => prebuiltProjects.find((p: any) => p.slug === slug) ?? undefined,
    enabled: !!slug,
  });
}

export function useServices() {
  return useQuery({
    queryKey: ['services'],
    queryFn: async () => {
      const rows = await apiClient.entities.Service.list('order');
      if (!rows.length) return prebuiltServices;
      return rows
        .filter((r) => r.status === 'published')
        .map((r) => mapServiceRow(r as Record<string, unknown>));
    },
    staleTime: 5 * 60 * 1000,
    placeholderData: prebuiltServices,
  });
}

export function useService(slug: string) {
  return useQuery({
    queryKey: ['service', slug],
    queryFn: async () => {
      const rows = await apiClient.entities.Service.filter({ slug, status: 'published' });
      if (!rows.length) return prebuiltServices.find((s: any) => s.slug === slug) ?? null;
      return mapServiceRow(rows[0] as Record<string, unknown>);
    },
    placeholderData: () => prebuiltServices.find((s: any) => s.slug === slug) ?? undefined,
    enabled: !!slug,
  });
}

export function useSkills() {
  return useQuery({
    queryKey: ['skills'],
    queryFn: async () => {
      const rows = await apiClient.entities.Skill.list('order');
      if (!rows.length) return prebuiltSkills;
      return rows.filter((r) => r.visible !== false).map((r) => mapSkillRow(r as Record<string, unknown>));
    },
    placeholderData: prebuiltSkills,
  });
}

export function useReviews() {
  return useQuery({
    queryKey: ['reviews'],
    queryFn: async () => {
      const rows = await apiClient.entities.Review.list('order');
      if (!rows.length) return prebuiltReviews;
      return rows
        .filter((r) => r.visible !== false)
        .map((r) => mapReviewRow(r as Record<string, unknown>));
    },
    placeholderData: prebuiltReviews,
  });
}

export function useBlogPosts() {
  return useQuery({
    queryKey: ['blog'],
    queryFn: async () => {
      const rows = await apiClient.entities.BlogPost.list('-published_date');
      if (!rows.length) return prebuiltBlogPosts;
      return rows
        .filter((r) => r.status === 'published')
        .map((r) => mapBlogRow(r as Record<string, unknown>));
    },
    placeholderData: prebuiltBlogPosts,
  });
}

export function useBlogPost(slug: string) {
  return useQuery({
    queryKey: ['blog', slug],
    queryFn: async () => {
      const rows = await apiClient.entities.BlogPost.filter({ slug, status: 'published' });
      if (!rows.length) return prebuiltBlogPosts.find((b: any) => b.slug === slug) ?? null;
      return mapBlogRow(rows[0] as Record<string, unknown>);
    },
    placeholderData: () => prebuiltBlogPosts.find((b: any) => b.slug === slug) ?? undefined,
    enabled: !!slug,
  });
}

