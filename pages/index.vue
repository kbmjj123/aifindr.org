<template>
  <!-- ═══ Hero 区 ═══ -->
  <section id="home" class="pt-12 pb-9 lg:pt-12 lg:pb-9">
    <div class="hero-tag">Open Source</div>
    <h1 class="hero-title">
      Discover <em>AI Tools</em><br />Built for Makers.
    </h1>
    <p class="hero-sub">
      Open-source AI tool directory. Submit your tool, get 3 permanent dofollow backlinks.
    </p>
    <!-- Hero search -->
    <div class="w-full">
      <SearchBar :expanded="true" />
    </div>
  </section>

  <!-- ═══ Trending 区 ═══ -->
  <section id="trending" class="mb-10" style="scroll-margin-top: 68px">
    <div class="flex items-center justify-between mb-4">
      <div>
        <h2 class="font-sans font-bold text-[16px]" style="color: var(--color-text-primary)">🔥 Trending</h2>
        <p class="font-body text-[12px]" style="color: var(--color-text-muted)">Clicks and views in the last 7 days</p>
      </div>
    </div>
    <div class="flex gap-3 overflow-x-auto pb-2 lg:grid lg:grid-cols-4 lg:gap-[10px] scrollbar-none">
      <ToolCardCompact v-for="t in trending" :key="t.slug" :tool="t" />
    </div>
  </section>

  <!-- ═══ Featured 区 ═══ -->
  <section v-if="featured.length > 0" id="featured" class="mb-10" style="scroll-margin-top: 68px">
    <div class="flex items-center justify-between mb-4">
      <h2 class="font-sans font-bold text-[16px]" style="color: var(--color-text-primary)">⭐ Featured Tools</h2>
      <span class="font-body text-[11px]" style="color: var(--color-text-muted)">Handpicked</span>
    </div>
    <div class="grid grid-cols-1 md:grid-cols-2 gap-[10px]">
      <ToolCard v-for="t in featured" :key="t.slug" :tool="t" />
    </div>
  </section>

  <!-- ═══ Browse by Category 区 ═══ -->
  <section class="mb-10">
    <h2 class="font-sans font-bold text-[16px] mb-4" style="color: var(--color-text-primary)">
      Browse by Category
    </h2>
    <div class="grid grid-cols-2 lg:grid-cols-3 gap-2">
      <NuxtLink v-for="cat in categories" :key="cat.slug" :to="`/tools/${cat.slug}`"
        class="flex items-center gap-2.5 px-3 rounded-lg"
        :style="{ background: 'var(--color-bg-surface)', border: '1px solid var(--color-border)', height: '64px' }"
        @mouseenter="($event.currentTarget as HTMLElement).style.borderColor = 'var(--color-border-hover)'"
        @mouseleave="($event.currentTarget as HTMLElement).style.borderColor = 'var(--color-border)'">
        <span class="text-lg shrink-0">{{ cat.emoji }}</span>
        <div class="min-w-0">
          <div class="font-sans font-semibold text-[13px]" style="color: var(--color-text-primary)">
            {{ cat.name }}
          </div>
          <div class="font-body text-[11px]" style="color: var(--color-text-muted)">{{ catCounts[cat.slug] || 0 }} tools</div>
        </div>
      </NuxtLink>
    </div>
  </section>

  <!-- ═══ Recently Added 区 ═══ -->
  <section id="recent" class="mb-10" style="scroll-margin-top: 68px">
    <div class="flex items-center justify-between mb-4">
      <h2 class="font-sans font-bold text-[16px]" style="color: var(--color-text-primary)">
        🆕 Recently Added
      </h2>
      <NuxtLink to="/tools" class="font-body text-[12px]" style="color: var(--color-accent)">
        View all tools &rarr;
      </NuxtLink>
    </div>
    <ToolGrid>
      <ToolCard v-for="t in recent" :key="t.slug" :tool="t" />
    </ToolGrid>
  </section>

  <!-- ═══ Submission Sites 入口 ═══ -->
  <section class="mb-10 rounded-lg p-5"
    :style="{ background: 'var(--color-bg-surface)', border: '1px solid var(--color-border)' }">
    <div class="flex flex-wrap items-start justify-between gap-4">
      <div class="min-w-0">
        <h2 class="font-sans font-bold text-[16px] mb-1" style="color: var(--color-text-primary)">
          Where to submit for a backlink
        </h2>
        <p class="font-body text-[12px] leading-relaxed max-w-160" style="color: var(--color-text-secondary)">
          A free directory of 848 platforms that accept product submissions — filter by cost, dofollow links,
          domain rating and approval speed. Curated lists group the best fits by goal.
        </p>
      </div>
      <div class="flex flex-wrap items-center gap-4 font-body text-[11px]">
        <NuxtLink to="/backlink-sites" style="color: var(--color-accent)">Browse all sites &rarr;</NuxtLink>
        <NuxtLink to="/backlink-sites/all" style="color: var(--color-accent)">Sites A–Z &rarr;</NuxtLink>
        <NuxtLink to="/submission-lists" style="color: var(--color-accent)">See curated lists &rarr;</NuxtLink>
      </div>
    </div>
    <div v-if="directoryLinks.length" class="mt-4 pt-3 font-body text-[11px]" :style="{ borderTop: '1px solid var(--color-border)' }">
      <span style="color: var(--color-text-muted)">Top platforms:</span>
      <NuxtLink v-for="site in directoryLinks" :key="site.slug" :to="`/backlink-sites/${site.slug}`"
        class="inline-block mr-3 no-underline" style="color: var(--color-text-link)">{{ site.name }}</NuxtLink>
    </div>
    <div v-if="listLinks.length" class="mt-2 font-body text-[11px]">
      <span style="color: var(--color-text-muted)">Curated lists:</span>
      <NuxtLink v-for="list in listLinks" :key="list.slug" :to="`/submission-lists/${list.slug}`"
        class="inline-block mr-3 no-underline" style="color: var(--color-text-link)">{{ list.title }}</NuxtLink>
    </div>
  </section>

  <!-- ═══ Submit CTA 区 ═══ -->
  <section class="cta-section mb-10">
    <h2 class="font-sans font-extrabold text-[20px] tracking-tight mb-2"
      style="color: var(--color-text-primary)">
      Get 3 Free Backlinks for Your Tool
    </h2>
    <p class="font-body text-[13px] mb-6" style="color: var(--color-text-muted)">
      Submit your AI tool and get a permanent GitHub Pages listing, an aifindr.org tool page, and your contributor page — all with dofollow links.
    </p>

    <div class="flex flex-wrap justify-center gap-6 mb-6">
      <div class="flex items-center gap-2 font-body text-[13px]" style="color: var(--color-text-secondary)">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="var(--color-success)" stroke-width="2.5">
          <circle cx="12" cy="12" r="10"/><path d="M9 12l2 2 4-4"/>
        </svg>
        GitHub Pages <span class="font-body text-[11px]" style="color: var(--color-text-muted)">Dofollow</span>
      </div>
      <div class="flex items-center gap-2 font-body text-[12px]" style="color: var(--color-text-secondary)">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="var(--color-success)" stroke-width="2.5">
          <circle cx="12" cy="12" r="10"/><path d="M9 12l2 2 4-4"/>
        </svg>
        aifindr.org <span class="font-body text-[11px]" style="color: var(--color-text-muted)">DA growing</span>
      </div>
      <div class="flex items-center gap-2 font-body text-[12px]" style="color: var(--color-text-secondary)">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="var(--color-success)" stroke-width="2.5">
          <circle cx="12" cy="12" r="10"/><path d="M9 12l2 2 4-4"/>
        </svg>
        /contributors/you <span class="font-body text-[11px]" style="color: var(--color-text-muted)">Dofollow</span>
      </div>
    </div>

    <div class="flex flex-wrap justify-center gap-3">
      <NuxtLink to="/submit" class="btn-primary">
        Submit via Form
      </NuxtLink>
      <a href="https://github.com/kbmjj123/aifindr.org" target="_blank" rel="noopener noreferrer"
        class="btn-secondary">
        Submit via GitHub PR
      </a>
    </div>
  </section>
</template>

<script setup lang="ts">
import { CATEGORIES } from '~/types/tool'
import type { HomeResponse } from '~/types/home'
import type { DirectorySite, SubmissionList } from '~/types/submissionSite'
const { get } = useApi()

const categories = CATEGORIES
const { data: homeData } = await useAsyncData('home', () =>
  get<HomeResponse>('/api/home'),
  { default: () => null }
)
// 首页向深层页面传导内链权重：每页各取 6 个高价值入口
const { data: directoryData } = await useAsyncData('home-directory-links', () =>
  get<{ sites: DirectorySite[] }>('/api/submission-sites/directory'),
  { default: () => ({ sites: [] }) }
)
const { data: listsData } = await useAsyncData('home-list-links', () =>
  get<{ lists: SubmissionList[] }>('/api/submission-lists'),
  { default: () => ({ lists: [] }) }
)

const trending = computed(() => homeData.value?.trending ?? [])
const featured = computed(() => homeData.value?.featured ?? [])
const recent = computed(() => homeData.value?.recent ?? [])
const catCounts = computed(() => homeData.value?.categoryCounts ?? {})
const directoryLinks = computed(() =>
  [...directoryData.value.sites]
    .sort((a, b) => (b.domain_rating ?? -1) - (a.domain_rating ?? -1))
    .slice(0, 6)
)
const listLinks = computed(() => listsData.value.lists.slice(0, 6))

usePageSeo({
  description: 'Find the best AI tools for any task. Open-source AI tools directory across 12 categories. Submit your tool, get free backlinks.',
})
</script>
