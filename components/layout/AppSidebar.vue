<template>
  <!-- Desktop sidebar -->
  <aside class="hidden lg:block fixed left-0 top-[52px] bottom-0 w-[220px] overflow-y-auto px-3 py-5"
    :style="{ background: 'var(--color-bg-base)', borderRight: '1px solid var(--color-border)' }">

    <!-- Stats: one compact block, navigation stays the focus -->
    <div class="sidebar-stats sidebar-stats-compact">
      <div class="stat-item">
        <div class="stat-num">{{ stats }}</div>
        <div class="stat-label">Tools</div>
      </div>
      <NuxtLink to="/backlink-sites" class="stat-item block no-underline">
        <div class="stat-num">{{ siteCount }}</div>
        <div class="stat-label">Sites</div>
      </NuxtLink>
      <NuxtLink to="/submission-lists" class="stat-item block no-underline">
        <div class="stat-num">{{ listCount }}</div>
        <div class="stat-label">Lists</div>
      </NuxtLink>
      <NuxtLink to="/contributors" class="stat-item block no-underline">
        <div class="stat-num">{{ contributors }}</div>
        <div class="stat-label">Contributors</div>
      </NuxtLink>
    </div>

    <!-- Main nav -->
    <div class="mb-1">
      <div class="nav-section-title">Browse</div>
      <NavItem v-for="item in mainNav" :key="item.label" :to="item.to" :icon="item.icon" :label="item.label" />
    </div>

    <!-- Backlink directory nav -->
    <div class="mb-1">
      <div class="nav-section-title">Backlink Directory</div>
      <NavItem to="/backlink-sites" icon="🌐" label="All Sites" />
      <NavItem to="/backlink-sites/all" icon="🔤" label="Sites A–Z" />
      <NavItem to="/submission-lists" icon="🏆" label="Curated Lists" />
    </div>

    <!-- Categories -->
    <div class="mb-1">
      <div class="nav-section-title">Categories</div>
      <NavItem
        v-for="cat in CATEGORIES"
        :key="cat.slug"
        :to="`/tools/${cat.slug}`"
        :icon="cat.icon"
        :label="cat.title"
      />
    </div>

    <!-- Bottom links -->
    <div class="mt-6 pt-4" :style="{ borderTop: '1px solid var(--color-border)' }">
      <NavItem to="/submit" label="Submit a Tool" />
      <NavItem to="https://github.com/kbmjj123/aifindr.org" label="Open Source on GitHub" />
      <NavItem to="/blog" label="Blog" />
    </div>
  </aside>

  <!-- Mobile drawer -->
  <Teleport to="body">
    <Transition name="drawer">
      <div v-if="isMobileMenuOpen" class="fixed inset-0 z-[60] lg:hidden" style="pointer-events: auto;">
        <Transition name="overlay">
          <div v-if="isMobileMenuOpen" class="absolute inset-0"
            :style="{ background: 'rgba(0,0,0,0.6)', pointerEvents: 'auto' }"
            @click="isMobileMenuOpen = false" />
        </Transition>
        <aside class="sidebar-drawer px-3 py-4">
          <div class="flex items-center justify-between mb-4 px-3">
            <NuxtLink to="/" class="flex items-center gap-2" @click="isMobileMenuOpen = false">
              <img src="/web-app-manifest-192x192.png" alt="aifindr" class="logo-icon object-cover" />
              <span class="logo-text">aifindr</span>
            </NuxtLink>
            <button class="w-7 h-7 flex items-center justify-center rounded-md"
              style="color: var(--color-text-secondary)" @click="isMobileMenuOpen = false">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <path d="M18 6L6 18M6 6l12 12" />
              </svg>
            </button>
          </div>

          <div class="nav-section-title">Browse</div>
          <NavItem
            v-for="item in mainNav"
            :key="item.label"
            :to="item.to"
            :icon="item.icon"
            :label="item.label"
            @click="isMobileMenuOpen = false"
          />

          <div class="nav-section-title">Categories</div>
          <NavItem
            v-for="cat in CATEGORIES"
            :key="cat.slug"
            :to="`/tools/${cat.slug}`"
            :icon="cat.icon"
            :label="cat.title"
            @click="isMobileMenuOpen = false"
          />

          <div class="nav-section-title">Backlink Directory</div>
          <NavItem to="/backlink-sites" icon="🌐" label="All Sites" @click="isMobileMenuOpen = false" />
          <NavItem to="/backlink-sites/all" icon="🔤" label="Sites A–Z" @click="isMobileMenuOpen = false" />
          <NavItem to="/submission-lists" icon="🏆" label="Curated Lists" @click="isMobileMenuOpen = false" />

          <div class="mt-6 pt-4" :style="{ borderTop: '1px solid var(--color-border)' }">
            <NavItem to="/submit" label="Submit a Tool" @click="isMobileMenuOpen = false" />
            <template v-if="auth?.isLoggedIn.value && auth?.user.value">
              <NavItem to="/settings" label="Settings" @click="isMobileMenuOpen = false" />
              <button class="nav-item w-full" @click="auth.logout(); isMobileMenuOpen = false">Sign Out</button>
            </template>
            <button v-else class="nav-item w-full" @click="auth.login(); isMobileMenuOpen = false">Sign In with GitHub</button>
          </div>
        </aside>
      </div>
    </Transition>
  </Teleport>
</template>

<script setup lang="ts">
import { CATEGORIES } from '~/types/category'

const auth = useAuth()
const isMobileMenuOpen = useState('mobileMenuOpen')

const mainNav = [
  { label: 'Home', to: '/', icon: '🏠' },
  { label: 'Trending', to: '/#trending', icon: '🔥' },
  { label: 'New', to: '/#recent', icon: '🆕' },
  { label: 'All Tools', to: '/tools', icon: '🎯' },
]

watch(isMobileMenuOpen, (open) => {
  if (import.meta.client) {
    document.body.style.overflow = open ? 'hidden' : ''
  }
})

const statsData = useState('global-stats', () => ({
  tools: 0,
  categories: 0,
  contributors: 0,
  sites: 0,
  lists: 0,
}))

const stats = computed(() => statsData.value.tools)
const categoriesCount = computed(() => statsData.value.categories)
const contributors = computed(() => statsData.value.contributors)
const siteCount = computed(() => statsData.value.sites)
const listCount = computed(() => statsData.value.lists)

// Client-side fetch: server plugin only runs during SSR, this ensures
// stats refresh on client navigation when server value is stale.
async function fetchStats() {
  if (!import.meta.client) return
  if (stats.value > 0 && categoriesCount.value > 0 && contributors.value > 0) return
  try {
    const res = await $fetch<{
      tools: number; categories: number; contributors: number; sites: number; lists: number
    }>('/api/stats')
    if (res) {
      statsData.value = {
        tools: res.tools || 0,
        categories: res.categories || 0,
        contributors: res.contributors || 0,
        sites: res.sites || 0,
        lists: res.lists || 0,
      }
    }
  } catch {
    // stats non-critical
  }
}

onMounted(() => fetchStats())
</script>