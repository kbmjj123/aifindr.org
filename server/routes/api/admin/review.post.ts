import { createError, readBody } from 'h3'
import { getEnv, siteUrl } from '~/server/utils/env'
import { cacheDelete } from '~/server/utils/cache'
import { verifyAdmin } from '~/server/utils/auth'
import { getNotifyEmail, sendEmail } from '~/server/utils/email'
import { notifySearchEngines } from '~/server/utils/seo'
import { writeListingPage, pagesListingUrl, writeListingsIndex } from '~/server/utils/githubBacklink'
import { checkPublishReadiness } from '~/server/utils/publishReadiness'
import type { ListingPageResult } from '~/server/utils/githubBacklink'
import type { UserRecord } from '~/server/utils/jwt'

export default defineEventHandler(async (event) => {
  const env = getEnv(event)

  const admin = await verifyAdmin(event)
  if (!admin) throw createError({ statusCode: 403, statusMessage: 'Forbidden: admin only' })

  const body = await readBody<Record<string, unknown>>(event)

  const toolId = Number(body.tool_id || body.toolId)
  const status = String(body.status || '')
  const rejectReason = String(body.reject_reason || body.rejectReason || '').trim()
  const reviewerNote = String(body.reviewer_note || body.reviewerNote || '').trim()

  if (!toolId || isNaN(toolId)) {
    throw createError({ statusCode: 400, statusMessage: 'Missing or invalid tool_id' })
  }

  const validStatuses = ['active', 'rejected', 'needs_info']
  if (!validStatuses.includes(status)) {
    throw createError({ statusCode: 400, statusMessage: `Invalid status. Must be one of: ${validStatuses.join(', ')}` })
  }

  if (status === 'rejected' && !rejectReason) {
    throw createError({ statusCode: 400, statusMessage: 'reject_reason is required when status is rejected' })
  }

  const tool = await env.DB.prepare('SELECT * FROM tools WHERE id = ?').bind(toolId).first<Record<string, unknown>>()
  if (!tool) {
    throw createError({ statusCode: 404, statusMessage: 'Tool not found' })
  }
  if (tool.status !== 'pending') {
    throw createError({ statusCode: 400, statusMessage: `Tool has already been reviewed (current status: ${tool.status})` })
  }

  // 收录门槛：图标 / 截图 / 正文齐全即可上架，不依赖 L3 实测 verdict。
  // 实测只决定 verified 徽章（由 AdminToolEdit 单独设置），本接口不写 verified。
  if (status === 'active') {
    const missing = checkPublishReadiness(tool)
    if (missing.length) {
      throw createError({
        statusCode: 400,
        statusMessage: `Not ready to publish — missing: ${missing.join(', ')}. Complete these before approving.`,
      })
    }
  }

  const now = new Date().toISOString().slice(0, 19).replace('T', ' ')
  await env.DB.prepare(`
    UPDATE tools SET status = ?, reject_reason = ?, reviewer_note = ?, reviewed_at = ?, updated_at = ?
    WHERE id = ?
  `).bind(status, rejectReason || null, reviewerNote || null, now, now, toolId).run()

  await cacheDelete(env, 'stats:v2')
  await cacheDelete(env, 'sitemap-xml')

  const toolName = String(tool.name || '')
  const toolSlug = String(tool.slug || '')
  const toolCategory = String(tool.category || '')
  let submitterId = tool.submitter_id as number | null
  const submitterGithub = String(tool.submitter_github || '')

  // 记录解析到的提交者用户 id，用于判断「自提交」（提交者即当前审批管理员）
  let submitterUserId: number | null = submitterId
  let submitterEmail: string | null = null
  if (submitterId) {
    const user = await env.DB.prepare('SELECT * FROM users WHERE id = ?').bind(submitterId).first<UserRecord>()
    submitterEmail = getNotifyEmail(user)
  }
  if (!submitterEmail && submitterGithub) {
    const ghUser = await env.DB.prepare('SELECT * FROM users WHERE username = ?').bind(submitterGithub).first<UserRecord>()
    submitterEmail = getNotifyEmail(ghUser)
    if (ghUser) submitterUserId = ghUser.id
  }

  // PR 作者归属：工具只有 submitter_github、没有 submitter_id 时，按 username 关联已有账号。
  // 关联成功则回填 submitter_id，让 B-03 邮件走完整链路；没登录过站点则只保留 submitter_github。
  if (!submitterId && submitterGithub) {
    const matched = await env.DB.prepare('SELECT id FROM users WHERE username = ?')
      .bind(submitterGithub).first<{ id: number }>()
    if (matched) {
      await env.DB.prepare('UPDATE tools SET submitter_id = ? WHERE id = ?').bind(matched.id, toolId).run()
      submitterId = matched.id   // F-02 排除当前提交者时使用关联后的 id
      submitterUserId = matched.id
      const linkedUser = await env.DB.prepare('SELECT * FROM users WHERE id = ?').bind(matched.id).first<UserRecord>()
      if (!submitterEmail) submitterEmail = getNotifyEmail(linkedUser)
    }
  }

  // 自提交静默：提交者就是审批管理员时，不发 B-03 批准通知（但仍生成收录页、发 F-02、ping 搜索引擎）
  const selfSubmitted = submitterUserId !== null && submitterUserId === admin.sub

  // 生成 GitHub Pages 收录页并回写路径（与是否有邮箱无关；失败不影响审核）
  let listing: ListingPageResult | null = null
  if (status === 'active') {
    listing = await writeListingPage(env, {
      slug: toolSlug,
      category: toolCategory,
      name: toolName,
      website: tool.website as string | null,
      pricing: tool.pricing as string | null,
      shortDescription: tool.short_description as string | null,
      metaDescription: tool.meta_description as string | null,
      submitterGithub,
      submitterSite: tool.submitter_site as string | null,
      body: tool.body as string | null,
      logo: tool.logo as string | null,
      screenshots: tool.screenshots as string | null,
      platforms: tool.platforms as string | null,
      launched: tool.launched as string | null,
    })
    if (listing) {
      await env.DB.prepare('UPDATE tools SET content_path = ? WHERE id = ?').bind(listing.path, toolId).run()
    }
    await writeListingsIndex(env)
  }

  if (submitterEmail) {
    if (status === 'active') {
      const detailUrl = siteUrl(env, `/tools/${toolCategory}/${toolSlug}`)
      const contributorUrl = siteUrl(env, `/contributors/${submitterGithub}`)
      const githubUrl = listing?.url || pagesListingUrl(env, toolCategory, toolSlug)
      const githubSourceUrl = `https://github.com/kbmjj123/aifindr.org/blob/main/${listing?.path || `docs/listings/${toolCategory}/${toolSlug}.md`}`

      // 自提交静默：审批管理员就是提交者时，不发 B-03（收录页/F-02/搜索引擎通知照常）
      if (!selfSubmitted) void sendEmail(env, {
        to: submitterEmail,
        sceneId: 'B-03',
        subject: `[aifindr] Your tool "${toolName}" has been approved!`,
        html: [
          `<p>Great news! Your tool <strong>${toolName}</strong> has been approved and is now live.</p>`,
          `<p>Here are your <strong>three permanent dofollow backlinks</strong>:</p>`,
          `<ol>`,
          `<li><a href="${githubUrl}">GitHub Pages listing</a> — kbmjj123.github.io</li>`,
          `<li><a href="${detailUrl}">Tool Detail Page</a> — aifindr.org</li>`,
          `<li><a href="${contributorUrl}">Contributor Page</a> — aifindr.org/contributors/${submitterGithub}</li>`,
          `</ol>`,
          `<p style="color:#666;font-size:11px;">Your GitHub listing is generated from <a href="${githubSourceUrl}">this source file</a> in our repository.</p>`,
          `<p><a href="${detailUrl}">View your listing →</a></p>`,
          `<p>Share it with your network — the more clicks it gets, the higher it ranks on Trending!</p>`,
          `<p>— aifindr.org</p>`,
        ].join(''),
      })

      const toolPageUrl = siteUrl(env, `/tools/${toolCategory}/${toolSlug}`)
      void notifySearchEngines(env, toolPageUrl)

      // F-02: Notify category submitters (exclude the admin doing the review)
      const { results: categorySubmitters } = await env.DB.prepare(`
        SELECT DISTINCT u.id AS submitter_id, u.*
        FROM tools t JOIN users u ON u.id = t.submitter_id
        WHERE t.category = ? AND t.status = 'active'
          AND t.submitter_id IS NOT NULL AND t.submitter_id != ?
          AND u.id != ?
          AND u.email_notify = 1 AND u.unsubscribed_at IS NULL
      `).bind(toolCategory, submitterId || 0, admin.sub).all<UserRecord>()

      const notified = new Set<number>()
      for (const catUser of categorySubmitters) {
        if (notified.has(catUser.id)) continue
        notified.add(catUser.id)

        const catEmail = getNotifyEmail(catUser)
        if (catEmail) {
          void sendEmail(env, {
            to: catEmail,
            sceneId: 'F-02',
            subject: `[aifindr] New ${toolCategory} tool: ${toolName}`,
            html: [
              `<p>A new tool has been added in <strong>${toolCategory}</strong>:</p>`,
              `<h3>${toolName}</h3>`,
              `<p><a href="${siteUrl(env, `/tools/${toolCategory}/${toolSlug}`)}">View ${toolName} →</a></p>`,
              `<p style="color:#666;font-size:11px;">You're receiving this because you submitted a tool in the ${toolCategory} category. <a href="${siteUrl(env, '/settings')}">Manage notifications</a>.</p>`,
              `<p>— aifindr.org</p>`,
            ].join(''),
          })
        }
      }
    } else if (status === 'rejected') {
      const reasonMap: Record<string, string> = {
        info_incomplete: 'Information is incomplete — please provide more details about the tool',
        not_qualified: 'Not qualified — the tool does not meet our listing criteria',
        duplicate: 'Duplicate — this tool is already listed in our directory',
        other: reviewerNote || 'Other reason',
      }
      const reasonText = reasonMap[rejectReason] || rejectReason || ''
      const noteLine = reviewerNote ? `<p><strong>Reviewer notes:</strong> ${reviewerNote}</p>` : ''

      void sendEmail(env, {
        to: submitterEmail,
        sceneId: 'B-04',
        subject: `[aifindr] Update on your submission "${toolName}"`,
        html: [
          `<p>Thank you for submitting <strong>${toolName}</strong> to aifindr.org.</p>`,
          `<p>After review, we were unable to approve it at this time:</p>`,
          `<blockquote>${reasonText}</blockquote>`,
          noteLine,
          `<p>You're welcome to revise and <a href="${siteUrl(env, '/submit')}">resubmit</a> — we'd love to have your tool listed!</p>`,
          `<p>— aifindr.org</p>`,
        ].join(''),
      })
    } else if (status === 'needs_info') {
      const noteLine = reviewerNote ? `<p><strong>What's needed:</strong> ${reviewerNote}</p>` : ''

      void sendEmail(env, {
        to: submitterEmail,
        sceneId: 'B-06',
        subject: `[aifindr] Your submission "${toolName}" needs more info`,
        html: [
          `<p>Thanks for submitting <strong>${toolName}</strong> to aifindr.org!</p>`,
          `<p>We've reviewed your submission and need a bit more information before we can approve it.</p>`,
          noteLine,
          `<p>Please update your submission with the requested details. Once updated, our team will re-review it.</p>`,
          `<p><a href="${siteUrl(env, '/submit')}">Resubmit →</a></p>`,
          `<p>— aifindr.org</p>`,
        ].join(''),
      })
    }
  }

  return {
    success: true,
    tool: { id: toolId, name: toolName, status, reviewed_at: now },
  }
})
