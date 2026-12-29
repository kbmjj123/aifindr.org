<template>
  <div class="max-w-[1000px]">
    <nav class="breadcrumb" aria-label="Breadcrumb">
      <NuxtLink to="/">Home</NuxtLink><span class="sep">/</span>
      <NuxtLink to="/backlink-sites">Submission Sites</NuxtLink><span class="sep">/</span>
      <span class="current">All platforms A–Z</span>
    </nav>

    <h1 class="font-sans font-extrabold text-[26px] tracking-tight mb-2" style="color: var(--color-text-primary)">
      All submission platforms A–Z
    </h1>
    <p class="font-body text-[13px] leading-relaxed mb-6" style="color: var(--color-text-secondary)">
      Every indexed platform in the directory, grouped alphabetically. {{ sites.length }} platforms.
    </p>

    <div v-if="pending" class="text-center py-20 font-body text-[13px]" style="color: var(--color-text-muted)">
      Loading directory...
    </div>
    <template v-else>
      <div v-if="letterGroups.length" class="space-y-6">
        <section v-for="group in letterGroups" :key="group.letter" :id="`letter-${group.letter}`">
          <h2 class="font-sans font-bold text-[16px] mb-3" style="color: var(--color-accent)">{{ group.letter }}</h2>
          <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
            <NuxtLink v-for="site in group.sites" :key="site.slug" :to="`/backlink-sites/${site.slug}`"
              class="flex items-center gap-2 rounded-lg p-2.5 no-underline font-body text-[12px]"
              :style="{ background: 'var(--color-bg-surface)', border: '1px solid var(--color-border)' }">
              <span class="min-w-0 flex-1 truncate font-sans font-bold text-[13px]" style="color: var(--color-text-primary)">
                {{ site.name }}
              </span>
              <span v-if="site.domain_rating !== null" class="shrink-0 text-[10px]" style="color: var(--color-text-muted)">
                DR {{ site.domain_rating }}
              </span>
            </NuxtLink>
          </div>
        </section>
      </div>
      <div v-else class="empty-state">
        <div class="icon">🔍</div>
        <h3>No platforms yet</h3>
        <p>Check back once the directory has been refreshed.</p>
      </div>
    </template>

    <div class="mt-8 flex flex-wrap gap-3 font-body text-[11px]">
      <NuxtLink to="/backlink-sites" style="color: var(--color-text-link)">Browse the full directory →</NuxtLink>
      <NuxtLink to="/submission-lists" style="color: var(--color-text-link)">Curated lists →</NuxtLink>
    </div>
  </div>
</template>

<script setup lang="ts">
import type { DirectorySite } from '~/types/submissionSite'

const { get } = useApi()

const { data, pending } = await useAsyncData<{ sites: DirectorySite[] }>(
  'submission-sites-directory',
  () => get<{ sites: DirectorySite[] }>('/api/submission-sites/directory'),
  { default: () => ({ sites: [] }) },
)

const sites = computed(() => data.value?.sites ?? [])

const letterGroups = computed(() => {
  const map = new Map<string, DirectorySite[]>()
  for (const site of sites.value) {
    const ch = (site.name || site.slug).trim().charAt(0).toUpperCase()
    const letter = /[A-Z]/.test(ch) ? ch : '#'
    const bucket = map.get(letter) || []
    bucket.push(site)
    map.set(letter, bucket)
  }
  return [...map.entries()]
    .sort(([a], [b]) => (a === '#' ? 1 : b === '#' ? -1 : a.localeCompare(b)))
    .map(([letter, group]) => ({ letter, sites: group }))
})

usePageSeo({
  title: 'All Submission Platforms A–Z',
  template: 'prefix',
  description: 'An alphabetical index of every submission platform in the aifindr.org directory, with domain rating and direct links to each platform profile.',
})
useHead({ link: [{ rel: 'canonical', href: 'https://aifindr.org/backlink-sites/all' }] })
</script>
