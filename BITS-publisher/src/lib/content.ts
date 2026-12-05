import { useCallback } from "react";
import {
  getRecruitmentSettings,
  listEvents,
  listPublishedArticles,
  type ArticleData,
  type RecruitmentSettings,
  type SiteEvent,
} from "../supabase";
import { sortByNewest, tsToDate } from "./articles";
import { useAsync } from "./useAsync";

// Module-level promise caches so moving between public pages does not refetch.
// A cache entry expires after TTL_MS, and reload() clears it first.
const TTL_MS = 60_000;
type Cache<T> = { at: number; promise: Promise<T> } | null;
let articlesCache: Cache<ArticleData[]> = null;
let eventsCache: Cache<SiteEvent[]> = null;
let recruitmentCache: Cache<RecruitmentSettings> = null;

function cached<T>(cache: Cache<T>, load: () => Promise<T>): NonNullable<Cache<T>> {
  if (cache && Date.now() - cache.at < TTL_MS) return cache;
  return { at: Date.now(), promise: load() };
}

export function usePublishedArticles() {
  const loader = useCallback(async () => {
    articlesCache = cached(articlesCache, async () => sortByNewest(await listPublishedArticles()));
    try {
      return await articlesCache.promise;
    } catch (error) {
      articlesCache = null;
      throw error;
    }
  }, []);
  const state = useAsync(loader, "We could not load the latest articles.");
  return {
    ...state,
    reload: () => {
      articlesCache = null;
      state.reload();
    },
  };
}

export function useEvents() {
  const loader = useCallback(async () => {
    eventsCache = cached(eventsCache, listEvents);
    try {
      return await eventsCache.promise;
    } catch (error) {
      eventsCache = null;
      throw error;
    }
  }, []);
  const state = useAsync(loader, "We could not load events.");
  return {
    ...state,
    reload: () => {
      eventsCache = null;
      state.reload();
    },
  };
}

export function useRecruitment() {
  const loader = useCallback(async () => {
    recruitmentCache = cached(recruitmentCache, getRecruitmentSettings);
    try {
      return await recruitmentCache.promise;
    } catch (error) {
      recruitmentCache = null;
      throw error;
    }
  }, []);
  const state = useAsync(loader, "We could not load recruitment information.");
  return {
    ...state,
    reload: () => {
      recruitmentCache = null;
      state.reload();
    },
  };
}

export function invalidatePublicContent() {
  articlesCache = null;
  eventsCache = null;
  recruitmentCache = null;
}

/** Events whose end (or start, when no end) is in the future, or whose date is unannounced. */
export function splitEvents(events: SiteEvent[], now = new Date()) {
  const upcoming: SiteEvent[] = [];
  const past: SiteEvent[] = [];
  for (const event of events) {
    const start = tsToDate(event.startsAt);
    const end = tsToDate(event.endsAt) ?? start;
    if (!start) upcoming.push(event);
    else if ((end ?? start).getTime() >= now.getTime()) upcoming.push(event);
    else past.push(event);
  }
  const when = (e: SiteEvent) => tsToDate(e.startsAt)?.getTime() ?? Number.MAX_SAFE_INTEGER;
  upcoming.sort((a, b) => when(a) - when(b));
  past.sort((a, b) => when(b) - when(a));
  return { upcoming, past };
}
