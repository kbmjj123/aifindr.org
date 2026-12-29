<template>
  <div>
    <NuxtLink to="/blog" class="font-body text-[12px] mb-4 inline-block" style="color: var(--color-text-secondary)">
      &larr; Back to Blog
    </NuxtLink>

    <!-- Loading -->
    <div v-if="loading" class="space-y-3">
      <div class="skeleton h-8 w-2/3 rounded-md"></div>
      <div class="skeleton h-4 w-1/3 rounded-md"></div>
      <div class="skeleton h-64 rounded-md mt-6"></div>
    </div>

    <!-- Error -->
    <div v-else-if="error" class="empty-state">
      <div class="text-[28px]">🔍</div>
      <h3>Post not found</h3>
      <p>The page you're looking for doesn't exist.</p>
      <NuxtLink to="/blog" class="btn-secondary mt-2">Browse all posts</NuxtLink>
    </div>

    <!-- Post content -->
    <article v-else-if="post">
      <header class="mb-8">
        <h1 class="font-sans font-extrabold text-[24px] tracking-tight mb-2" style="color: var(--color-text-primary)">
          {{ postTitle }}
        </h1>
        <span class="font-body text-[12px]" style="color: var(--color-text-muted)">
          {{ formatDate(post.published_at) }}
        </span>
      </header>

      <!-- Cover image -->
      <img v-if="coverImage" :src="coverImage" :alt="postTitle"
        class="w-full rounded-lg mb-8 object-cover"
        :style="{ border: '1px solid var(--color-border)', maxHeight: '400px' }" />

      <!-- Content -->
      <div v-if="content" class="markdown" v-html="content"></div>
      <div v-else class="font-body text-[13px]" style="color: var(--color-text-muted)">
        No content available for this language.
      </div>
    </article>
  </div>
</template>

<script setup lang="ts">
interface BlogTranslation {
  title: string
  content: string | null
  cover_image: string | null
  meta_desc: string | null
}
interface BlogPost {
  slug: string
  published_at: number | null
  updated_at: number | null
  translations: Record<string, BlogTranslation>
}

const route = useRoute()
const slug = computed(() => String(route.params.slug || ''))
const siteUrl = 'https://aifindr.org'
const { get } = useApi()

const { data: post, pending: loading, error: fetchError } = await useAsyncData<BlogPost | null>(
  () => `blog-post-${slug.value}`,
  () => get<BlogPost>(`/api/blog/${slug.value}`).catch(() => null),
  { default: () => null },
)
const error = computed(() => !post.value || !!fetchError.value)

const postTitle = computed(() => post.value?.translations?.en?.title || '')
const content = computed(() => post.value?.translations?.en?.content || '')
const coverImage = computed(() => post.value?.translations?.en?.cover_image || '')

function formatDate(ts: number | string) {
  if (!ts) return ''
  const d = new Date(typeof ts === 'number' ? ts * 1000 : ts)
  return d.toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })
}

usePageSeo(() => ({
  title: postTitle.value || 'Blog Post',
  template: 'blog',
  description: post.value?.translations?.en?.meta_desc || '',
}))

// Canonical + article-level SEO: Schema & OG meta（响应式 getter，SSR 首屏即输出）
useHead(() => ({
  link: [{ rel: 'canonical', href: `${siteUrl}/blog/${slug.value}` }],
  meta: post.value ? [
    { property: 'og:type', content: 'article' },
    ...(post.value.published_at
      ? [{ property: 'article:published_time', content: new Date(post.value.published_at * 1000).toISOString() }]
      : []),
    ...(post.value.updated_at
      ? [{ property: 'article:modified_time', content: new Date(post.value.updated_at * 1000).toISOString() }]
      : []),
    ...(coverImage.value ? [
      { property: 'og:image', content: coverImage.value },
      { name: 'twitter:image', content: coverImage.value },
    ] : []),
  ] : [],
  script: post.value ? [{
    type: 'application/ld+json',
    innerHTML: JSON.stringify({
      '@context': 'https://schema.org',
      '@type': 'Article',
      headline: postTitle.value,
      description: post.value.translations?.en?.meta_desc || '',
      image: coverImage.value || undefined,
      datePublished: post.value.published_at
        ? new Date(post.value.published_at * 1000).toISOString() : undefined,
      dateModified: post.value.updated_at
        ? new Date(post.value.updated_at * 1000).toISOString() : undefined,
      author: { '@type': 'Organization', name: 'aifindr.org', url: siteUrl },
      mainEntityOfPage: { '@type': 'WebPage', '@id': `${siteUrl}/blog/${post.value.slug}` },
    }),
  }] : [],
}))
</script>
