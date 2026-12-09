import { createError, getRouterParams } from 'h3'
import { getEnv } from '~/server/utils/env'

export default defineEventHandler(async (event) => {
  const env = getEnv(event)
  const { id } = getRouterParams(event)

  const numericId = parseInt(id)
  if (isNaN(numericId)) {
    throw createError({ statusCode: 400, statusMessage: 'Invalid tool ID' })
  }

  const result = await env.DB.prepare(
    'UPDATE tools SET view_count = view_count + 1 WHERE id = ?'
  ).bind(numericId).run()

  if (result.meta.changes === 0) {
    throw createError({ statusCode: 404, statusMessage: 'Tool not found' })
  }

  // 按天聚合，供首页近 7 天热门排序使用；累计列保留用于详情页展示。
  await env.DB.prepare(
    `INSERT INTO tool_daily_stats (tool_id, stat_date, views) VALUES (?, date('now'), 1)
     ON CONFLICT(tool_id, stat_date) DO UPDATE SET views = views + 1`
  ).bind(numericId).run()

  return { success: true }
})
